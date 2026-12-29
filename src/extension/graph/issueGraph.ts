import { GraphIssueDocument } from "../../gql/graphql";
import type { GraphAffectingIssueFragment, GraphComponentVersionFragment, GraphIssueQuery } from "../../gql/graphql";
import type { GraphView } from "../../shared/graphApi";
import type { Services } from "../services";
import { mergeIssueRelations, toGraph, toGraphVersion } from "./conversion";
import { loadVersions, mappedVersionIds } from "./graphSource";
import type { GraphSource, IssueReference } from "./graphSource";
import { affectedVersions, chooseVersions } from "./issueVersions";

type Issue = Extract<GraphIssueQuery["node"], { __typename: "Issue" }>;

/** The versions an issue and its related issues affect, with only these issues */
export function issueGraph(
    { api, mapping, issues }: Pick<Services, "api" | "mapping" | "issues">,
    issueId: string
): GraphSource {
    return async () => {
        const { node } = await api.query(GraphIssueDocument, { id: issueId });
        if (node?.__typename !== "Issue") {
            throw new Error("The issue does not exist any more, or you may not see it.");
        }
        const mapped = mappedVersionIds(mapping);
        const shownIssues = [node, ...relatedIssues(node)];
        const ids = chooseVersions(shownIssues.map(affectedVersions), issues.scope?.version?.id, mapped);
        const versions = await loadVersions(api, ids);
        const byAggregatedIssue = issuesByAggregatedIssue(shownIssues);
        return {
            title: node.title,
            view: toIssueGraphView(node, versions, byAggregatedIssue, mapped),
            issuesOf: async (id) => byAggregatedIssue.get(id) ?? []
        };
    };
}

/** Without duplicates: two issues can have relations of several types */
export function relatedIssues(issue: Issue): GraphAffectingIssueFragment[] {
    const related = [
        ...issue.incomingRelations.nodes.map((relation) => relation.issue),
        ...issue.outgoingRelations.nodes.map((relation) => relation.relatedIssue)
    ].filter((other) => other != null);
    const byId = new Map(related.map((other) => [other.id, other]));
    byId.delete(issue.id);
    return [...byId.values()];
}

export function issuesByAggregatedIssue(issues: GraphAffectingIssueFragment[]): Map<string, IssueReference[]> {
    const result = new Map<string, IssueReference[]>();
    for (const { id, title, aggregatedBy } of issues) {
        for (const aggregated of aggregatedBy.nodes) {
            result.set(aggregated.id, [...(result.get(aggregated.id) ?? []), { id, title }]);
        }
    }
    return result;
}

export function toIssueGraphView(
    issue: Issue,
    versions: GraphComponentVersionFragment[],
    shownIssues: ReadonlyMap<string, IssueReference[]>,
    mapped: ReadonlySet<string>
): GraphView {
    const between = (starts: GraphAffectingIssueFragment | null, ends: GraphAffectingIssueFragment | null) =>
        (starts?.aggregatedBy.nodes ?? []).flatMap((start) =>
            (ends?.aggregatedBy.nodes ?? []).map((end) => ({ start: start.id, end: end.id, count: 1 }))
        );
    const relations = [
        ...issue.incomingRelations.nodes.flatMap((relation) => between(relation.issue, issue)),
        ...issue.outgoingRelations.nodes.flatMap((relation) => between(issue, relation.relatedIssue))
    ];
    return {
        key: issue.id,
        // relations to versions that are not shown are ignored by the graph
        graph: toGraph(versions, ({ id }) => shownIssues.get(id)?.length ?? 0, mergeIssueRelations(relations)),
        versions: versions.map((version) => toGraphVersion(version, mapped)),
        emptyMessage: "Neither this issue nor its related issues affect a version of a component."
    };
}
