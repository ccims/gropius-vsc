import { describe, expect, it } from "vitest";
import type { GraphAffectingIssueFragment, GraphIssueQuery } from "../../../src/gql/graphql";
import { issuesByAggregatedIssue, relatedIssues, toIssueGraphView } from "../../../src/extension/graph/issueGraph";
import { affectedVersions, chooseVersions } from "../../../src/extension/graph/issueVersions";
import type { AffectedVersion } from "../../../src/extension/graph/issueVersions";
import { affectingIssue, aggregatedIssue, componentVersion } from "./data";

type Issue = Extract<GraphIssueQuery["node"], { __typename: "Issue" }>;

function issue(
    base: GraphAffectingIssueFragment,
    incoming: (GraphAffectingIssueFragment | null)[],
    outgoing: (GraphAffectingIssueFragment | null)[]
): Issue {
    return {
        ...base,
        incomingRelations: {
            __typename: "IssueRelationConnection",
            nodes: incoming.map((other) => ({ __typename: "IssueRelation", issue: other }))
        },
        outgoingRelations: {
            __typename: "IssueRelationConnection",
            nodes: outgoing.map((other) => ({ __typename: "IssueRelation", relatedIssue: other }))
        }
    };
}

describe("chooseVersions", () => {
    const affected = (componentId: string, versionId: string, relations = 0): AffectedVersion => ({
        aggregatedIssueId: "",
        componentId,
        versionId,
        relations
    });
    const versions = [affected("shop", "1", 9), affected("shop", "2", 1), affected("shop", "3", 5)];

    it("prefers the listed version, then a mapped one, then the one with the most relations", () => {
        expect(chooseVersions([versions], "2", new Set(["3"]))).toEqual(new Set(["2"]));
        expect(chooseVersions([versions], undefined, new Set(["2", "3"]))).toEqual(new Set(["3"]));
        expect(chooseVersions([versions], undefined, new Set())).toEqual(new Set(["1"]));
    });

    it("chooses one version of each component", () => {
        const chosen = chooseVersions([[...versions, affected("api", "4")]], undefined, new Set());
        expect(chosen).toEqual(new Set(["1", "4"]));
    });

    it("uses the version of the first issue for the others if they affect it, too", () => {
        const others = [affected("shop", "2", 100), affected("shop", "1")];
        expect(chooseVersions([versions, others], undefined, new Set())).toEqual(new Set(["1"]));
        expect(chooseVersions([versions, [affected("shop", "4")]], undefined, new Set())).toEqual(new Set(["1", "4"]));
    });
});

it("finds the version of an affected interface", () => {
    const affecting = affectingIssue("issue", { x: "a" });
    const [node] = affecting.aggregatedBy.nodes;
    if (node.relationPartner.__typename !== "ComponentVersion") {
        throw new Error("unexpected");
    }
    node.relationPartner = {
        __typename: "Interface",
        interfaceDefinition: { __typename: "InterfaceDefinition", componentVersion: node.relationPartner }
    };
    expect(affectedVersions(affecting)).toEqual([
        { aggregatedIssueId: "x", versionId: "a", componentId: "component-of-a", relations: 3 }
    ]);
});

it("returns every related issue once, without the issue itself and those the user may not see", () => {
    const other = affectingIssue("other");
    const main = affectingIssue("main");
    expect(relatedIssues(issue(main, [other, null, main], [other]))).toEqual([other]);
});

it("shows only the issue and its related issues, with their relations", () => {
    const main = affectingIssue("main", { x: "a" });
    const other = affectingIssue("other", { y: "b", hidden: "c" });
    const versions = [
        componentVersion("a", { issues: [aggregatedIssue("x", { count: 7 }), aggregatedIssue("unrelated")] }),
        componentVersion("b", { issues: [aggregatedIssue("y", { count: 7 }, ["unrelated"])] })
    ];
    const shown = issuesByAggregatedIssue([main, other]);
    const { key, graph } = toIssueGraphView(issue(main, [], [other, other]), versions, shown, new Set(["a"]));
    expect(key).toBe("main");
    expect(graph.components.map(({ issueTypes }) => issueTypes.map(({ id, count }) => [id, count]))).toEqual([
        [["x", 1]],
        [["y", 1]]
    ]);
    expect(graph.issueRelations).toContainEqual({ start: "x", end: "y", count: 2 });
    expect(shown.get("x")).toEqual([{ id: "main", title: "Title of main" }]);
});
