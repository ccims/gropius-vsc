import { createServer } from "node:http";
import type { Server as HttpServer, ServerResponse } from "node:http";
import { OAuthError, REDIRECT_URI } from "./oauth";

/** The address belongs to another attempt to sign in, or to nothing at all */
export class ForeignCallbackError extends Error {}

/**
 * @param address where the login service sent the browser to
 * @returns the authorization code
 * @throws {OAuthError} if the login service reports an error
 * @throws {ForeignCallbackError} if the address does not belong to the attempt with the given state
 */
export function readCallback(address: string, state: string): string {
    if (!URL.canParse(address) || !address.startsWith(`${REDIRECT_URI}?`)) {
        throw new ForeignCallbackError(`The address has to start with ${REDIRECT_URI}?`);
    }
    const parameters = new URL(address).searchParams;
    const error = parameters.get("error");
    // the login service sends no state with an error
    if (error && (parameters.get("state") ?? state) === state) {
        throw new OAuthError(parameters.get("error_description") || error);
    }
    const code = parameters.get("code");
    if (!code || parameters.get("state") !== state) {
        throw new ForeignCallbackError("The address belongs to another attempt to sign in");
    }
    return code;
}

/** Receives the browser at the end of the sign-in */
export class CallbackServer {
    private readonly server: HttpServer;

    private constructor(state: string, onResult: (code: string | OAuthError) => void) {
        const { origin, pathname } = new URL(REDIRECT_URI);
        this.server = createServer((request, response) => {
            if (request.method !== "GET" || !request.url?.startsWith(`${pathname}?`)) {
                response.writeHead(404, { Connection: "close" }).end();
                return;
            }
            try {
                const code = readCallback(origin + request.url, state);
                respond(response, 200, "Back to VS Code", "You can close this tab.");
                onResult(code);
            } catch (error) {
                const message = error instanceof Error ? error.message : String(error);
                respond(response, 400, "The sign-in failed", message);
                if (error instanceof OAuthError) {
                    onResult(error);
                }
            }
        });
    }

    /** @throws if the port is in use */
    static async start(state: string, onResult: (code: string | OAuthError) => void): Promise<CallbackServer> {
        const callback = new CallbackServer(state, onResult);
        const { port, hostname } = new URL(REDIRECT_URI);
        await new Promise<void>((resolve, reject) => {
            callback.server.once("error", reject);
            callback.server.listen(Number(port), hostname, resolve);
        });
        return callback;
    }

    dispose(): void {
        this.server.close();
    }
}

function respond(response: ServerResponse, status: number, title: string, text: string): void {
    response
        .writeHead(status, {
            "Content-Type": "text/html; charset=utf-8",
            "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'",
            "Cache-Control": "no-store",
            "Referrer-Policy": "no-referrer",
            Connection: "close"
        })
        .end(page(title, text));
}

function page(title: string, text: string): string {
    return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Gropius</title>
<style>
:root { color-scheme: light dark; }
body { margin: 0; min-height: 100vh; display: grid; place-items: center; font-family: system-ui, sans-serif; }
main { padding: 2rem; text-align: center; }
h1 { margin: 0 0 0.5rem; font-size: 1.5rem; font-weight: 500; }
p { margin: 0; opacity: 0.75; }
</style>
</head>
<body><main><h1>${escapeHtml(title)}</h1><p>${escapeHtml(text)}</p></main></body>
</html>`;
}

function escapeHtml(text: string): string {
    return text.replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`);
}
