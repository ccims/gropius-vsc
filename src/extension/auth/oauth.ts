import { createHash, randomBytes } from "node:crypto";
import { isObject, readJson, request } from "../api/http";

/** Built into the login service, see its `auth-client.service.ts` */
const CLIENT_ID = "gropius-vscode";
const SCOPE = "backend";

/** The login service refused the request; trying the same again does not help */
export class OAuthError extends Error {
    constructor(
        /** One of the codes of the OAuth specifications */
        readonly code: string,
        message = code
    ) {
        super(message);
    }
}

export interface Tokens {
    accessToken: string;
    refreshToken: string;
    /** In milliseconds since 1970 */
    expiresAt: number;
}

/** One attempt to sign in with the browser */
export interface AuthorizationRequest {
    state: string;
    codeVerifier: string;
    url: string;
}

/** A sign-in with a code the user enters in the browser */
export interface DeviceRequest {
    deviceCode: string;
    userCode: string;
    /** In milliseconds since 1970 */
    expiresAt: number;
    intervalMs: number;
}

/** @param returnAddress where the page of the login service sends the browser, it reads it from the state */
export function createAuthorizationRequest(url: string, returnAddress: string): AuthorizationRequest {
    const content = { nonce: randomBytes(24).toString("base64url"), target: returnAddress };
    const state = Buffer.from(JSON.stringify(content)).toString("base64url");
    const codeVerifier = randomBytes(48).toString("base64url");
    const parameters = new URLSearchParams({
        client_id: CLIENT_ID,
        response_type: "code",
        scope: SCOPE,
        redirect_uri: redirectUri(url),
        state,
        code_challenge_method: "S256",
        code_challenge: createHash("sha256").update(codeVerifier).digest("base64url")
    });
    return { state, codeVerifier, url: `${url}/auth/oauth/authorize?${parameters}` };
}

/** @returns the address the server really has, for example with https after a redirect */
export async function checkServer(url: string): Promise<string> {
    const path = "/auth/api/login/strategy";
    const response = await request(url + path);
    const strategies = await readJson(response);
    if (!response.ok || !Array.isArray(strategies) || !response.url.endsWith(path)) {
        throw new Error(`There is no Gropius server at ${url}`);
    }
    const address = response.url.slice(0, -path.length);
    await checkClient(address);
    return address;
}

/** Checks if the login service accepts this extension. Otherwise the user would only see its answer as JSON in the browser. */
export async function checkClient(url: string): Promise<void> {
    const response = await request(createAuthorizationRequest(url, "").url, { redirect: "manual" });
    if (response.status < 400) {
        return;
    }
    const error = await refusal(response);
    if (!(error instanceof OAuthError)) {
        throw error;
    }
    if (error.code === "invalid_client") {
        throw new Error(
            `The Gropius server at ${url} is too old for this extension. An administrator has to update it`
        );
    }
    // the only other thing that depends on the server is the address in the request
    throw new Error(
        `The Gropius server does not know ${url} as its address (${error.message}). Use the one its pages have in the browser`
    );
}

export function exchangeCode(url: string, code: string, codeVerifier: string): Promise<Tokens> {
    return requestTokens(url, {
        grant_type: "authorization_code",
        code,
        code_verifier: codeVerifier,
        redirect_uri: redirectUri(url)
    });
}

/** The refresh token is used up by this, even if the answer gets lost. A second use ends the session. */
export function refreshTokens(url: string, refreshToken: string): Promise<Tokens> {
    return requestTokens(url, { grant_type: "refresh_token", refresh_token: refreshToken });
}

export async function requestDeviceCode(url: string): Promise<DeviceRequest> {
    const answer = await post(url, "device_authorization", { scope: SCOPE });
    const { device_code, user_code, expires_in, interval = 5 } = answer;
    if (
        typeof device_code !== "string" ||
        typeof user_code !== "string" ||
        typeof expires_in !== "number" ||
        typeof interval !== "number"
    ) {
        throw improperAnswer();
    }
    return {
        deviceCode: device_code,
        userCode: user_code,
        expiresAt: Date.now() + expires_in * 1000,
        intervalMs: interval * 1000
    };
}

/** @throws {OAuthError} with the code `authorization_pending` until the user decided */
export function exchangeDeviceCode(url: string, deviceCode: string): Promise<Tokens> {
    return requestTokens(url, { grant_type: "urn:ietf:params:oauth:grant-type:device_code", device_code: deviceCode });
}

function redirectUri(url: string): string {
    return `${url}/auth/flow/vscode`;
}

async function requestTokens(url: string, parameters: Record<string, string>): Promise<Tokens> {
    const { access_token, refresh_token, expires_in } = await post(url, "token", parameters);
    if (typeof access_token !== "string" || typeof refresh_token !== "string" || typeof expires_in !== "number") {
        throw improperAnswer();
    }
    return { accessToken: access_token, refreshToken: refresh_token, expiresAt: Date.now() + expires_in * 1000 };
}

async function post(
    url: string,
    endpoint: string,
    parameters: Record<string, string>
): Promise<Record<string, unknown>> {
    const response = await request(`${url}/auth/oauth/${endpoint}`, {
        method: "POST",
        body: new URLSearchParams({ client_id: CLIENT_ID, ...parameters }),
        redirect: "error"
    });
    if (!response.ok) {
        throw await refusal(response);
    }
    const answer = await readJson(response);
    if (!isObject(answer)) {
        throw improperAnswer();
    }
    return answer;
}

function improperAnswer(): Error {
    return new Error("The login service did not answer properly");
}

async function refusal(response: Response): Promise<Error> {
    const answer = await readJson(response);
    if ((response.status === 400 || response.status === 401) && isObject(answer) && typeof answer.error === "string") {
        return new OAuthError(answer.error, String(answer.error_description ?? answer.error));
    }
    if (response.status === 429) {
        return new Error("The login service got too many requests. Try again in a minute");
    }
    return new Error(`The login service did not answer properly (status code ${response.status})`);
}
