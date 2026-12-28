import * as vscode from "vscode";
import type { GraphApi, GraphEvents, GraphView } from "../../shared/graphApi";
import type { Services } from "../services";
import { WebviewConnection } from "../webview";
import type { GraphSource, LoadedGraph } from "./graphSource";

/** An editor panel with a graph, shows another one when `source` is changed */
export class GraphPanel {
    private readonly connection: WebviewConnection<GraphEvents>;
    private loaded: LoadedGraph | undefined;

    constructor(
        private readonly services: Services,
        private readonly panel: vscode.WebviewPanel,
        private source: GraphSource
    ) {
        const api: GraphApi = {
            load: () => this.load(),
            openAggregatedIssue: (id) => this.openAggregatedIssue(id),
            showIssues: ({ id, version, componentId, componentName }) =>
                services.issues.showIssues({ componentId, componentName, version: { id, version } })
        };
        this.connection = new WebviewConnection(
            panel.webview,
            services.context.extensionUri,
            "graph",
            panel.title,
            api
        );
        const reload = () => this.connection.send("graphChanged", null);
        const subscriptions = vscode.Disposable.from(
            this.connection,
            services.issues.onDidChangeIssue(reload),
            services.mapping.onDidChange(reload),
            services.session.onDidChange(reload)
        );
        panel.onDidDispose(() => subscriptions.dispose());
    }

    show(source: GraphSource): void {
        this.source = source;
        this.panel.reveal();
        this.connection.send("graphChanged", null);
    }

    private async load(): Promise<GraphView> {
        const { source } = this;
        const loaded = await source();
        if (source === this.source) {
            this.loaded = loaded;
            this.panel.title = loaded.title;
        }
        return loaded.view;
    }

    private async openAggregatedIssue(id: string): Promise<void> {
        const issues = (await this.loaded?.issuesOf(id)) ?? [];
        const issue =
            issues.length > 1
                ? await vscode.window.showQuickPick(
                      issues.map((issue) => ({ label: issue.title, id: issue.id })),
                      { placeHolder: "Open an issue" }
                  )
                : issues[0];
        if (issue !== undefined) {
            await this.services.issues.showIssue(issue.id);
        }
    }
}
