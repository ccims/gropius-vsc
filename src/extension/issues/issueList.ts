import * as vscode from "vscode";
import { errorMessage } from "../../shared/rpc";
import type { IssueScope, Services } from "../services";
import { findIssue } from "./list/findIssue";
import { IssueListView } from "./list/issueListView";
import { ListedScope, mappedComponents } from "./list/listedScope";

export function registerIssueList(services: Services): void {
    const { context, issues, api, mapping, session, log } = services;
    const listedScope = new ListedScope(services);
    const view = new IssueListView(services, listedScope);

    const command = (name: string, run: (argument: unknown) => Promise<unknown>) =>
        vscode.commands.registerCommand(name, async (argument?: unknown) => {
            try {
                await run(argument);
            } catch (error) {
                log.error(name, error);
                void vscode.window.showErrorMessage(errorMessage(error));
            }
        });

    context.subscriptions.push(
        listedScope,
        view,
        vscode.window.registerWebviewViewProvider("gropius.issues", view, {
            // keeps the loaded issues, the position in the list and what the user entered
            webviewOptions: { retainContextWhenHidden: true }
        }),
        command("gropius.showIssues", async (argument) => {
            const scope = scopeOf(argument) ?? (await pickComponent());
            if (scope) {
                await issues.showIssues(scope);
            }
        }),
        command("gropius.createIssue", async (argument) => {
            const scope = scopeOf(argument) ?? listedScope.current ?? (await pickComponent());
            if (scope) {
                await view.showNewIssueForm(scope);
            }
        }),
        command("gropius.openIssue", async () => {
            const issueId = await findIssue(api);
            if (issueId !== undefined) {
                await issues.showIssue(issueId);
            }
        }),
        command("gropius.issues.openInBrowser", async (argument) => {
            const row = argument as IssueRow;
            const url = `${session.url}/components/${row.componentId}/issues/${row.issueId}`;
            await vscode.env.openExternal(vscode.Uri.parse(url));
        }),
        command("gropius.issues.showGraph", async (argument) =>
            vscode.commands.executeCommand("gropius.showIssueGraph", (argument as IssueRow).issueId)
        )
    );

    async function pickComponent(): Promise<IssueScope | undefined> {
        const components = mappedComponents(mapping.components);
        if (components.length === 0) {
            const mapFolder = "Map a Folder";
            const message = "No folder of this workspace belongs to a Gropius component yet.";
            if ((await vscode.window.showInformationMessage(message, mapFolder)) === mapFolder) {
                await vscode.commands.executeCommand("gropius.mapFolder");
            }
            return undefined;
        }
        const picked = await vscode.window.showQuickPick(
            components.map(({ id, name }) => ({ id, label: name })),
            { title: "Issues of a Component", placeHolder: "Select a component of this workspace" }
        );
        return picked && { componentId: picked.id, componentName: picked.label };
    }
}

/** The `data-vscode-context` of an issue in the list */
interface IssueRow {
    issueId: string;
    componentId: string;
}

/** A scope, or something that has one, like the items of the component tree */
export function scopeOf(argument: unknown): IssueScope | undefined {
    if (typeof argument !== "object" || argument === null) {
        return undefined;
    }
    if ("scope" in argument) {
        return scopeOf(argument.scope);
    }
    return "componentId" in argument && "componentName" in argument ? (argument as IssueScope) : undefined;
}
