import { randomBytes } from "node:crypto";
import * as vscode from "vscode";
import { errorMessage } from "../shared/rpc";
import type { Api, ExtensionMessage, WebviewMessage } from "../shared/rpc";

export type WebviewBundle = "issues" | "issue" | "graph";

/** A webview running one of the bundles of `src/webview`, with the api it can call */
export class WebviewConnection<Events extends object> implements vscode.Disposable {
    private readonly disposables: vscode.Disposable[] = [];
    private ready = false;
    /** Only the last value of each event matters for a webview that is not loaded yet */
    private readonly pending = new Map<string, unknown>();

    constructor(
        private readonly webview: vscode.Webview,
        extensionUri: vscode.Uri,
        bundle: WebviewBundle,
        title: string,
        api: Api<object>,
        /** hosts images are loaded from, for example the Gropius server */
        imageSources: string[] = []
    ) {
        const out = vscode.Uri.joinPath(extensionUri, "out", "webview");
        webview.options = { enableScripts: true, localResourceRoots: [out] };
        this.disposables.push(
            webview.onDidReceiveMessage((message: WebviewMessage) => this.receive(message, api as Api<object>))
        );
        webview.html = html(webview, vscode.Uri.joinPath(out, `${bundle}.js`), title, imageSources);
    }

    send<K extends keyof Events & string>(name: K, value: Events[K]): void {
        if (this.ready) {
            this.post({ kind: "event", name, value });
        } else {
            this.pending.set(name, value);
        }
    }

    dispose(): void {
        vscode.Disposable.from(...this.disposables).dispose();
    }

    private async receive(message: WebviewMessage, api: Api<object>): Promise<void> {
        if (message.kind === "ready") {
            this.ready = true;
            for (const [name, value] of this.pending) {
                this.post({ kind: "event", name, value });
            }
            this.pending.clear();
            return;
        }
        const { id, method, args } = message;
        try {
            const implementation = (api as Record<string, unknown>)[method];
            if (typeof implementation !== "function") {
                throw new Error(`Unknown method ${method}`);
            }
            this.post({ kind: "result", id, value: await implementation.apply(api, args) });
        } catch (error) {
            this.post({ kind: "error", id, message: errorMessage(error) });
        }
    }

    private post(message: ExtensionMessage): void {
        void this.webview.postMessage(message);
    }
}

function html(webview: vscode.Webview, script: vscode.Uri, title: string, imageSources: string[]): string {
    const nonce = randomBytes(16).toString("base64");
    const policy = [
        "default-src 'none'",
        `script-src 'nonce-${nonce}'`,
        `style-src ${webview.cspSource} 'unsafe-inline'`,
        `font-src ${webview.cspSource} data:`,
        `img-src ${[webview.cspSource, "data:", "blob:", "https:", ...imageSources].join(" ")}`,
        "form-action 'none'",
        "base-uri 'none'"
    ].join("; ");
    return `<!DOCTYPE html>
<html lang="en">
    <head>
        <meta charset="UTF-8" />
        <meta http-equiv="Content-Security-Policy" content="${policy}" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <title>${escapeHtml(title)}</title>
    </head>
    <body>
        <div id="app"></div>
        <script nonce="${nonce}" src="${webview.asWebviewUri(script)}"></script>
    </body>
</html>`;
}

/** A title can be the one of an issue, which anybody may have written */
function escapeHtml(text: string): string {
    return text.replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`);
}
