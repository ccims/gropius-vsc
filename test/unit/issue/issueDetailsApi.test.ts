import { beforeEach, describe, expect, test, vi } from "vitest";
import * as vscode from "vscode";
import { IssueDetailsApi } from "../../../src/extension/issues/details/issueDetailsApi";
import { openIssueInBrowser } from "../../../src/extension/issues/details/openInBrowser";
import type { CommentChange, NewComment } from "../../../src/shared/issueApi";
import { component, fakeServices } from "./services";

const trackables = (...items: [type: string, id: string][]) => ({
    node: { __typename: "Issue", trackables: { nodes: items.map(([type, id]) => ({ __typename: type, id })) } }
});

let fake: ReturnType<typeof fakeServices>;
let api: IssueDetailsApi;
const onLoad = vi.fn();
const openExternal = vi.spyOn(vscode.env, "openExternal");
const opened = () => openExternal.mock.calls.map(([uri]) => uri.toString());

beforeEach(() => {
    vi.clearAllMocks();
    fake = fakeServices({ issueTrackables: trackables(["Component", "cart"], ["Component", "shop"]) });
    api = new IssueDetailsApi(fake.services, onLoad);
});

describe("changes", () => {
    test("are announced after they are saved", async () => {
        await api.setTitle("issue", "New");
        expect(fake.calls()).toEqual([["changeIssueTitle", { issue: "issue", title: "New" }]]);
        expect(fake.issueChanged.mock.calls).toEqual([[{ issueId: "issue" }]]);
    });

    test("are not announced if they fail", async () => {
        fake.answers.changeIssueTitle = new Error("No permission");
        await expect(api.setTitle("issue", "New")).rejects.toThrow("No permission");
        expect(fake.issueChanged).not.toHaveBeenCalled();
    });

    test("of a relation concern both issues", async () => {
        await api.addRelation("issue", "other", null);
        expect(fake.issueChanged.mock.calls).toEqual([[{ issueId: "issue" }], [{ issueId: "other" }]]);
        fake.issueChanged.mockClear();
        await api.removeRelation("issue", { id: "relation", otherIssueId: undefined });
        expect(fake.issueChanged.mock.calls).toEqual([[{ issueId: "issue" }]]);
    });

    test("of comments only concern the views that show them", async () => {
        await api.addComment("issue", { text: "Text", artefactIds: [] } as unknown as NewComment);
        await api.updateComment("issue", "comment", { text: "New" } as CommentChange);
        await api.deleteComment("issue", "comment");
        const change = { issueId: "issue", part: "comments" };
        expect(fake.issueChanged.mock.calls).toEqual([[change], [change], [change]]);
    });

    test("add a new label to the issue", async () => {
        fake.answers.createLabelForIssue = { createLabel: { label: { id: "label" } } };
        const label = { name: "ux", description: "", color: "#ff0000" };
        await api.createLabel("issue", "shop", label);
        expect(fake.calls()).toEqual([
            ["createLabelForIssue", { input: { ...label, trackables: ["shop"] } }],
            ["attachLabelToIssue", { issue: "issue", label: "label" }]
        ]);
    });
});

test("an issue that is gone is no error", async () => {
    fake.answers.issueDetails = { node: null };
    expect(await api.load("issue")).toBeUndefined();
    expect(onLoad).toHaveBeenCalledWith(undefined);
});

