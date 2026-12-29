import type { Graph, GraphLayout } from "@gropius/graph-editor/dist/gropiusModel.js";

/** The key of the graph of the workspace, see {@link GraphView} */
export const WORKSPACE_KEY = "workspace";

export interface GraphVersion {
    id: string;
    version: string;
    componentId: string;
    componentName: string;
    /** Whether a folder of the workspace belongs to it */
    mapped: boolean;
}

export interface GraphView {
    /** Identifies the graph: the id of the issue, or {@link WORKSPACE_KEY} */
    key: string;
    graph: Graph;
    /** What is known about the components of the graph */
    versions: GraphVersion[];
    /** Why there is nothing to show, if the graph has no components */
    emptyMessage: string;
}

export interface GraphApi {
    load(): Promise<GraphView>;
    /** Opens the issue, or lets the user choose one if there are several */
    openAggregatedIssue(id: string): Promise<void>;
    showIssues(version: GraphVersion): Promise<void>;
}

export interface GraphEvents {
    /** Something the graph shows may have changed, or the panel shows another graph now */
    graphChanged: null;
}

export interface GraphFilter {
    open: boolean;
    closed: boolean;
    relations: boolean;
    /** Names of the issue types that are not shown */
    hiddenTypes: string[];
}

export interface GraphViewport {
    scroll: { x: number; y: number };
    zoom: number;
}

/** What the webview keeps while it is hidden and after a restart of VS Code */
export interface GraphState {
    key: string;
    filter: GraphFilter;
    layout: GraphLayout;
    viewport?: GraphViewport;
}
