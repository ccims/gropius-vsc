import type { GraphAffectingIssueFragment } from "../../gql/graphql";

/** A version of a component (or an interface of it) an issue affects */
export interface AffectedVersion {
    aggregatedIssueId: string;
    versionId: string;
    componentId: string;
    /** Number of relations to other components */
    relations: number;
}

export function affectedVersions(issue: GraphAffectingIssueFragment): AffectedVersion[] {
    return issue.aggregatedBy.nodes.map(({ id, relationPartner }) => {
        const version =
            relationPartner.__typename === "Interface"
                ? relationPartner.interfaceDefinition.componentVersion
                : relationPartner;
        return {
            aggregatedIssueId: id,
            versionId: version.id,
            componentId: version.component.id,
            relations: version.incomingRelations.totalCount + version.outgoingRelations.totalCount
        };
    });
}

/**
 * An issue often affects many versions of a component, the graph shows only the most relevant one: the version whose
 * issues are listed, then a version that is mapped in the workspace, then the one with the most relations.
 *
 * @param issues what each issue affects, the issue of the graph first: the others use its versions if they can
 * @returns the ids of the versions to show
 */
export function chooseVersions(
    issues: AffectedVersion[][],
    listed: string | undefined,
    mapped: ReadonlySet<string>
): Set<string> {
    const chosen = new Set<string>();
    const compare = (a: AffectedVersion, b: AffectedVersion) =>
        Number(b.versionId === listed) - Number(a.versionId === listed) ||
        Number(mapped.has(b.versionId)) - Number(mapped.has(a.versionId)) ||
        b.relations - a.relations;
    for (const affected of issues) {
        const settled = new Set(
            affected.filter(({ versionId }) => chosen.has(versionId)).map(({ componentId }) => componentId)
        );
        for (const { componentId, versionId } of affected.toSorted(compare)) {
            if (!settled.has(componentId)) {
                settled.add(componentId);
                chosen.add(versionId);
            }
        }
    }
    return chosen;
}
