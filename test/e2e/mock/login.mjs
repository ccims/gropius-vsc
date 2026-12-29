import { createHash, randomInt, randomUUID } from "node:crypto";
import { account, clientId } from "./fixtures.mjs";
import { json, readBody } from "./answers.mjs";

/** @typedef {import("./answers.mjs").Answer} Answer */

/** The addresses of programs on the computer of the user, with any port */
const redirectUris = /^http:\/\/(127\.0\.0\.1|localhost|\[::1\]):\d+\/callback$/;

/** The login service: the endpoints of OAuth and the pages the user sees */
export function createLogin() {
    /** What was asked for by `/auth/oauth/authorize`, by the code that was given out */
    const codes = new Map();
    /** The sign-ins with a code: what the user decided, by the code of the user */
    const devices = new Map();
    const accessTokens = new Set();
    const refreshTokens = new Set();
    const session = randomUUID();

    const issueTokens = () => {
        const tokens = { access_token: randomUUID(), refresh_token: randomUUID() };
        accessTokens.add(tokens.access_token);
        refreshTokens.add(tokens.refresh_token);
        return json({ ...tokens, token_type: "bearer", expires_in: 600, scope: "backend" });
    };

    const exchangeCode = (form) => {
        const request = codes.get(form.get("code"));
        codes.delete(form.get("code"));
        const challenge = createHash("sha256")
            .update(form.get("code_verifier") ?? "")
            .digest("base64url");
        const valid =
            request?.get("code_challenge") === challenge && request.get("redirect_uri") === form.get("redirect_uri");
        return valid ? issueTokens() : refuse("invalid_grant");
    };

    const exchangeDeviceCode = (form) => {
        const [userCode, device] =
            [...devices].find(([, { deviceCode }]) => deviceCode === form.get("device_code")) ?? [];
        if (!device) {
            return refuse("expired_token");
        }
        if (device.approved === undefined) {
            return refuse("authorization_pending");
        }
        devices.delete(userCode);
        return device.approved ? issueTokens() : refuse("access_denied");
    };

    const exchanges = {
        authorization_code: exchangeCode,
        refresh_token: (form) =>
            refreshTokens.delete(form.get("refresh_token")) ? issueTokens() : refuse("invalid_grant"),
        "urn:ietf:params:oauth:grant-type:device_code": exchangeDeviceCode
    };

    const isLoggedIn = (request) => request.headers.cookie?.includes(`session=${session}`);

    /** Logs in with the form, which is sent to its own address, and goes on there @returns {Promise<Answer>} */
    const logIn = async (request, url) => {
        const form = new URLSearchParams(await readBody(request));
        return form.get("username") === account.username && form.get("password") === account.password
            ? redirect(url.pathname + url.search, { "set-cookie": `session=${session}; Path=/auth; HttpOnly` })
            : { ...page(loginForm), status: 401 };
    };

    /** @returns {Answer | undefined} the refusal of an authorize request */
    const checkRequest = (parameters) => {
        if (parameters.get("client_id") !== clientId) {
            return refuse("invalid_client");
        }
        const valid =
            redirectUris.test(parameters.get("redirect_uri") ?? "") &&
            parameters.get("response_type") === "code" &&
            parameters.get("code_challenge_method") === "S256" &&
            parameters.get("scope") === "backend";
        return valid ? undefined : refuse("invalid_request");
    };

    /** @type {Record<string, (request: import("node:http").IncomingMessage, url: URL) => Promise<Answer>>} */
    const routes = {
        "GET /auth/api/login/strategy": async () => json([]),
        "GET /auth/oauth/authorize": async (request, { search, searchParams }) =>
            checkRequest(searchParams) ?? redirect(`/auth/flow/${isLoggedIn(request) ? "prompt" : "login"}${search}`),
        // the user is asked each time
        "GET /auth/flow/prompt": async () => page(consentForm),
        "POST /auth/flow/prompt": async (request, { searchParams }) => {
            const refusal = isLoggedIn(request) ? checkRequest(searchParams) : refuse("invalid_request");
            if (refusal) {
                return refusal;
            }
            const form = new URLSearchParams(await readBody(request));
            const answer = new URLSearchParams({ state: searchParams.get("state") ?? "" });
            if (form.get("decision") === "approve") {
                const code = randomUUID();
                codes.set(code, searchParams);
                answer.set("code", code);
            } else {
                answer.set("error", "access_denied");
                answer.set("error_description", "The user did not grant permission.");
            }
            return redirect(`${searchParams.get("redirect_uri")}?${answer}`);
        },
        "POST /auth/oauth/token": async (request) => {
            const form = new URLSearchParams(await readBody(request));
            const exchange = exchanges[form.get("grant_type") ?? ""];
            if (form.get("client_id") !== clientId) {
                return refuse("invalid_client");
            }
            return exchange ? exchange(form) : refuse("unsupported_grant_type");
        },
        "POST /auth/oauth/device_authorization": async (request) => {
            const form = new URLSearchParams(await readBody(request));
            if (form.get("client_id") !== clientId) {
                return refuse("invalid_client");
            }
            const letters = Array.from({ length: 8 }, () => "BCDFGHJKLMNPQRSTVWXZ"[randomInt(20)]).join("");
            const userCode = `${letters.slice(0, 4)}-${letters.slice(4)}`;
            const deviceCode = randomUUID();
            devices.set(userCode, { deviceCode, approved: undefined });
            const verificationUri = `http://${request.headers.host}/auth/flow/device`;
            return json({
                device_code: deviceCode,
                user_code: userCode,
                verification_uri: verificationUri,
                verification_uri_complete: `${verificationUri}?user_code=${userCode}`,
                expires_in: 600,
                interval: 1
            });
        },
        "GET /auth/flow/login": async () => page(loginForm),
        "POST /auth/flow/login": async (request, url) => {
            const answer = await logIn(request, url);
            return answer.status === 303
                ? { ...answer, headers: { ...answer.headers, location: `/auth/oauth/authorize${url.search}` } }
                : answer;
        },
        "GET /auth/flow/device": async (request, { searchParams }) => {
            if (!isLoggedIn(request)) {
                return page(loginForm);
            }
            const userCode = searchParams.get("user_code")?.toUpperCase() ?? "";
            return page(devices.has(userCode) ? confirmForm(userCode) : codeForm);
        },
        "POST /auth/flow/device": async (request, url) => {
            if (!isLoggedIn(request)) {
                return logIn(request, url);
            }
            const form = new URLSearchParams(await readBody(request));
            const device = devices.get(form.get("user_code"));
            if (!device) {
                return { ...page(codeForm), status: 404 };
            }
            device.approved = form.get("decision") === "approve";
            return page(device.approved ? "<p>Signed in</p>" : "<p>Rejected</p>");
        }
    };

    return { routes, accessTokens };
}

