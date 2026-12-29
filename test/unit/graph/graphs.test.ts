import { afterEach, expect, test, vi } from "vitest";
import * as vscode from "vscode";
import { registerGraphs } from "../../../src/extension/graph/graphs";
import { issueGraph } from "../../../src/extension/graph/issueGraph";
import type { Services } from "../../../src/extension/services";
import { fakeWebviewHost } from "../webview";

vi.mock("../../../src/extension/graph/issueGraph");

const viewType = "gropius.issueGraph";
const disposables: vscode.Disposable[] = [];

afterEach(() => {
    vscode.Disposable.from(...disposables.splice(0)).dispose();
    vi.clearAllMocks();
});

/** VS Code after a start, with what is stored for the workspace */
function start(stored: Map<string, unknown>) {
    const serializers = new Map<string, vscode.WebviewPanelSerializer>();
    Object.assign(vscode, { ViewColumn: { Active: -1 } });
    Object.assign(vscode.window, {
        createWebviewPanel: () => fakeWebviewHost().host,
        registerWebviewPanelSerializer(type: string, serializer: vscode.WebviewPanelSerializer) {
            serializers.set(type, serializer);
            return new vscode.Disposable(() => serializers.delete(type));
        }
    });
    const onDidChange = new vscode.EventEmitter<never>().event;
    registerGraphs({
        context: {
            extensionUri: vscode.Uri.file("/"),
            subscriptions: disposables,
            workspaceState: {
                get: (key: string) => stored.get(key),
                update: async (key: string, value: unknown) => void stored.set(key, value)
            }
        },
        session: { onDidChange },
        mapping: { onDidChange },
        issues: { onDidChangeIssue: onDidChange }
    } as unknown as Services);
    return {
        async restore(state: unknown) {
            const panel = Object.assign(fakeWebviewHost().host, { dispose: vi.fn() });
            await serializers.get(viewType)!.deserializeWebviewPanel(panel, state);
            return { closed: panel.dispose.mock.calls.length > 0, issueId: vi.mocked(issueGraph).mock.lastCall?.[1] };
        }
    };
}

test("restores the panel of the last issue, even if its graph was not shown yet", async () => {
    const stored = new Map<string, unknown>();
    start(stored);
    await vscode.commands.executeCommand("gropius.showIssueGraph", "first");
    await vscode.commands.executeCommand("gropius.showIssueGraph", "second");
    vi.clearAllMocks();

    expect(await start(stored).restore(undefined)).toEqual({ closed: false, issueId: "second" });
    expect(await start(stored).restore({ key: "first" })).toEqual({ closed: false, issueId: "second" });
});

test("restores a panel of an older version, and closes one of an unknown issue", async () => {
    expect(await start(new Map()).restore(undefined)).toEqual({ closed: true, issueId: undefined });
    expect(await start(new Map()).restore({ key: "first" })).toEqual({ closed: false, issueId: "first" });
});
