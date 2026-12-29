import * as vscode from "vscode";
import type { GraphApi, GraphEvents, GraphView } from "../../shared/graphApi";
import { errorMessage } from "../../shared/rpc";
import { accountOf } from "../account";
import { Coalesced } from "../coalesce";
import type { Services } from "../services";
import { WebviewConnection } from "../webview";
import type { GraphSource, LoadedGraph } from "./graphSource";

/** @property key see {@link GraphView} */
export interface ShownGraph {
    key: string;
    source: GraphSource;
}

/** An editor panel with a graph, shows another one with {@link show} */
export class GraphPanel {
    private readonly connection: WebviewConnection<GraphEvents>;
    private loaded: LoadedGraph | undefined;
    /** Who the shown graph was loaded for */
    private account: string | undefined;

    constructor(
        private readonly services: Services,
        private readonly panel: vscode.WebviewPanel,
        /** The title while no graph is shown */
        private readonly title: string,
        private shown: ShownGraph
    ) {
        const api: GraphApi = {
            load: () => this.load(),
            openAggregatedIssue: (id) => this.openAggregatedIssue(id),
            showIssues: ({ id, version, componentId, componentName }) =>
                services.issues.showIssues({ componentId, componentName, version: { id, version } })
        };
        this.connection = new WebviewConnection(panel.webview, services.context.extensionUri, "graph", title, api);
        const changed = new Coalesced(() => this.connection.send("graphChanged", null));
        const reload = () => changed.request();
        const subscriptions = vscode.Disposable.from(
            this.connection,
            changed,
            services.issues.onDidChangeIssue(({ part }) => part !== "comments" && reload()),
            services.mapping.onDidChange(reload),
            services.session.onDidChange(reload)
        );
        panel.onDidDispose(() => subscriptions.dispose());
    }

    show(graph: ShownGraph): void {
        this.shown = graph;
        this.panel.reveal();
        this.connection.send("graphChanged", null);
    }

    private async load(): Promise<GraphView> {
        const { shown } = this;
        const account = accountOf(this.services.session);
        if (account === undefined) {
            return this.showNothing("Sign in to see the graph.");
        }
        try {
            const loaded = await shown.source();
            if (shown === this.shown) {
                this.loaded = loaded;
                this.account = account;
                this.panel.title = loaded.title;
            }
            return loaded.view;
        } catch (error) {
            // the webview keeps the last graph if loading fails, but one of another account must not stay
            if (this.loaded && this.account !== account) {
                return this.showNothing(errorMessage(error));
            }
            throw error;
        }
    }

    /** The key stays, so that the webview keeps the layout for the time after the next sign-in */
    private showNothing(message: string): GraphView {
        this.loaded = undefined;
        this.panel.title = this.title;
        return {
            key: this.shown.key,
            graph: { components: [], relations: [], issueRelations: [] },
            versions: [],
            emptyMessage: message
        };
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
