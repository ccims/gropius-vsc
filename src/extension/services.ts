import type * as vscode from "vscode";
import type { TypedDocumentString } from "../gql/graphql";

/** What the parts of the extension offer to each other. They only know these interfaces, extension.ts connects them. */
export interface Services {
    context: vscode.ExtensionContext;
    log: vscode.LogOutputChannel;
    session: Session;
    api: GropiusApi;
    mapping: ComponentMapping;
    issues: IssueNavigation;
}

export interface GropiusUserInfo {
    id: string;
    username: string;
    displayName: string;
}

export interface Session {
    /** Address of the Gropius server without a slash at the end, undefined if it is not configured */
    readonly url: string | undefined;
    readonly user: GropiusUserInfo | undefined;
    /** Signed in or out, or the server was changed */
    readonly onDidChange: vscode.Event<void>;
    /** @returns a valid access token; undefined if nobody is signed in (only asks the user to sign in if `interactive`) */
    accessToken(interactive: boolean): Promise<string | undefined>;
    /** The rejected token is not used again, `accessToken` gets another one */
    invalidate(token: string): void;
}

/** The server answered, but with errors */
export class GropiusApiError extends Error {}
/** Nobody is signed in */
export class NotSignedInError extends Error {}

export interface GropiusApi {
    /** @throws {GropiusApiError} {@link NotSignedInError} */
    query<TResult, TVariables>(
        document: TypedDocumentString<TResult, TVariables>,
        ...[variables]: TVariables extends Record<string, never> ? [] : [TVariables]
    ): Promise<TResult>;
    /** Loads something else than GraphQL of the server, for example the content of an attachment */
    fetch(path: string, init?: RequestInit): Promise<Response>;
}

export interface MappedVersion {
    id: string;
    version: string;
}

/** One entry of a `.gropius.yaml`, with what the server knows about it */
export interface MappedComponent {
    /** The folder (or file) in the workspace that contains the component */
    uri: vscode.Uri;
    workspaceFolder: vscode.WorkspaceFolder | undefined;
    componentId: string;
    name: string;
    description: string;
    /** Only set if the component is mapped as part of a project */
    projectId: string | undefined;
    /** The mapped version, or all versions of the project (without a project: of the component) */
    versions: MappedVersion[];
}

export interface ComponentMapping {
    /** Sorted by workspace folder and path. Empty if nobody is signed in or nothing is mapped. */
    readonly components: readonly MappedComponent[];
    readonly onDidChange: vscode.Event<void>;
    /** The most specific mapping wins */
    forUri(uri: vscode.Uri): MappedComponent | undefined;
    refresh(): Promise<void>;
}

/** Which issues are listed: those of a component, or only those that affect one of its versions */
export interface IssueScope {
    componentId: string;
    componentName: string;
    version?: MappedVersion;
}

/** Selects issues in the views and tells the others about changes */
export interface IssueNavigation {
    /** What the issue list shows, undefined before the user selected a component */
    readonly scope: IssueScope | undefined;
    readonly onDidChangeScope: vscode.Event<IssueScope | undefined>;
    /** The issue shown in the details view */
    readonly currentIssueId: string | undefined;
    showIssues(scope: IssueScope): Promise<void>;
    showIssue(issueId: string): Promise<void>;
    readonly onDidChangeCurrentIssue: vscode.Event<string | undefined>;
    /** Nothing is shown any more, for example because the user signed out */
    clear(): void;
    /** To call after every change of an issue, with undefined if any issue may have changed */
    issueChanged(issueId: string | undefined): void;
    readonly onDidChangeIssue: vscode.Event<string | undefined>;
}
