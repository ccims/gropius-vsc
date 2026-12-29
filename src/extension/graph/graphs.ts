import * as vscode from "vscode";
import { WORKSPACE_KEY } from "../../shared/graphApi";
import type { GraphState } from "../../shared/graphApi";
import type { Services } from "../services";
import { GraphPanel } from "./graphPanel";
import type { GraphSource } from "./graphSource";
import { issueGraph } from "./issueGraph";
import { workspaceGraph } from "./workspaceGraph";

export function registerGraphs(services: Services): void {
    const showWorkspaceGraph = registerPanel(services, "gropius.workspaceGraph", "Workspace Graph", () =>
        workspaceGraph(services)
    );
    const showIssueGraph = registerPanel(services, "gropius.issueGraph", "Issue Graph", (issueId) =>
        issueGraph(services, issueId)
    );
    services.context.subscriptions.push(
        vscode.commands.registerCommand("gropius.showWorkspaceGraph", () => showWorkspaceGraph(WORKSPACE_KEY)),
        // a menu may pass something else than an id
        vscode.commands.registerCommand("gropius.showIssueGraph", (argument?: unknown) => {
            const issueId = typeof argument === "string" ? argument : services.issues.currentIssueId;
            if (issueId === undefined) {
                void vscode.window.showInformationMessage("Open an issue first to see its graph.");
            } else {
                showIssueGraph(issueId);
            }
        })
    );
}

/**
 * One panel for each kind of graph, also after a restart of VS Code
 *
 * @param createSource gets the key of the graph, see {@link GraphState}
 * @returns shows the graph with a key
 */
function registerPanel(
    services: Services,
    viewType: string,
    title: string,
    createSource: (key: string) => GraphSource
): (key: string) => void {
    const { subscriptions, workspaceState } = services.context;
    let current: GraphPanel | undefined;
    const open = (panel: vscode.WebviewPanel, key: string) => {
        const opened = new GraphPanel(services, panel, title, { key, source: createSource(key) });
        current = opened;
        panel.onDidDispose(() => {
            if (current === opened) {
                current = undefined;
            }
        });
    };
    subscriptions.push(
        vscode.window.registerWebviewPanelSerializer(viewType, {
            async deserializeWebviewPanel(panel: vscode.WebviewPanel, state: GraphState | undefined) {
                // the webview only has a state once it has shown a graph, which may be missing or that of another issue
                const key = workspaceState.get<string>(viewType) ?? state?.key;
                if (key === undefined) {
                    panel.dispose();
                } else {
                    open(panel, key);
                }
            }
        })
    );
    return (key) => {
        void workspaceState.update(viewType, key);
        if (current === undefined) {
            open(vscode.window.createWebviewPanel(viewType, title, vscode.ViewColumn.Active), key);
        } else {
            current.show({ key, source: createSource(key) });
        }
    };
}
