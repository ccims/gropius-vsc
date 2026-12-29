import * as vscode from "vscode";
import type { IssueEvents } from "../../shared/issueApi";
import type { CommonEvents } from "../../shared/rpc";
import { registerCommand } from "../command";
import type { IssueChange, Services } from "../services";
import { WebviewConnection } from "../webview";
import { IssueDetailsApi } from "./details/issueDetailsApi";
import { openIssueInBrowser } from "./details/openInBrowser";

export function registerIssueDetails(services: Services): void {
    const { context, log } = services;
    context.subscriptions.push(
        vscode.window.registerWebviewViewProvider("gropius.issue", new IssueDetailsView(services)),
        registerCommand(log, "gropius.openIssueInBrowser", () => openIssueInBrowser(services))
    );
}

class IssueDetailsView implements vscode.WebviewViewProvider {
    constructor(private readonly services: Services) {}

    /** Called again after the view was closed or moved */
    resolveWebviewView(view: vscode.WebviewView): void {
        const { context, issues, mapping, session } = this.services;
        const api = new IssueDetailsApi(this.services, (title) => (view.description = title));
        const connection = new WebviewConnection<IssueEvents & CommonEvents>(
            view.webview,
            context.extensionUri,
            "issue",
            "Issue Details",
            api,
            URL.canParse(session.url ?? "") ? [new URL(session.url!).origin] : []
        );
        // not delayed: a change made here is only finished once the webview knows that it has to load again
        const sendChanged = (change: IssueChange) => {
            api.issueChanged(change);
            connection.send("issueChanged", { issueId: change.issueId });
        };
        const subscriptions = vscode.Disposable.from(
            connection,
            issues.onDidChangeCurrentIssue((issueId) => {
                view.description = undefined;
                connection.send("issueSelected", { issueId });
            }),
            issues.onDidChangeIssue(sendChanged),
            // also fired by the command that refreshes everything
            mapping.onDidChange(() => sendChanged({ issueId: undefined }))
        );
        view.onDidDispose(() => subscriptions.dispose());
    }
}
