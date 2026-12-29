import type * as vscode from "vscode";
import type { TypedDocumentString } from "../../gql/graphql";
import { GropiusApiError, NotSignedInError } from "../services";
import type { GropiusApi, Session } from "../services";
import { postGraphQL, TokenRejectedError } from "./graphql";
import { request } from "./http";

export function registerApi(session: Session, log: vscode.LogOutputChannel): GropiusApi {
    return new GropiusClient(session, log);
}

class GropiusClient implements GropiusApi {
    constructor(
        private readonly session: Session,
        private readonly log: vscode.LogOutputChannel
    ) {}

    async query<TResult, TVariables>(
        document: TypedDocumentString<TResult, TVariables>,
        ...[variables]: TVariables extends Record<string, never> ? [] : [TVariables]
    ): Promise<TResult> {
        const run = async () => {
            const { url, token } = await this.credentials();
            try {
                return await postGraphQL(url, token, document, variables);
            } catch (error) {
                if (error instanceof TokenRejectedError) {
                    this.session.invalidate(token);
                }
                throw error;
            }
        };
        try {
            return await run().catch((error) => {
                if (error instanceof TokenRejectedError) {
                    return run();
                }
                throw error;
            });
        } catch (error) {
            const name = /(query|mutation)\s+\w+/.exec(document.toString())?.[0] ?? "query";
            this.log.error(`${name}: ${error}`);
            throw error;
        }
    }

    async fetch(path: string, init: RequestInit = {}): Promise<Response> {
        const response = await this.fetchOnce(path, init);
        return response.status === 401 ? this.fetchOnce(path, init) : response;
    }

    private async fetchOnce(path: string, init: RequestInit): Promise<Response> {
        const { url, token } = await this.credentials();
        // the token must not get to another server
        const target = path.startsWith("/") ? new URL(url + path) : undefined;
        if (!target?.href.startsWith(`${url}/`)) {
            throw new GropiusApiError(`${path} is not a path of the Gropius server`);
        }
        const headers = new Headers(init.headers);
        headers.set("Authorization", `Bearer ${token}`);
        const response = await request(target.href, { ...init, headers });
        if (response.status === 401) {
            this.session.invalidate(token);
        }
        return response;
    }

    private async credentials(): Promise<{ url: string; token: string }> {
        const { url } = this.session;
        const token = await this.session.accessToken(false);
        if (!url || !token) {
            throw new NotSignedInError("You are not signed in to Gropius");
        }
        if (this.session.url !== url) {
            throw new GropiusApiError("The Gropius server was changed in the meantime");
        }
        return { url, token };
    }
}
