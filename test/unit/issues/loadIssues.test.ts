import { expect, test, vi } from "vitest";
import type { IssueListItem, IssueRequest } from "../../../src/shared/issueListApi";
import { openIssues } from "../../../src/shared/issueListApi";
import type { GropiusApi } from "../../../src/extension/services";
import { issueFilter, issueOrder } from "../../../src/extension/issues/list/issueQuery";
import { loadIssues } from "../../../src/extension/issues/list/loadIssues";

const scope = { componentId: "shop", componentName: "Shop" };
const request: IssueRequest = {
    scope,
    search: "",
    filter: [openIssues],
    sort: { field: "updated", descending: true },
    skip: 0,
    first: 2
};

interface Variables {
    filter: { not?: unknown };
    skip: number;
    first: number;
}

/** A server with issues with and without a priority */
function server(prioritised: string[], others: string[]) {
    const query = vi.fn(async (_document: unknown, { filter, skip, first }: Variables) => {
        const all = filter.not ? others : prioritised;
        const nodes = all.slice(skip, skip + first).map((id) => ({ id }) as IssueListItem);
        return { searchIssues: nodes, node: { __typename: "Component", issues: { nodes, totalCount: all.length } } };
    });
    return { api: { query } as unknown as GropiusApi, query };
}

test("options of the same kind are alternatives", () => {
    const type = (id: string) => ({ kind: "type" as const, id, name: id });
    expect(issueFilter(scope, [openIssues, type("bug"), type("task")], "me")).toEqual({
        and: [
            { or: [{ state: { isOpen: { eq: true } } }] },
            { or: [{ type: { id: { eq: "bug" } } }, { type: { id: { eq: "task" } } }] }
        ]
    });
    expect(issueFilter(scope, [], "me")).toEqual({});
});

test("a version only has the issues aggregated on it", () => {
    expect(issueFilter({ ...scope, version: { id: "v1", version: "1.0" } }, [], "me")).toEqual({
        aggregatedBy: { any: { relationPartner: { id: { eq: "v1" } } } }
    });
});

test("the order is always complete, so pages do not overlap", () => {
    expect(issueOrder({ field: "title", descending: false })).toEqual([
        { field: "TITLE", direction: "ASC" },
        { field: "ID", direction: "ASC" }
    ]);
});

test("knows whether there is another page", async () => {
    const { api } = server(["a", "b", "c"], []);
    expect(await loadIssues(api, request, "me")).toMatchObject({ hasMore: true, total: 3 });
    expect(await loadIssues(api, { ...request, skip: 2 }, "me")).toMatchObject({ hasMore: false, total: 3 });
});

test("searches on the component, a search without a word is none", async () => {
    const { api, query } = server(["a", "b"], []);
    expect(await loadIssues(api, { ...request, search: "log" }, "me")).toMatchObject({
        hasMore: true,
        total: undefined
    });
    expect(query.mock.lastCall![1]).toMatchObject({
        query: "log*",
        filter: { trackables: { any: { id: { eq: "shop" } } } }
    });
    expect(await loadIssues(api, { ...request, search: ' "-' }, "me")).toMatchObject({ total: 2 });
});

test("issues without a priority come after the important ones on every page", async () => {
    const { api } = server(["p1", "p2", "p3"], ["n1", "n2"]);
    const sort = { field: "priority" as const, descending: true };
    const pages = [];
    for (const skip of [0, 2, 4]) {
        const { issues, hasMore, total } = await loadIssues(api, { ...request, sort, skip }, "me");
        pages.push([issues.map(({ id }) => id).join(), hasMore, total]);
    }
    expect(pages).toEqual([
        ["p1,p2", true, 5],
        ["p3,n1", true, 5],
        ["n2", false, 5]
    ]);
});

test("says that the component is gone", async () => {
    const api = { query: async () => ({ node: null }) } as unknown as GropiusApi;
    await expect(loadIssues(api, request, "me")).rejects.toThrow("Shop does not exist any more");
});
