import type { GraphAffectingIssueFragment, GraphComponentVersionFragment } from "../../../src/gql/graphql";

type AggregatedIssue = GraphComponentVersionFragment["aggregatedIssues"]["nodes"][number];
type Relation = GraphComponentVersionFragment["outgoingRelations"]["nodes"][number];
type InterfaceDefinition = GraphComponentVersionFragment["interfaceDefinitions"]["nodes"][number];
type Template = GraphComponentVersionFragment["component"]["template"];

const template: Template = {
    __typename: "ComponentTemplate",
    shapeType: "RECT",
    shapeRadius: null,
    fill: { __typename: "FillStyle", color: "#bbdefb" },
    stroke: null
};

export function aggregatedIssue(id: string, fields: Partial<AggregatedIssue> = {}, relatedTo: string[] = []) {
    return {
        __typename: "AggregatedIssue",
        id,
        count: 1,
        isOpen: true,
        type: { __typename: "IssueType", name: "Bug", iconPath: "M0 0" },
        outgoingRelations: {
            __typename: "AggregatedIssueRelationConnection",
            nodes: relatedTo.map((end) => ({
                __typename: "AggregatedIssueRelation",
                count: 1,
                end: { __typename: "AggregatedIssue", id: end }
            }))
        },
        ...fields
    } satisfies AggregatedIssue;
}

export function relation(id: string, end: string | null): Relation {
    return {
        __typename: "Relation",
        id,
        end: end === null ? null : { __typename: "ComponentVersion", id: end },
        template: {
            __typename: "RelationTemplate",
            name: "calls",
            markerType: "ARROW",
            stroke: { __typename: "StrokeStyle", color: "#1565c0", dash: [6, 4] }
        }
    };
}

function partner(id: string, issues: AggregatedIssue[], relations: Relation[]) {
    return {
        id,
        aggregatedIssues: { __typename: "AggregatedIssueConnection" as const, nodes: issues },
        outgoingRelations: { __typename: "RelationConnection" as const, nodes: relations }
    };
}

/** @param id null for a definition without a visible interface */
export function interfaceDefinition(
    id: string | null,
    issues: AggregatedIssue[] = [],
    relations: Relation[] = []
): InterfaceDefinition {
    return {
        __typename: "InterfaceDefinition",
        visibleInterface: id === null ? null : { __typename: "Interface", ...partner(id, issues, relations) },
        interfaceSpecificationVersion: {
            __typename: "InterfaceSpecificationVersion",
            version: "1",
            interfaceSpecification: {
                __typename: "InterfaceSpecification",
                name: "API",
                template: { ...template, __typename: "InterfaceSpecificationTemplate", shapeType: "CIRCLE" }
            }
        }
    };
}

export function componentVersion(
    id: string,
    content: { issues?: AggregatedIssue[]; relations?: Relation[]; interfaces?: InterfaceDefinition[] } = {}
): GraphComponentVersionFragment {
    return {
        __typename: "ComponentVersion",
        ...partner(id, content.issues ?? [], content.relations ?? []),
        version: "1.0",
        component: { __typename: "Component", id: `component-of-${id}`, name: `Component of ${id}`, template },
        interfaceDefinitions: { __typename: "InterfaceDefinitionConnection", nodes: content.interfaces ?? [] }
    };
}

/** @param aggregatedBy ids of aggregated issues and the version they belong to */
export function affectingIssue(id: string, aggregatedBy: Record<string, string> = {}): GraphAffectingIssueFragment {
    return {
        __typename: "Issue",
        id,
        title: `Title of ${id}`,
        aggregatedBy: {
            __typename: "AggregatedIssueConnection",
            nodes: Object.entries(aggregatedBy).map(([aggregatedId, version]) => ({
                __typename: "AggregatedIssue",
                id: aggregatedId,
                relationPartner: {
                    __typename: "ComponentVersion",
                    id: version,
                    component: { __typename: "Component", id: `component-of-${version}` },
                    incomingRelations: { __typename: "RelationConnection", totalCount: 1 },
                    outgoingRelations: { __typename: "RelationConnection", totalCount: 2 }
                }
            }))
        }
    };
}
