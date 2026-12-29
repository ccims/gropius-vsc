import { afterEach, beforeEach, expect, test, vi } from "vitest";
import * as vscode from "vscode";
import { registerIssueDetails } from "../../../src/extension/issues/issueDetails";
import { IssueListView } from "../../../src/extension/issues/list/issueListView";
import type { ListedScope } from "../../../src/extension/issues/list/listedScope";
import type { IssueChange, Services } from "../../../src/extension/services";
import { fakeWebviewHost } from "../webview";

const mappingChanged = new vscode.EventEmitter<void>();
const issueChanged = new vscode.EventEmitter<IssueChange>();
const scopeChanged = new vscode.EventEmitter<unknown>();
const services = {
    context: { extensionUri: vscode.Uri.file("/"), subscriptions: [] },
    log: { error: vi.fn() },
    session: { url: "https://g", user: { id: "alice" } },
    mapping: { components: [], onDidChange: mappingChanged.event },
    issues: {
        onDidChangeScope: scopeChanged.event,
        onDidChangeCurrentIssue: new vscode.EventEmitter().event,
        onDidChangeIssue: issueChanged.event
    }
} as unknown as Services;

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

const resolve = (provider: vscode.WebviewViewProvider) => {
    const webview = fakeWebviewHost();
    void provider.resolveWebviewView(webview.host, {} as never, {} as never);
    webview.ready();
    return webview;
};

test("the list loads once for changes at the same time", async () => {
    const list = new IssueListView(services, { onDidChange: new vscode.EventEmitter().event } as ListedScope);
    const { events, call } = resolve(list);
    issueChanged.fire({ issueId: "a" });
    issueChanged.fire({ issueId: "b" });
    mappingChanged.fire();
    await vi.advanceTimersByTimeAsync(1000);
    expect(events()).toEqual([["issueChanged", { issueId: undefined }]]);

    const openExternal = vi.spyOn(vscode.env, "openExternal").mockClear();
    vi.useRealTimers();
    await call("openUrl", "command:gropius.signOut");
    await call("openUrl", "gropius-attachment:0f8f");
    expect(openExternal.mock.calls).toEqual([["https://g/attachments/0f8f"]]);
    list.dispose();
});

test("the list is only asked for by selecting a component, not by leaving one", () => {
    const list = new IssueListView(services, { onDidChange: new vscode.EventEmitter().event } as ListedScope);
    const { events } = resolve(list);
    scopeChanged.fire(undefined);
    scopeChanged.fire({ componentId: "shop", componentName: "Shop" });
    expect(events()).toEqual([["showList", null]]);
    list.dispose();
});

test("the details load again at once for a change, and when the user refreshes", () => {
    let details: vscode.WebviewViewProvider;
    Object.assign(vscode.window, {
        registerWebviewViewProvider: (_id: string, provider: vscode.WebviewViewProvider) => (details = provider)
    });
    registerIssueDetails(services);
    const { events } = resolve(details!);
    issueChanged.fire({ issueId: "a", part: "comments" });
    mappingChanged.fire();
    expect(events()).toEqual([
        ["issueChanged", { issueId: "a" }],
        ["issueChanged", { issueId: undefined }]
    ]);
});
