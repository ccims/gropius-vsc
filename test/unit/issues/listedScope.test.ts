import { afterEach, expect, test, vi } from "vitest";
import * as vscode from "vscode";
import type { GropiusUserInfo, IssueScope, MappedComponent, Services } from "../../../src/extension/services";
import { scopeOf } from "../../../src/extension/issues/issueList";
import { ListedScope } from "../../../src/extension/issues/list/listedScope";
import { IssueNavigator } from "../../../src/extension/issues/navigation";

const component = (componentId: string) => ({ componentId, name: componentId.toUpperCase() }) as MappedComponent;

function setUp(components: MappedComponent[]) {
    const editorChanged = new vscode.EventEmitter<void>();
    const mappingChanged = new vscode.EventEmitter<void>();
    const mapping = {
        components,
        onDidChange: mappingChanged.event,
        forUri: (uri: unknown) => mapping.components.find(({ componentId }) => componentId === uri)
    };
    Object.assign(vscode.window, { activeTextEditor: undefined, onDidChangeActiveTextEditor: editorChanged.event });
    Object.assign(vscode.commands, { executeCommand: async () => undefined });
    const sessionChanged = new vscode.EventEmitter<void>();
    const session = { url: "https://g", user: { id: "alice" } as GropiusUserInfo | undefined };
    const issues = new IssueNavigator(Object.assign(session, { onDidChange: sessionChanged.event }));
    const listed = new ListedScope({ issues, mapping } as unknown as Pick<Services, "issues" | "mapping">);
    const changed = vi.fn();
    listed.onDidChange(changed);
    return {
        issues,
        listed,
        changed,
        /** @param user undefined to sign out */
        signIn(user: string | undefined, url = session.url) {
            Object.assign(session, { url, user: user && { id: user } });
            sessionChanged.fire();
        },
        edit(uri: string) {
            Object.assign(vscode.window, { activeTextEditor: { document: { uri } } });
            editorChanged.fire();
        },
        map(mapped: MappedComponent[]) {
            mapping.components = mapped;
            mappingChanged.fire();
        }
    };
}

afterEach(() => void Object.assign(vscode.window, { activeTextEditor: undefined }));

test("follows the editor until the user selects a component", async () => {
    const { issues, listed, changed, edit, signIn } = setUp([component("a"), component("b")]);
    expect(listed.current).toBeUndefined();
    edit("a");
    edit("unmapped");
    expect(listed.current).toEqual({ componentId: "a", componentName: "A" });
    expect(changed).toHaveBeenCalledTimes(1);

    await issues.showIssues({ componentId: "b", componentName: "B" });
    edit("a");
    expect(listed.current?.componentId).toBe("b");
    signIn("bob");
    expect(listed.current?.componentId).toBe("a");
});

test("what is shown stays for the same user, but not for another one or on another server", async () => {
    const { issues, signIn } = setUp([]);
    const scope = { componentId: "b", componentName: "B" };
    const context = vi.spyOn(vscode.commands, "executeCommand");
    const show = async () => {
        await issues.showIssues(scope);
        await issues.showIssue("issue");
    };
    await show();
    signIn(undefined);
    signIn("alice");
    expect([issues.scope, issues.currentIssueId]).toEqual([scope, "issue"]);

    for (const [user, url] of [["bob"], ["bob", "https://other"]]) {
        await show();
        signIn(undefined);
        signIn(user, url);
        expect([issues.scope, issues.currentIssueId]).toEqual([undefined, undefined]);
        expect(context).toHaveBeenLastCalledWith("setContext", "gropius.issueShown", false);
    }
});

test("shows the only component, even if it is mapped twice", () => {
    const { listed, map } = setUp([component("a"), component("a")]);
    expect(listed.current?.componentId).toBe("a");
    map([]);
    expect(listed.current).toBeUndefined();
});

test("scopeOf finds the scope of a tree item", () => {
    const scope: IssueScope = { componentId: "a", componentName: "A" };
    expect(scopeOf(scope)).toBe(scope);
    expect(scopeOf({ scope })).toBe(scope);
    expect(scopeOf(undefined)).toBeUndefined();
    expect(scopeOf({ fsPath: "/a" })).toBeUndefined();
});
