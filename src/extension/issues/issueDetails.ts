import * as vscode from "vscode";
import type { IssueEvents } from "../../shared/issueApi";
import { errorMessage } from "../../shared/rpc";
import type { CommonEvents } from "../../shared/rpc";
import type { Services } from "../services";
import { WebviewConnection } from "../webview";
import { IssueDetailsApi } from "./details/issueDetailsApi";
import { openIssueInBrowser } from "./details/openInBrowser";

export function registerIssueDetails(services: Services): void {
    services.context.subscriptions.push(
        vscode.window.registerWebviewViewProvider("gropius.issue", new IssueDetailsView(services)),
        vscode.commands.registerCommand("gropius.openIssueInBrowser", async () => {
            try {
                await openIssueInBrowser(services);
            } catch (error) {
                void vscode.window.showErrorMessage(`Could not open the issue in the browser: ${errorMessage(error)}`);
            }
        })
    );
}

class IssueDetailsView implements vscode.WebviewViewProvider {
    constructor(private readonly services: Services) {}

    /** Called again after the view was closed or moved */
    resolveWebviewView(view: vscode.WebviewView): void {
        const { context, issues, session } = this.services;
        const api = new IssueDetailsApi(this.services, (title) => (view.description = title));
        const connection = new WebviewConnection<IssueEvents & CommonEvents>(
            view.webview,
            context.extensionUri,
            "issue",
            "Issue Details",
            api,
            URL.canParse(session.url ?? "") ? [new URL(session.url!).origin] : []
        );
        const subscriptions = vscode.Disposable.from(
            connection,
            issues.onDidChangeCurrentIssue((issueId) => {
                view.description = undefined;
                connection.send("issueSelected", { issueId });
            }),
            issues.onDidChangeIssue((issueId) => connection.send("issueChanged", { issueId }))
        );
        view.onDidDispose(() => subscriptions.dispose());
    }
}
