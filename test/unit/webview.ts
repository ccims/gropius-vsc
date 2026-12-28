import { vi } from "vitest";
import type * as vscode from "vscode";
import type { ExtensionMessage, WebviewMessage } from "../../src/shared/rpc";
import { EventEmitter } from "./vscode";

/** A view or panel whose webview is loaded once `ready` was called */
export function fakeWebviewHost() {
    const received = new EventEmitter<WebviewMessage>();
    const disposed = new EventEmitter<void>();
    const sent: ExtensionMessage[] = [];
    const host = {
        title: "",
        visible: true,
        webview: {
            cspSource: "",
            asWebviewUri: (uri: unknown) => uri,
            onDidReceiveMessage: received.event,
            postMessage: async (message: ExtensionMessage) => sent.push(message)
        },
        reveal: vi.fn(),
        onDidChangeVisibility: new EventEmitter<void>().event,
        onDidDispose: disposed.event
    };
    let calls = 0;
    return {
        host: host as unknown as vscode.WebviewView & vscode.WebviewPanel,
        ready: () => received.fire({ kind: "ready" }),
        /** The names and values of all events so far */
        events: () => sent.flatMap((message) => (message.kind === "event" ? [[message.name, message.value]] : [])),
        /** Calls the api like the webview does it */
        async call(method: string, ...args: unknown[]): Promise<unknown> {
            const id = ++calls;
            received.fire({ kind: "call", id, method, args });
            const answer = await vi.waitFor(() => {
                const found = sent.find((message) => message.kind !== "event" && message.id === id);
                if (!found) throw new Error(`No answer to ${method}`);
                return found;
            });
            if (answer.kind === "error") throw new Error(answer.message);
            return answer.kind === "result" ? answer.value : undefined;
        }
    };
}
