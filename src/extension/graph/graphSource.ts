import { GraphComponentVersionsDocument } from "../../gql/graphql";
import type { GraphComponentVersionFragment } from "../../gql/graphql";
import type { GraphView } from "../../shared/graphApi";
import type { ComponentMapping, GropiusApi } from "../services";

export interface IssueReference {
    id: string;
    title: string;
}

export interface LoadedGraph {
    title: string;
    view: GraphView;
    /** The issues behind an aggregated issue of the graph */
    issuesOf(aggregatedIssueId: string): Promise<IssueReference[]>;
}

/** Loads one of the graphs */
export type GraphSource = () => Promise<LoadedGraph>;

export function mappedVersionIds(mapping: ComponentMapping): Set<string> {
    return new Set(mapping.components.flatMap(({ versions }) => versions.map(({ id }) => id)));
}

export async function loadVersions(
    api: GropiusApi,
    ids: ReadonlySet<string>
): Promise<GraphComponentVersionFragment[]> {
    if (ids.size === 0) {
        return [];
    }
    const { components } = await api.query(GraphComponentVersionsDocument, { ids: [...ids] });
    return components.nodes.flatMap(({ versions }) => versions.nodes);
}
