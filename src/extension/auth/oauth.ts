import { createHash, randomBytes } from "node:crypto";
import { isObject, readJson, request } from "../api/http";

/** Built into the login service for all programs on the computer of the user, see its `auth-client.service.ts` */
const CLIENT_ID = "gropius-native-client";
const SCOPE = "backend";
/** Only to ask the login service whether it accepts the client; no browser ever gets there */
const UNUSED_REDIRECT_URI = "http://127.0.0.1:1/callback";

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
    redirectUri: string;
    codeVerifier: string;
    /** The page to open in the browser */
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

/** @param redirectUri where the login service sends the browser, together with the state */
export function createAuthorizationRequest(url: string, redirectUri: string, state: string): AuthorizationRequest {
    const codeVerifier = randomBytes(48).toString("base64url");
    const parameters = new URLSearchParams({
        client_id: CLIENT_ID,
        response_type: "code",
        scope: SCOPE,
        redirect_uri: redirectUri,
        state,
        code_challenge_method: "S256",
        code_challenge: createHash("sha256").update(codeVerifier).digest("base64url")
    });
    return { redirectUri, codeVerifier, url: `${url}/auth/oauth/authorize?${parameters}` };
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

/**
 * Checks if the login service accepts this extension and has this address. Otherwise the user would only see its answer
 * as JSON in the browser, or a login page that cannot go on.
 */
export async function checkClient(url: string): Promise<void> {
    const response = await request(createAuthorizationRequest(url, UNUSED_REDIRECT_URI, "check").url, {
        redirect: "manual"
    });
    if (response.status >= 400) {
        const error = await refusal(response);
        throw error instanceof OAuthError && error.code === "invalid_client"
            ? new Error(`The Gropius server at ${url} is too old for this extension. An administrator has to update it`)
            : error;
    }
    const address = loginPageServer(response.headers.get("location"), url);
    if (address !== undefined && address !== url) {
        // VS Code cuts off the end of long messages
        throw new Error(`Use the address ${address}. The Gropius server does not accept a sign-in at ${url}`);
    }
}

/** @returns the configured address of the server, which the login service uses for the way to its login page */
function loginPageServer(location: string | null, url: string): string | undefined {
    if (location === null || !URL.canParse(location, url)) {
        return undefined;
    }
    const { origin, pathname } = new URL(location, url);
    return /^(.*)\/auth\/flow\/login$/.exec(origin + pathname)?.[1];
}

export function exchangeCode(
    url: string,
    code: string,
    { redirectUri, codeVerifier }: AuthorizationRequest
): Promise<Tokens> {
    return requestTokens(url, {
        grant_type: "authorization_code",
        code,
        code_verifier: codeVerifier,
        redirect_uri: redirectUri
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
