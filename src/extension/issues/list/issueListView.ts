import * as vscode from "vscode";
import { ComponentVersionsForScopeDocument, IssueListFilterOptionsDocument } from "../../../gql/graphql";
import type { FilterOption, IssueListApi, IssueListEvents, Shown } from "../../../shared/issueListApi";
import type { CommonEvents } from "../../../shared/rpc";
import type { IssueScope, Services } from "../../services";
import { WebviewConnection } from "../../webview";
import { mappedComponents } from "./listedScope";
import type { ListedScope } from "./listedScope";
import { loadIssues } from "./loadIssues";
import { createIssue, newIssueOptions } from "./newIssue";

export class IssueListView implements vscode.WebviewViewProvider, vscode.Disposable {
    private connection: WebviewConnection<IssueListEvents & CommonEvents> | undefined;
    /** Opened as soon as the view is loaded */
    private requestedForm: IssueScope | undefined;
    private readonly subscriptions: vscode.Disposable[];

    constructor(
        private readonly services: Services,
        private readonly scope: ListedScope
    ) {
        const { issues, mapping } = services;
        const sendShown = () => this.connection?.send("shown", this.shown());
        const sendChanged = (issueId?: string) => this.connection?.send("issueChanged", { issueId });
        this.subscriptions = [
            scope.onDidChange(sendShown),
            issues.onDidChangeCurrentIssue(sendShown),
            issues.onDidChangeIssue(sendChanged),
            // also fired by the command that refreshes everything
            mapping.onDidChange(() => sendChanged())
        ];
    }

    resolveWebviewView(view: vscode.WebviewView): void {
        const { context, session } = this.services;
        const images = session.url ? [new URL(session.url).origin] : [];
        const connection = new WebviewConnection<IssueListEvents & CommonEvents>(
            view.webview,
            context.extensionUri,
            "issues",
            "Issues",
            this.api(),
            images
        );
        this.connection = connection;
        const visibility = view.onDidChangeVisibility(() => {
            if (view.visible) {
                // others may have changed something in the meantime
                connection.send("issueChanged", { issueId: undefined });
            }
        });
        view.onDidDispose(() => {
            visibility.dispose();
            connection.dispose();
            if (this.connection === connection) {
                this.connection = undefined;
            }
        });
        if (this.requestedForm) {
            connection.send("newIssue", this.requestedForm);
            this.requestedForm = undefined;
        }
    }

    async showNewIssueForm(scope: IssueScope): Promise<void> {
        if (this.connection) {
            this.connection.send("newIssue", scope);
        } else {
            this.requestedForm = scope;
        }
        await vscode.commands.executeCommand("gropius.issues.focus");
    }

    dispose(): void {
        vscode.Disposable.from(...this.subscriptions).dispose();
        this.connection?.dispose();
    }

    private shown(): Shown {
        return { scope: this.scope.current, currentIssueId: this.services.issues.currentIssueId };
    }

    private api(): IssueListApi {
        const { api, issues, mapping, session } = this.services;
        return {
            shown: async () => this.shown(),
            components: async () => mappedComponents(mapping.components),
            versions: async (component) => {
                const { node } = await api.query(ComponentVersionsForScopeDocument, { component });
                return node?.__typename === "Component" ? node.versions.nodes : [];
            },
            setScope: (scope) => issues.showIssues(scope),
            mapFolder: async () => void (await vscode.commands.executeCommand("gropius.mapFolder")),
            issues: (request) => loadIssues(api, request, session.user?.id ?? ""),
            filterOptions: (component) => this.filterOptions(component),
            showIssue: (issueId) => issues.showIssue(issueId),
            newIssueOptions: (component) => newIssueOptions(api, component),
            createIssue: async (issue) => {
                const { id, problem } = await createIssue(api, issue);
                if (problem !== undefined) {
                    void vscode.window.showWarningMessage(
                        `The issue was created, but without some of its labels or the affected version. ${problem}`
                    );
                }
                issues.issueChanged(id);
                await issues.showIssue(id);
            },
            openUrl: async (url) => void (await vscode.env.openExternal(vscode.Uri.parse(url)))
        };
    }

    private async filterOptions(component: string): Promise<FilterOption[]> {
        const { node } = await this.services.api.query(IssueListFilterOptionsDocument, { component });
        if (node?.__typename !== "Component") {
            return [];
        }
        return [
            ...node.usedIssueStates.nodes.map(({ id, name }) => ({ kind: "state" as const, id, name })),
            ...node.usedIssueTypes.nodes.map(({ id, name, iconPath }) => ({
                kind: "type" as const,
                id,
                name,
                iconPath
            })),
            ...node.usedIssuePriorities.nodes.map(({ id, name }) => ({ kind: "priority" as const, id, name })),
            ...node.usedLabels.nodes.map(({ id, name, color }) => ({ kind: "label" as const, id, name, color }))
        ];
    }
}
