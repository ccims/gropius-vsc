import * as vscode from "vscode";
import type { IssueNavigation, IssueScope } from "../services";

export class IssueNavigator implements IssueNavigation, vscode.Disposable {
    private readonly scopeEmitter = new vscode.EventEmitter<IssueScope | undefined>();
    private readonly currentIssueEmitter = new vscode.EventEmitter<string | undefined>();
    private readonly issueEmitter = new vscode.EventEmitter<string | undefined>();
    readonly onDidChangeScope = this.scopeEmitter.event;
    readonly onDidChangeCurrentIssue = this.currentIssueEmitter.event;
    readonly onDidChangeIssue = this.issueEmitter.event;
    scope: IssueScope | undefined;
    currentIssueId: string | undefined;

    async showIssues(scope: IssueScope): Promise<void> {
        this.scope = scope;
        this.scopeEmitter.fire(scope);
        await vscode.commands.executeCommand("gropius.issues.focus");
    }

    async showIssue(issueId: string): Promise<void> {
        this.select(issueId);
        await vscode.commands.executeCommand("gropius.issue.focus");
    }

    /** Nothing is shown any more, for example because the user signed out */
    clear(): void {
        this.scope = undefined;
        this.scopeEmitter.fire(undefined);
        this.select(undefined);
    }

    issueChanged(issueId: string | undefined): void {
        this.issueEmitter.fire(issueId);
    }

    dispose(): void {
        vscode.Disposable.from(this.scopeEmitter, this.currentIssueEmitter, this.issueEmitter).dispose();
    }

    private select(issueId: string | undefined): void {
        this.currentIssueId = issueId;
        void vscode.commands.executeCommand("setContext", "gropius.issueShown", issueId !== undefined);
        this.currentIssueEmitter.fire(issueId);
    }
}
