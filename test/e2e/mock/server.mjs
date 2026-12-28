import { createHash, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import path from "node:path";
import { buildSchema, graphql } from "graphql";
import { account, clientId, createFixtures } from "./fixtures.mjs";
import { createResolver } from "./graphql.mjs";
import { createMutations } from "./mutations.mjs";

const schemaFile = path.join(import.meta.dirname, "..", "..", "..", "schema.graphql");

/** A Gropius server with the addresses of the real one: OAuth of the login service and GraphQL */
export async function startMock() {
    const schema = buildSchema(await readFile(schemaFile, "utf8"));
    const fixtures = createFixtures();
    const fieldResolver = createResolver(schema, fixtures.entities, createMutations(fixtures));
    /** What was asked for by `/auth/oauth/authorize`, by the code that was given out */
    const codes = new Map();
    const accessTokens = new Set();
    const refreshTokens = new Set();
    /** @type {{ operation: string | undefined, variables: Record<string, unknown>, errors: string[] }[]} */
    const requests = [];

    const issueTokens = () => {
        const tokens = { access_token: randomUUID(), refresh_token: randomUUID() };
        accessTokens.add(tokens.access_token);
        refreshTokens.add(tokens.refresh_token);
        return { ...tokens, token_type: "bearer", expires_in: 600, scope: "backend" };
    };

    const exchange = (form) => {
        if (form.get("client_id") !== clientId) {
            return undefined;
        }
        if (form.get("grant_type") === "refresh_token") {
            return refreshTokens.delete(form.get("refresh_token")) ? issueTokens() : undefined;
        }
        const request = codes.get(form.get("code"));
        codes.delete(form.get("code"));
        const challenge = createHash("sha256")
            .update(form.get("code_verifier") ?? "")
            .digest("base64url");
        const valid =
            request?.get("code_challenge") === challenge && request.get("redirect_uri") === form.get("redirect_uri");
        return valid ? issueTokens() : undefined;
    };

    /** @type {Record<string, (request: import("node:http").IncomingMessage, url: URL) => Promise<Answer>>} */
    const routes = {
        "GET /auth/oauth/authorize": async (_request, { searchParams }) => {
            const valid =
                searchParams.get("client_id") === clientId &&
                searchParams.get("response_type") === "code" &&
                searchParams.get("code_challenge_method") === "S256" &&
                searchParams.get("scope") === "backend";
            return valid
                ? { type: "text/html", body: loginForm }
                : { status: 400, type: "text/plain", body: "Invalid authorization request" };
        },
        // the form has no action, so it is sent to its own address with the parameters of the request
        "POST /auth/oauth/authorize": async (request, { searchParams }) => {
            const form = new URLSearchParams(await readBody(request));
            if (form.get("username") !== account.username || form.get("password") !== account.password) {
                return { status: 401, type: "text/html", body: loginForm };
            }
            const code = randomUUID();
            codes.set(code, searchParams);
            const target = new URL(searchParams.get("redirect_uri"));
            target.searchParams.set("code", code);
            target.searchParams.set("state", searchParams.get("state") ?? "");
            return { status: 303, headers: { location: target.href } };
        },
        "POST /auth/oauth/token": async (request) => {
            const text = await readBody(request);
            const isJson = request.headers["content-type"]?.includes("json");
            const tokens = exchange(new URLSearchParams(isJson ? JSON.parse(text) : text));
            return tokens ? json(tokens) : { ...json({ error: "invalid_grant" }), status: 400 };
        },
        "POST /api/graphql": async (request) => {
            const { query, variables, operationName } = JSON.parse(await readBody(request));
            if (!accessTokens.has(request.headers.authorization?.replace(/^Bearer /i, ""))) {
                return { ...json({ error: "Unauthorized" }), status: 401 };
            }
            const result = await graphql({
                schema,
                source: query,
                rootValue: { currentUser: fixtures.alice },
                variableValues: variables,
                operationName,
                fieldResolver
            });
            requests.push({
                operation: operationName ?? /^\s*(?:query|mutation)\s+(\w+)/m.exec(query)?.[1],
                variables: variables ?? {},
                errors: (result.errors ?? []).map(({ message }) => message)
            });
            return json(result);
        }
    };

    const server = createServer((request, response) => {
        const url = new URL(request.url ?? "/", "http://mock");
        const route = routes[`${request.method} ${url.pathname}`];
        const answer = route ? route(request, url) : Promise.resolve({ status: 404, type: "text/plain", body: "" });
        answer
            .catch((error) => ({ status: 500, type: "text/plain", body: String(error) }))
            .then(({ status = 200, type, body, headers }) => {
                response.writeHead(status, { ...(type && { "content-type": type }), ...headers });
                response.end(body);
            });
    });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve(undefined)));
    const address = /** @type {import("node:net").AddressInfo} */ (server.address());
    return {
        url: `http://127.0.0.1:${address.port}`,
        fixtures,
        /** All GraphQL requests until now */
        requests,
        /** The next request with an old token is answered with 401 */
        expireTokens: () => accessTokens.clear(),
        stop: () => {
            server.closeAllConnections();
            return new Promise((resolve) => server.close(resolve));
        }
    };
}

/** @typedef {{ status?: number, type?: string, body?: string, headers?: Record<string, string> }} Answer */

/** @returns {Answer} */
function json(value) {
    return { type: "application/json", body: JSON.stringify(value) };
}

async function readBody(request) {
    const chunks = [];
    for await (const chunk of request) {
        chunks.push(chunk);
    }
    return Buffer.concat(chunks).toString();
}

const loginForm = `<!doctype html>
<title>Gropius</title>
<form method="post">
    <input name="username" aria-label="Username" />
    <input name="password" type="password" aria-label="Password" />
    <button>Login</button>
</form>`;
