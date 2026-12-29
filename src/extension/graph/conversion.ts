import type {
    ComponentVersion,
    Graph,
    Interface,
    IssueRelation,
    IssueType,
    Relation,
    ShapeStyle,
    StrokeStyle
} from "@gropius/graph-editor/dist/gropiusModel.js";
import type {
    GraphComponentVersionFragment,
    GraphRelationPartnerFragment,
    GraphShapeFragment
} from "../../gql/graphql";
import type { GraphVersion } from "../../shared/graphApi";

/** How many issues of an aggregated issue the graph shows, 0 to leave it out */
type CountIssues = (aggregatedIssue: { id: string; count: number }) => number;

export function toGraph(
    versions: GraphComponentVersionFragment[],
    countIssues: CountIssues,
    issueRelations: IssueRelation[]
): Graph {
    return {
        components: versions.map((version) => toComponent(version, countIssues)),
        relations: toRelations(versions.flatMap(relationPartners)),
        issueRelations
    };
}

/** The issue relations between everything these versions are affected by */
export function aggregatedIssueRelations(versions: GraphComponentVersionFragment[]): IssueRelation[] {
    const relations = versions
        .flatMap(relationPartners)
        .flatMap((partner) => partner.aggregatedIssues.nodes)
        .flatMap((start) =>
            start.outgoingRelations.nodes.map(({ end, count }) => ({ start: start.id, end: end.id, count }))
        );
    return mergeIssueRelations(relations);
}

/** The server has one relation for each type, the graph shows one line for all of them */
export function mergeIssueRelations(relations: IssueRelation[]): IssueRelation[] {
    const merged = new Map<string, IssueRelation>();
    for (const relation of relations) {
        const key = `${relation.start} ${relation.end}`;
        merged.set(key, { ...relation, count: relation.count + (merged.get(key)?.count ?? 0) });
    }
    return [...merged.values()];
}

export function toGraphVersion(version: GraphComponentVersionFragment, mapped: ReadonlySet<string>): GraphVersion {
    return {
        id: version.id,
        version: version.version,
        componentId: version.component.id,
        componentName: version.component.name,
        mapped: mapped.has(version.id)
    };
}

function relationPartners(version: GraphComponentVersionFragment): GraphRelationPartnerFragment[] {
    return [version, ...version.interfaceDefinitions.nodes.flatMap(({ visibleInterface }) => visibleInterface ?? [])];
}

function toComponent(version: GraphComponentVersionFragment, countIssues: CountIssues): ComponentVersion {
    return {
        id: version.id,
        name: version.component.name,
        version: version.version,
        style: toShapeStyle(version.component.template),
        issueTypes: toIssueTypes(version, countIssues),
        interfaces: version.interfaceDefinitions.nodes.flatMap((definition): Interface[] => {
            const { visibleInterface, interfaceSpecificationVersion } = definition;
            if (visibleInterface == null) {
                return [];
            }
            const { interfaceSpecification } = interfaceSpecificationVersion;
            return [
                {
                    id: visibleInterface.id,
                    name: interfaceSpecification.name,
                    version: interfaceSpecificationVersion.version,
                    style: toShapeStyle(interfaceSpecification.template),
                    issueTypes: toIssueTypes(visibleInterface, countIssues),
                    contextMenu: null
                }
            ];
        }),
        contextMenu: null
    };
}

/** Only the relations between the given elements */
function toRelations(partners: GraphRelationPartnerFragment[]): Relation[] {
    const ids = new Set(partners.map(({ id }) => id));
    return partners.flatMap((partner) =>
        partner.outgoingRelations.nodes.flatMap(({ id, end, template }) =>
            end != null && ids.has(end.id)
                ? [
                      {
                          id,
                          name: template.name,
                          start: partner.id,
                          end: end.id,
                          style: { ...toStroke(template.stroke), marker: template.markerType },
                          contextMenu: null
                      }
                  ]
                : []
        )
    );
}

/** Open issues first */
function toIssueTypes(partner: GraphRelationPartnerFragment, countIssues: CountIssues): IssueType[] {
    return partner.aggregatedIssues.nodes
        .map((issue) => ({
            id: issue.id,
            name: issue.type.name,
            iconPath: issue.type.iconPath,
            count: countIssues(issue),
            isOpen: issue.isOpen
        }))
        .filter(({ count }) => count > 0)
        .sort((a, b) => Number(b.isOpen) - Number(a.isOpen) || a.name.localeCompare(b.name));
}

function toShapeStyle(template: GraphShapeFragment): ShapeStyle {
    return {
        shape: template.shapeType,
        radius: template.shapeRadius ?? undefined,
        fill: template.fill ?? undefined,
        ...toStroke(template.stroke)
    };
}

function toStroke(stroke: GraphShapeFragment["stroke"]): StrokeStyle {
    // an element without a stroke of its template gets one in the colour of the theme
    return { stroke: { color: stroke?.color ?? undefined, dash: stroke?.dash ?? undefined } };
}
