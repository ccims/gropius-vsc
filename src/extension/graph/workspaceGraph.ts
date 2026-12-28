import { GraphAggregatedIssueDocument } from "../../gql/graphql";
import { WORKSPACE_KEY } from "../../shared/graphApi";
import type { Services } from "../services";
import { aggregatedIssueRelations, toGraph, toGraphVersion } from "./conversion";
import { loadVersions, mappedVersionIds } from "./graphSource";
import type { GraphSource } from "./graphSource";

/** All component versions the workspace is mapped to, with all their issues */
export function workspaceGraph({ api, mapping }: Pick<Services, "api" | "mapping">): GraphSource {
    return async () => {
        const mapped = mappedVersionIds(mapping);
        const versions = await loadVersions(api, mapped);
        return {
            title: "Workspace Graph",
            view: {
                key: WORKSPACE_KEY,
                graph: toGraph(versions, ({ count }) => count, aggregatedIssueRelations(versions)),
                versions: versions.map((version) => toGraphVersion(version, mapped)),
                emptyMessage: "No version of a component is mapped in this workspace."
            },
            async issuesOf(id) {
                const { node } = await api.query(GraphAggregatedIssueDocument, { id });
                return node?.__typename === "AggregatedIssue" ? node.issues.nodes : [];
            }
        };
    };
}
