import {
    ArtefactsOfComponentsDocument,
    MoreArtefactsOfComponentDocument,
    MoreIssuesOfArtefactDocument
} from "../../gql/graphql";
import type { ArtefactIssueInfoFragment, ArtefactIssuePageFragment, ArtefactPageFragment } from "../../gql/graphql";
import type { GropiusApi } from "../services";
import { toLineRange } from "./model";
import type { Artefact, ArtefactIssue } from "./model";

/** Loads all artefacts of the components: one request, except for components with more artefacts than fit on a page */
export async function loadArtefacts(api: GropiusApi, componentIds: string[]): Promise<Artefact[]> {
    if (componentIds.length === 0) {
        return [];
    }
    const result = await api.query(ArtefactsOfComponentsDocument, { ids: componentIds, count: componentIds.length });
    const artefacts = await Promise.all(
        result.components.nodes.map(async ({ id, hasPermission, artefacts }) => {
            const nodes = await allNodes(artefacts, async (after) => {
                const { node } = await api.query(MoreArtefactsOfComponentDocument, { component: id, after });
                return node?.__typename === "Component" ? node.artefacts : undefined;
            });
            return Promise.all(
                nodes.map((node) => toArtefact(api, { trackableId: id, editable: hasPermission }, node))
            );
        })
    );
    return artefacts.flat();
}

async function toArtefact(
    api: GropiusApi,
    component: Pick<Artefact, "trackableId" | "editable">,
    node: ArtefactPageFragment["nodes"][number]
): Promise<Artefact> {
    const issues = await allNodes<ArtefactIssuePageFragment["nodes"][number]>(node.issues, async (after) => {
        const more = await api.query(MoreIssuesOfArtefactDocument, { artefact: node.id, after });
        return more.node?.__typename === "Artefact" ? more.node.issues : undefined;
    });
    return {
        id: node.id,
        file: node.file,
        lines: toLineRange(node.from, node.to),
        ...component,
        issues: issues.map(toArtefactIssue)
    };
}

export function toArtefactIssue({ id, title, type, state }: ArtefactIssueInfoFragment): ArtefactIssue {
    return { id, title, type: type.name, iconPath: type.iconPath, state: state.name, isOpen: state.isOpen };
}

interface Page<T> {
    nodes: T[];
    pageInfo: { hasNextPage: boolean; endCursor?: string | null };
}

export async function allNodes<T>(
    first: Page<T>,
    next: (after: string | null | undefined) => Promise<Page<T> | undefined>
): Promise<T[]> {
    const nodes = [...first.nodes];
    let page: Page<T> | undefined = first;
    while (page?.pageInfo.hasNextPage) {
        page = await next(page.pageInfo.endCursor);
        nodes.push(...(page?.nodes ?? []));
    }
    return nodes;
}