describe("searches", () => {
    test("find everything without a text and escape the syntax of the search", async () => {
        fake.answers.searchIssueLabels = { searchLabels: [] };
        await api.searchLabels("issue", " ");
        await api.searchLabels("issue", 'a:b "c');
        const [all, escaped] = fake
            .calls()
            .flatMap(([name, variables]) =>
                name === "searchIssueLabels" ? [(variables as { query: string }).query] : []
            );
        expect(all).toBe("*");
        expect(escaped).not.toMatch(/(^|[^\\])[:"]/);
    });

    test("do not offer the issue itself as related one", async () => {
        const found = (id: string) => ({ id, title: id, trackables: { nodes: [] } });
        fake.answers.searchRelatableIssues = { searchIssues: [found("issue"), found("other")] };
        expect((await api.searchIssues("issue", "checkout")).map(({ id }) => id)).toEqual(["other"]);
    });

    test("offer the recent issues of the component the user works with", async () => {
        fake.issues.scope = { componentId: "shop" };
        await api.searchIssues("issue", "");
        expect(fake.calls().at(-1)).toEqual([
            "recentIssuesOfTrackable",
            expect.objectContaining({ trackable: "shop" })
        ]);
    });

    test("offer the mapped components first and find a version by its component", async () => {
        fake.mapped.push(component("shop", "Shop", ["1.0", "2.0"]));
        expect((await api.searchAffectedEntities("issue", "")).map(({ name }) => name)).toEqual([
            "Shop",
            "Shop 1.0",
            "Shop 2.0"
        ]);
        expect(fake.calls()).toEqual([]);

        const versions = { nodes: [{ id: "v3", version: "2.0" }] };
        fake.answers.searchAffectedEntities = {
            searchAffectedByIssues: [
                { __typename: "Component", id: "web", name: "Web Shop", description: "", canAffect: true, versions },
                {
                    __typename: "Component",
                    id: "shop",
                    name: "Shop",
                    description: "",
                    canAffect: true,
                    versions: { nodes: [] }
                }
            ]
        };
        const found = await api.searchAffectedEntities("issue", "shop 2.0");
        expect(found.map(({ name }) => name)).toEqual(["Shop 2.0", "Web Shop 2.0", "Web Shop", "Shop"]);
        expect(fake.calls().at(-1)![1]).toMatchObject({ query: expect.not.stringContaining("2"), version: "2.0" });
        await api.searchAffectedEntities("issue", "shop v0.9");
        expect(fake.calls().at(-1)![1]).toMatchObject({ query: "shop*", version: "0.9" });
        await api.searchAffectedEntities("issue", "shop");
        expect(fake.calls().at(-1)![1]).toMatchObject({ version: "" });
    });

    test("only offer affected entities the user may add", async () => {
        fake.mapped.push({ ...component("shop", "Shop", ["1.0"]), canAffect: false });
        const described = { name: "API", description: "" };
        const visible = (id: string, canAffect: boolean) => ({
            visibleInterface: {
                __typename: "Interface",
                id,
                canAffect,
                interfaceDefinition: {
                    componentVersion: { version: "1.0", component: described },
                    interfaceSpecificationVersion: { version: "1", interfaceSpecification: described }
                }
            }
        });
        const versions = { nodes: [{ id: "v", version: "1", interfaceDefinitions: { nodes: [] as unknown[] } }] };
        versions.nodes[0].interfaceDefinitions.nodes = [visible("yes", true), visible("no", false)];
        fake.answers.searchAffectedEntities = {
            searchAffectedByIssues: [
                { __typename: "Component", id: "web", ...described, canAffect: false, versions },
                { __typename: "InterfaceSpecification", id: "api", ...described, canAffect: false, versions },
                { __typename: "Project", id: "project", ...described, canAffect: true }
            ]
        };
        const ids = async (text: string) => (await api.searchAffectedEntities("issue", text)).map(({ id }) => id);
        expect(await ids("")).toEqual(["yes", "project"]);
        expect((await ids("api")).sort()).toEqual(["project", "yes"]);
    });

    test("ask only once for the components of an issue, until it changes or it failed", async () => {
        const asked = () => fake.calls().filter(([name]) => name === "issueTrackables").length;
        const { issueTrackables } = fake.answers;
        fake.answers.searchIssueLabels = { searchLabels: [] };
        fake.answers.issueTrackables = new Error("offline");
        await expect(api.searchLabels("issue", "")).rejects.toThrow("offline");
        fake.answers.issueTrackables = issueTrackables;
        for (const text of ["", "u", "ux"]) {
            await api.searchLabels("issue", text);
        }
        expect(asked()).toBe(2);
        api.issueChanged({ issueId: "other" });
        await api.searchLabels("issue", "");
        expect(asked()).toBe(2);
        api.issueChanged({ issueId: undefined });
        await api.searchLabels("issue", "");
        expect(asked()).toBe(3);
    });

    test("find artefacts by any part of the path", async () => {
        const artefact = { id: "a", file: "https://example.org/a", from: null, to: null, trackable: { id: "shop" } };
        fake.answers.searchIssueArtefacts = { node: { artefacts: { nodes: [artefact] } } };
        expect(await api.searchArtefacts("issue", "a.(b)")).toHaveLength(2);
        expect(fake.calls().at(-1)![1]).toMatchObject({ file: "(?i:.*a\\.\\(b\\).*)" });
    });
});

describe("images", () => {
    const id = "0f8fad5b-d9cb-469f-a165-70867728950e";
    const answer = (body: string, type: string, status = 200) =>
        vi
            .mocked(fake.services.api.fetch)
            .mockResolvedValueOnce(new Response(body, { status, headers: { "Content-Type": type } }));

    test("are loaded with the session of the user", async () => {
        answer("image", "image/png");
        expect(await api.image(id)).toBe(`data:image/png;base64,${btoa("image")}`);
        expect(fake.services.api.fetch).toHaveBeenCalledWith(`/api/attachments/${id}`);
    });

    test("are only shown if they are harmless and available", async () => {
        answer("<svg/>", "image/svg+xml");
        expect(await api.image(id)).toBeUndefined();
        answer("image", "image/png", 404);
        expect(await api.image(id)).toBeUndefined();
        expect(await api.image("../../secrets")).toBeUndefined();
        expect(fake.services.api.fetch).toHaveBeenCalledTimes(2);
    });
});

test("only opens addresses of the web, and attachments in the frontend", async () => {
    for (const url of ["command:gropius.signOut", "file:///etc/passwd", "vscode://extension/x"]) {
        await api.openUrl(url);
    }
    expect(opened()).toEqual([]);
    await api.openUrl("https://example.org/a");
    await api.openUrl("gropius-attachment:0f8fad5b-d9cb-469f-a165-70867728950e");
    expect(opened()).toEqual([
        "https://example.org/a",
        "https://gropius.example.org/attachments/0f8fad5b-d9cb-469f-a165-70867728950e"
    ]);
});

test("the browser shows the issue on the component the user works with", async () => {
    await openIssueInBrowser(fake.services);
    fake.mapped.push(component("shop", "Shop"));
    await openIssueInBrowser(fake.services);
    fake.issues.scope = { componentId: "cart" };
    await openIssueInBrowser(fake.services);
    fake.answers.issueTrackables = trackables(["Project", "all"]);
    await openIssueInBrowser(fake.services);
    const base = "https://gropius.example.org";
    expect(opened()).toEqual([
        `${base}/components/cart/issues/issue`,
        `${base}/components/shop/issues/issue`,
        `${base}/components/cart/issues/issue`,
        `${base}/projects/all/issues/issue`
    ]);
    fake.answers.issueTrackables = { node: null };
    await expect(openIssueInBrowser(fake.services)).rejects.toThrow("does not exist any more");
});
