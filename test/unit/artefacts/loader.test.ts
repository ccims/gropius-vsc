import { expect, it, vi } from "vitest";
import {
    ArtefactsOfComponentsDocument,
    MoreArtefactsOfComponentDocument,
    MoreIssuesOfArtefactDocument
} from "../../../src/gql/graphql";
import { loadArtefacts } from "../../../src/extension/artefacts/artefactLoader";
import type { GropiusApi } from "../../../src/extension/services";

const lastPage = { hasNextPage: false, endCursor: null };

function issues(ids: string[], pageInfo: object = lastPage) {
    const nodes = ids.map((id) => ({
        id,
        title: id,
        type: { name: "Bug", iconPath: "M0" },
        state: { name: "Open", isOpen: true }
    }));
    return { nodes, pageInfo };
}

function artefact(id: string, from: number | null, to: number | null, artefactIssues = issues([])) {
    return { id, file: "gropius-file://c/a", from, to, issues: artefactIssues };
}

function component(id: string, artefacts: object[], pageInfo: object = lastPage) {
    return { __typename: "Component", id, hasPermission: id === "own", artefacts: { nodes: artefacts, pageInfo } };
}

it("follows all pages of artefacts and issues, with one request for the first ones", async () => {
    const query = vi.fn(async (document: unknown, variables: object) => {
        switch (document) {
            case ArtefactsOfComponentsDocument:
                return {
                    components: {
                        nodes: [
                            component("own", [artefact("1", 3, null)], { hasNextPage: true, endCursor: "x" }),
                            component("other", [
                                artefact("3", null, null, issues(["i"], { hasNextPage: true, endCursor: "y" }))
                            ])
                        ]
                    }
                };
            case MoreArtefactsOfComponentDocument:
                expect(variables).toEqual({ component: "own", after: "x" });
                return { node: component("own", [artefact("2", 4, 6)]) };
            case MoreIssuesOfArtefactDocument:
                expect(variables).toEqual({ artefact: "3", after: "y" });
                return { node: { __typename: "Artefact", issues: issues(["j"]) } };
        }
    });
    const artefacts = await loadArtefacts({ query } as unknown as GropiusApi, ["own", "other"]);

    expect(artefacts.map(({ id, lines, editable }) => [id, lines, editable])).toEqual([
        ["1", { from: 3, to: 3 }, true],
        ["2", { from: 4, to: 6 }, true],
        ["3", undefined, false]
    ]);
    expect(artefacts[2].issues.map(({ id }) => id)).toEqual(["i", "j"]);
    expect(query).toHaveBeenCalledTimes(3);
});

it("asks nothing without components", async () => {
    const query = vi.fn();
    expect(await loadArtefacts({ query } as unknown as GropiusApi, [])).toEqual([]);
    expect(query).not.toHaveBeenCalled();
});
