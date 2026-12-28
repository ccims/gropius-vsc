import { expect, test, vi } from "vitest";
import type { NewIssue } from "../../../src/shared/issueListApi";
import type { GropiusApi } from "../../../src/extension/services";
import { createIssue, newIssueOptions } from "../../../src/extension/issues/list/newIssue";

const api = (query: (document: unknown, variables: unknown) => Promise<unknown>) =>
    ({ query }) as unknown as GropiusApi;

const issue: NewIssue = {
    componentId: "shop",
    templateId: "template",
    typeId: "bug",
    stateId: "open",
    title: "Title",
    body: "",
    templatedFields: [],
    labelIds: ["ux", "api"],
    affectedVersionId: "v1"
};

test("adds the labels and the version after the issue was created", async () => {
    const query = vi.fn(async (_document: unknown, _variables: unknown) => ({ createIssue: { issue: { id: "new" } } }));
    expect(await createIssue(api(query), issue)).toEqual({ id: "new", problem: undefined });
    expect(query.mock.calls.slice(1).map(([, variables]) => variables)).toEqual([
        { issue: "new", label: "ux" },
        { issue: "new", label: "api" },
        { issue: "new", version: "v1" }
    ]);
});

test("the issue is not lost if a label cannot be added", async () => {
    const query = vi
        .fn()
        .mockResolvedValueOnce({ createIssue: { issue: { id: "new" } } })
        .mockRejectedValue(new Error("No permission"));
    expect(await createIssue(api(query), issue)).toEqual({ id: "new", problem: "No permission" });
});

test("only offers what the user may do, and the used templates first", async () => {
    const node = {
        __typename: "Component",
        canCreate: true,
        canManage: false,
        canAffect: true,
        usedIssueTemplates: { nodes: [{ id: "b" }] },
        labels: { nodes: [{ id: "ux" }] },
        versions: { nodes: [{ id: "v1", version: "1.0" }] }
    };
    const issueTemplates = { nodes: [{ id: "a" }, { id: "b" }, { id: "c" }] };
    const options = await newIssueOptions(
        api(async () => ({ node, issueTemplates })),
        "shop"
    );
    expect(options).toMatchObject({ canCreate: true, labels: [], versions: [] });
    expect(options.templates.map(({ id }) => id)).toEqual(["b", "a", "c"]);
});
