import * as vscode from "vscode";
import { accountOf } from "../account";
import type { IssueChange, IssueNavigation, IssueScope, Session } from "../services";

export class IssueNavigator implements IssueNavigation, vscode.Disposable {
    private readonly scopeEmitter = new vscode.EventEmitter<IssueScope | undefined>();
    private readonly currentIssueEmitter = new vscode.EventEmitter<string | undefined>();
    private readonly issueEmitter = new vscode.EventEmitter<IssueChange>();
    private readonly subscription: vscode.Disposable;
    /** The last one that was signed in */
    private account: string | undefined;
    readonly onDidChangeScope = this.scopeEmitter.event;
    readonly onDidChangeCurrentIssue = this.currentIssueEmitter.event;
    readonly onDidChangeIssue = this.issueEmitter.event;
    scope: IssueScope | undefined;
    currentIssueId: string | undefined;

    constructor(session: Pick<Session, "url" | "user" | "onDidChange">) {
        this.account = accountOf(session);
        this.subscription = session.onDidChange(() => this.follow(accountOf(session)));
    }

    async showIssues(scope: IssueScope): Promise<void> {
        this.scope = scope;
        this.scopeEmitter.fire(scope);
        await vscode.commands.executeCommand("gropius.issues.focus");
    }

    async showIssue(issueId: string): Promise<void> {
        this.select(issueId);
        await vscode.commands.executeCommand("gropius.issue.focus");
    }

    issueChanged(change: IssueChange): void {
        this.issueEmitter.fire(change);
    }

    dispose(): void {
        const { subscription, scopeEmitter, currentIssueEmitter, issueEmitter } = this;
        vscode.Disposable.from(subscription, scopeEmitter, currentIssueEmitter, issueEmitter).dispose();
    }

    /** Whoever signs in again after the session ended goes on where they were, everybody else starts from nothing */
    private follow(account: string | undefined): void {
        if (account === undefined || account === this.account) {
            return;
        }
        this.account = account;
        this.scope = undefined;
        this.scopeEmitter.fire(undefined);
        this.select(undefined);
    }

    private select(issueId: string | undefined): void {
        this.currentIssueId = issueId;
        void vscode.commands.executeCommand("setContext", "gropius.issueShown", issueId !== undefined);
        this.currentIssueEmitter.fire(issueId);
    }
}
