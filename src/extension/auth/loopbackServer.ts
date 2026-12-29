import { randomBytes, timingSafeEqual } from "node:crypto";
import { createServer } from "node:http";
import type { IncomingMessage, ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import * as vscode from "vscode";
import { OAuthError } from "./oauth";

const HOST = "127.0.0.1";
const PATH = "/callback";
/** The addresses the login service allows for native apps */
const REDIRECT_URI = /^http:\/\/(127\.0\.0\.1|localhost|\[::1\]):\d+\/callback$/;

const HEADERS = {
    "Content-Type": "text/plain; charset=utf-8",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
    "Referrer-Policy": "no-referrer",
    "Cache-Control": "no-store",
    Connection: "close"
};

/** Receives the browser at the end of one attempt to sign in (RFC 8252, section 7.3). It closes after the answer. */
export class LoopbackServer implements vscode.Disposable {
    readonly state = randomBytes(32).toString("base64url");
    /** The authorization code or the error of the login service */
    readonly answer: Promise<string | OAuthError>;
    private onAnswer!: (answer: string | OAuthError) => void;
    private readonly server = createServer((request, response) => this.handle(request, response));

    private constructor() {
        this.answer = new Promise((resolve) => (this.onAnswer = resolve));
    }

    static async start(): Promise<LoopbackServer> {
        const loopback = new LoopbackServer();
        await new Promise<void>((resolve, reject) => {
            loopback.server.on("error", reject);
            loopback.server.listen(0, HOST, resolve);
        });
        return loopback;
    }

    /** @returns where the browser reaches this server, undefined if it cannot or the login service would refuse it */
    async redirectUri(): Promise<string | undefined> {
        const { port } = this.server.address() as AddressInfo;
        // in a remote window, VS Code forwards the port, possibly to another one
        const address = await vscode.env.asExternalUri(vscode.Uri.parse(`http://${HOST}:${port}${PATH}`)).then(
            (external) => external.toString(true),
            () => ""
        );
        return REDIRECT_URI.test(address) ? address : undefined;
    }

    dispose(): void {
        this.server.close();
        // otherwise, connections the browser keeps open would keep the server running
        this.server.closeAllConnections();
    }

    private handle({ method, url = "" }: IncomingMessage, response: ServerResponse): void {
        const [path, query] = url.split("?", 2);
        const parameters = new URLSearchParams(query);
        const code = parameters.get("code");
        const error = parameters.get("error");
        if (path !== PATH) {
            respond(response, 404, "Not found");
        } else if (method !== "GET") {
            respond(response, 405, "Method not allowed", { Allow: "GET" });
        } else if (!this.isState(parameters.get("state") ?? "") || !(code || error)) {
            respond(response, 400, "This does not belong to the running sign-in. Start it again in VS Code.");
        } else {
            // closing the server before would cut off the page
            response.once("close", () => {
                this.dispose();
                this.onAnswer(error ? new OAuthError(error, parameters.get("error_description") ?? undefined) : code!);
            });
            respond(
                response,
                200,
                error
                    ? "Gropius did not sign you in. Go back to VS Code. You can close this page."
                    : "You can go back to VS Code now and close this page."
            );
        }
    }

    private isState(value: string): boolean {
        const [actual, expected] = [Buffer.from(value), Buffer.from(this.state)];
        return actual.length === expected.length && timingSafeEqual(actual, expected);
    }
}

function respond(response: ServerResponse, status: number, text: string, headers?: Record<string, string>): void {
    response.writeHead(status, { ...HEADERS, ...headers }).end(text);
}
