import { createHash, randomUUID } from "node:crypto";
import { createServer } from "node:http";
import type { IncomingMessage } from "node:http";
import type { AddressInfo } from "node:net";
import { text } from "node:stream/consumers";
import { REDIRECT_URI } from "../../../src/extension/auth/oauth";

export const CLIENT_ID = "client";

/** The parts of the login service and the backend the sign-in needs, with their rules for refresh tokens */
export class FakeGropius {
    private readonly server = createServer(async (request, response) => {
        this.requests.push(`${request.method} ${request.url?.split("?")[0]}`);
        const { status, body, location } = await this.answer(request);
        response.writeHead(status, location ? { Location: location } : { "Content-Type": "application/json" });
        response.end(JSON.stringify(body));
    });
    readonly requests: string[] = [];
    readonly codes = new Map<string, string>();
    /** The only valid refresh token of each session; undefined after a token was used twice */
    private readonly sessions = new Map<string, string | undefined>();
    readonly accessTokens = new Set<string>();
    expiresIn = 600;
    unavailable = false;
    graphql: () => unknown = () => ({ data: { currentUser: { id: "1", username: "alice", displayName: "Alice" } } });

    async start(): Promise<this> {
        await new Promise<void>((resolve) => this.server.listen(0, "127.0.0.1", resolve));
        return this;
    }

    async stop(): Promise<void> {
        this.server.closeAllConnections();
        await new Promise((resolve) => this.server.close(resolve));
    }

    get url(): string {
        return `http://127.0.0.1:${(this.server.address() as AddressInfo).port}`;
    }

    count(request: string): number {
        return this.requests.filter((entry) => entry === request).length;
    }

    endSessions(): void {
        [...this.sessions.keys()].forEach((id) => this.sessions.set(id, undefined));
    }

    /** What the browser does: @returns the address it is sent to */
    async browse(url: string): Promise<string> {
        const response = await fetch(url, { redirect: "manual" });
        return response.headers.get("location") ?? "";
    }

    private async answer(request: IncomingMessage): Promise<{ status: number; body?: unknown; location?: string }> {
        const url = new URL(request.url ?? "/", this.url);
        const body = await text(request);
        if (this.unavailable) {
            return { status: 502 };
        }
        const authorized = this.accessTokens.has(request.headers.authorization?.replace("Bearer ", "") ?? "");
        switch (url.pathname) {
            case "/auth/api/login/strategy":
                return { status: 200, body: [{ typeName: "userpass" }] };
            case "/auth/oauth/authorize":
                return this.authorize(url.searchParams);
            case "/auth/oauth/token":
                return this.token(new URLSearchParams(body));
            case "/api/graphql":
                return {
                    status: 200,
                    body: authorized
                        ? this.graphql()
                        : { errors: [{ message: "Invalid jwt", extensions: { status: 403 } }] }
                };
            default:
                return authorized ? { status: 200, body: "content" } : { status: 401, body: {} };
        }
    }

    private authorize(parameters: URLSearchParams) {
        if (parameters.get("client_id") !== CLIENT_ID || parameters.get("redirect_uri") !== REDIRECT_URI) {
            return refuse("invalid_client", "Client unknown or unauthorized");
        }
        const code = randomUUID();
        this.codes.set(code, parameters.get("code_challenge") ?? "");
        const result = new URLSearchParams({ code, state: parameters.get("state") ?? "" });
        return { status: 302, location: `${REDIRECT_URI}?${result}` };
    }

    private token(parameters: URLSearchParams) {
        if (parameters.get("grant_type") === "authorization_code") {
            const challenge = createHash("sha256").update(parameters.get("code_verifier") ?? "");
            const code = parameters.get("code") ?? "";
            if (this.codes.get(code) !== challenge.digest("base64url")) {
                return refuse("invalid_grant", "Given code was invalid or expired");
            }
            this.codes.delete(code);
            return this.issue(randomUUID());
        }
        const token = parameters.get("refresh_token") ?? "";
        const id = token.split("/")[0]!;
        if (this.sessions.get(id) !== token) {
            this.sessions.set(id, undefined);
            return refuse("invalid_grant", "Refresh token has been used already");
        }
        return this.issue(id);
    }

    private issue(id: string) {
        const accessToken = randomUUID();
        const refreshToken = `${id}/${randomUUID()}`;
        this.accessTokens.add(accessToken);
        this.sessions.set(id, refreshToken);
        const body = { access_token: accessToken, refresh_token: refreshToken, expires_in: this.expiresIn };
        return { status: 201, body };
    }
}

function refuse(error: string, description: string) {
    return { status: 400, body: { error, error_description: description } };
}
