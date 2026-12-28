import { expect, test } from "vitest";
import type * as vscode from "vscode";
import { WebviewConnection } from "../../src/extension/webview";
import { Uri } from "./vscode";

test("the title of an issue cannot add anything to the page", () => {
    const webview = {
        html: "",
        cspSource: "https://webview.test",
        onDidReceiveMessage: () => ({ dispose: () => undefined }),
        asWebviewUri: (uri: Uri) => uri
    };
    const title = `</title><form action="https://example.org">`;
    new WebviewConnection(
        webview as unknown as vscode.Webview,
        Uri.file("/extension") as unknown as vscode.Uri,
        "graph",
        title,
        {}
    );
    expect(webview.html).not.toContain("<form");
    expect(webview.html.match(/<\/title>/g)).toHaveLength(1);
    expect(webview.html).toMatch(/form-action 'none'; base-uri 'none'"/);
});
