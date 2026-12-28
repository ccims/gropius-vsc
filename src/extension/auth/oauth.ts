import { createHash, randomBytes } from "node:crypto";
import { isObject, readJson, request } from "../api/http";
import type { Server } from "./server";

/** The login service compares the whole address with the registered one, so the port cannot be chosen freely */
export const CALLBACK_PORT = 47811;
export const REDIRECT_URI = `http://127.0.0.1:${CALLBACK_PORT}/callback`;

/** The login service refused the request; trying the same again does not help */
export class OAuthError extends Error {}

export interface Tokens {
    accessToken: string;
    refreshToken: string;
    /** In milliseconds since 1970 */
    expiresAt: number;
}

/** One attempt to sign in */
export interface AuthorizationRequest {
    state: string;
    codeVerifier: string;
    url: string;
}

export function createAuthorizationRequest(server: Server): AuthorizationRequest {
    const state = randomBytes(24).toString("base64url");
    const codeVerifier = randomBytes(48).toString("base64url");
    const parameters = new URLSearchParams({
        client_id: server.clientId,
        response_type: "code",
        scope: "backend",
        redirect_uri: REDIRECT_URI,
        state,
        code_challenge_method: "S256",
        code_challenge: createHash("sha256").update(codeVerifier).digest("base64url")
    });
    return { state, codeVerifier, url: `${server.url}/auth/oauth/authorize?${parameters}` };
}

/**
 * Checks if the login service accepts the client. Otherwise the user would only see its answer as JSON in the browser.
 *
 * @throws {OAuthError} if it does not
 */
export async function checkClient(server: Server): Promise<void> {
    const response = await request(createAuthorizationRequest(server).url, { redirect: "manual" });
    if (response.status >= 400) {
        throw await refusal(response);
    }
}

/** @returns the address the server really has, for example with https after a redirect */
export async function checkServer(url: string): Promise<string> {
    const path = "/auth/api/login/strategy";
    const response = await request(url + path);
    const strategies = await readJson(response);
    if (!response.ok || !Array.isArray(strategies) || !response.url.endsWith(path)) {
        throw new Error(`There is no Gropius server at ${url}`);
    }
    return response.url.slice(0, -path.length);
}

export function exchangeCode(server: Server, code: string, codeVerifier: string): Promise<Tokens> {
    return requestTokens(server, {
        grant_type: "authorization_code",
        code,
        code_verifier: codeVerifier,
        redirect_uri: REDIRECT_URI
    });
}

/** The refresh token is used up by this, even if the answer gets lost. A second use ends the session. */
export function refreshTokens(server: Server, refreshToken: string): Promise<Tokens> {
    return requestTokens(server, { grant_type: "refresh_token", refresh_token: refreshToken });
}

async function requestTokens(server: Server, parameters: Record<string, string>): Promise<Tokens> {
    const response = await request(`${server.url}/auth/oauth/token`, {
        method: "POST",
        body: new URLSearchParams({ client_id: server.clientId, ...parameters }),
        redirect: "error"
    });
    if (!response.ok) {
        throw await refusal(response);
    }
    const answer = await readJson(response);
    if (
        !isObject(answer) ||
        typeof answer.access_token !== "string" ||
        typeof answer.refresh_token !== "string" ||
        typeof answer.expires_in !== "number"
    ) {
        throw new Error("The login service did not answer properly");
    }
    return {
        accessToken: answer.access_token,
        refreshToken: answer.refresh_token,
        expiresAt: Date.now() + answer.expires_in * 1000
    };
}

async function refusal(response: Response): Promise<Error> {
    const answer = await readJson(response);
    if ((response.status === 400 || response.status === 401) && isObject(answer) && typeof answer.error === "string") {
        return new OAuthError(String(answer.error_description ?? answer.error));
    }
    if (response.status === 429) {
        return new Error("The login service got too many requests. Try again in a minute");
    }
    return new Error(`The login service did not answer properly (status code ${response.status})`);
}
