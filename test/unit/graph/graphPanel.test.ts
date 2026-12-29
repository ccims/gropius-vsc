import { afterEach, expect, test, vi } from "vitest";
import * as vscode from "vscode";
import { GraphPanel } from "../../../src/extension/graph/graphPanel";
import { NotSignedInError } from "../../../src/extension/services";
import type { IssueChange, Services } from "../../../src/extension/services";
import type { GraphView } from "../../../src/shared/graphApi";
import { fakeWebviewHost } from "../webview";

afterEach(() => void vi.useRealTimers());

const component = { id: "v1" } as GraphView["graph"]["components"][number];

function open() {
    const [sessionChanged, mappingChanged] = [new vscode.EventEmitter<void>(), new vscode.EventEmitter<void>()];
    const issueChanged = new vscode.EventEmitter<IssueChange>();
    const session = { url: "https://g", user: { id: "alice" } as { id: string } | undefined };
    const services = {
        context: { extensionUri: vscode.Uri.file("/") },
        session: Object.assign(session, { onDidChange: sessionChanged.event }),
        mapping: { onDidChange: mappingChanged.event },
        issues: { onDidChangeIssue: issueChanged.event }
    } as unknown as Services;
    const view = { key: "issue", graph: { components: [component], relations: [], issueRelations: [] } };
    const source = vi.fn(async () => ({
        title: "Checkout fails",
        view: { ...view, versions: [], emptyMessage: "" },
        issuesOf: async () => []
    }));
    const webview = fakeWebviewHost();
    new GraphPanel(services, webview.host, "Issue Graph", { key: "issue", source });
    webview.ready();
    const load = () => webview.call("load") as Promise<GraphView>;
    return { ...webview, load, session, sessionChanged, mappingChanged, issueChanged, source };
}

test("shows no old data after the sign-out, and the graph again after the sign-in", async () => {
    const { host, load, session, source } = open();
    expect((await load()).graph.components).toEqual([component]);
    expect(host.title).toBe("Checkout fails");

    session.user = undefined;
    source.mockRejectedValueOnce(new NotSignedInError("Not signed in"));
    const nothing = await load();
    expect(nothing).toMatchObject({ key: "issue", versions: [], emptyMessage: "Sign in to see the graph." });
    expect(nothing.graph.components).toEqual([]);
    expect(host.title).toBe("Issue Graph");

    source.mockReset();
    session.user = { id: "alice" };
    source.mockResolvedValue({
        title: "Checkout fails",
        view: { key: "issue", graph: { components: [component], relations: [], issueRelations: [] } } as never,
        issuesOf: async () => []
    });
    expect((await load()).graph.components).toEqual([component]);
    expect(host.title).toBe("Checkout fails");
});

test("keeps the graph if loading it again fails, but not that of another account", async () => {
    const { host, load, session, source } = open();
    await load();
    source.mockRejectedValue(new Error("offline"));
    await expect(load()).rejects.toThrow("offline");
    expect(host.title).toBe("Checkout fails");

    session.url = "https://other";
    const nothing = await load();
    expect([nothing.graph.components, nothing.emptyMessage]).toEqual([[], "offline"]);
    expect(host.title).toBe("Issue Graph");
});

test("loads once for changes at the same time, and not for comments", async () => {
    const { events, sessionChanged, mappingChanged, issueChanged } = open();
    vi.useFakeTimers();
    issueChanged.fire({ issueId: "a", part: "comments" });
    await vi.advanceTimersByTimeAsync(1000);
    expect(events()).toEqual([]);
    issueChanged.fire({ issueId: "a" });
    issueChanged.fire({ issueId: "b" });
    mappingChanged.fire();
    sessionChanged.fire();
    await vi.advanceTimersByTimeAsync(1000);
    expect(events()).toEqual([["graphChanged", null]]);
});