/** @param {string} error one of the codes of the OAuth specifications @returns {Answer} */
function refuse(error) {
    return { ...json({ error, error_description: `Refused: ${error}` }), status: 400 };
}

/** @returns {Answer} */
function redirect(location, headers = {}) {
    return { status: 303, headers: { location, ...headers } };
}

/** @returns {Answer} */
function page(content) {
    return { type: "text/html", body: `<!doctype html><title>Gropius</title>${content}` };
}

const loginForm = `<form method="post">
    <input name="username" aria-label="Username" />
    <input name="password" type="password" aria-label="Password" />
    <button>Login</button>
</form>`;

const consentForm = `<form method="post">
    <p>A program on this computer wants to use Gropius with your account</p>
    <button name="decision" value="approve">Allow</button>
    <button name="decision" value="reject">Reject</button>
</form>`;

const codeForm = `<form>
    <input name="user_code" aria-label="Code the program shows" />
    <button>Continue</button>
</form>`;

const confirmForm = (userCode) => `<form method="post">
    <p>Sign in to a program on another computer? It has to show this code: ${userCode}</p>
    <input name="user_code" type="hidden" value="${userCode}" />
    <button name="decision" value="approve">Sign In</button>
    <button name="decision" value="reject">Reject</button>
</form>`;
