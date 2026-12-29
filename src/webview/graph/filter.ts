import type { ComponentVersion, Graph, Interface, IssueType } from "@gropius/graph-editor";
import { WORKSPACE_KEY } from "../../shared/graphApi";
import type { GraphFilter } from "../../shared/graphApi";

/** In the graph of an issue closed issues are important, too: it may be closed itself */
export function defaultFilter(key: string): GraphFilter {
    return { open: true, closed: key !== WORKSPACE_KEY, relations: true, hiddenTypes: [] };
}

export function filterGraph(graph: Graph, filter: GraphFilter): Graph {
    const isShown = ({ isOpen, name }: IssueType) =>
        (isOpen ? filter.open : filter.closed) && !filter.hiddenTypes.includes(name);
    const filterIssues = <T extends ComponentVersion | Interface>(affected: T): T => ({
        ...affected,
        issueTypes: affected.issueTypes.filter(isShown)
    });
    return {
        components: graph.components.map((component) => ({
            ...filterIssues(component),
            interfaces: component.interfaces.map(filterIssues)
        })),
        relations: graph.relations,
        // the editor leaves out the relations of issues that are not shown
        issueRelations: filter.relations ? graph.issueRelations : []
    };
}

export type IssueTypeIcon = Pick<IssueType, "name" | "iconPath">;

/** Types of different templates with the same name are one for the user */
export function issueTypesOf(graph: Graph): IssueTypeIcon[] {
    const types = new Map<string, IssueTypeIcon>();
    for (const { name, iconPath } of affectedElements(graph).flatMap(({ issueTypes }) => issueTypes)) {
        types.set(name, { name, iconPath });
    }
    return [...types.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/** Everything that has issues: components and their interfaces */
export function affectedElements(graph: Graph): (ComponentVersion | Interface)[] {
    return graph.components.flatMap((component) => [component, ...component.interfaces]);
}
