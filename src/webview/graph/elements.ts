import type { Graph } from "@gropius/graph-editor";
import type { GraphVersion, GraphView } from "../../shared/graphApi";
import { affectedElements } from "./filter";

/** An element of the graph the user can click on */
export interface GraphElement {
    /** For the tooltip and for screen readers */
    label: string;
    /** Not set for issues */
    version?: GraphVersion;
    /** Colour that is readable on the background of the element, undefined if the colour of the theme is */
    textColor?: string;
}

export function describeElements({
    graph,
    versions
}: Pick<GraphView, "graph" | "versions">): Map<string, GraphElement> {
    return new Map([...describeVersions(graph, versions), ...describeIssues(graph)]);
}

function describeVersions(graph: Graph, versions: GraphVersion[]): [string, GraphElement][] {
    const colors = new Map(graph.components.map(({ id, style }) => [id, readableOn(style.fill?.color)]));
    return versions.map((version) => {
        const name = `${version.componentName} ${version.version}`;
        const label = version.mapped ? `${name}, mapped in this workspace` : name;
        return [version.id, { label, version, textColor: colors.get(version.id) }];
    });
}

function describeIssues(graph: Graph): [string, GraphElement][] {
    return affectedElements(graph).flatMap(({ name: affected, issueTypes }) =>
        issueTypes.map(({ id, name, count, isOpen }): [string, GraphElement] => [
            id,
            { label: `${affected}: ${count} × ${name}, ${isOpen ? "open" : "closed"}` }
        ])
    );
}

/** Templates have the same colours in every theme, so the text on them cannot have the colour of the theme */
export function readableOn(background: string | undefined): string | undefined {
    const digits = /^#([\da-f]{3}|[\da-f]{6})$/i.exec(background ?? "")?.[1];
    if (digits === undefined) {
        return undefined;
    }
    const length = digits.length / 3;
    const [red, green, blue] = [0, 1, 2].map((index) => {
        const value = digits.slice(index * length, (index + 1) * length);
        return parseInt(value.repeat(2 / length), 16);
    });
    return 0.299 * red + 0.587 * green + 0.114 * blue > 140 ? "#000000" : "#ffffff";
}
