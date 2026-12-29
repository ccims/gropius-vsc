import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import path from "node:path";
import { buildSchema, graphql } from "graphql";
import { json, readBody } from "./answers.mjs";
import { createFixtures } from "./fixtures.mjs";
import { createResolver } from "./graphql.mjs";
import { createLogin } from "./login.mjs";
import { createMutations } from "./mutations.mjs";

const schemaFile = path.join(import.meta.dirname, "..", "..", "..", "schema.graphql");

/** A Gropius server with the addresses of the real one: OAuth of the login service and GraphQL */
export async function startMock() {
    const schema = buildSchema(await readFile(schemaFile, "utf8"));
    const fixtures = createFixtures();
    const fieldResolver = createResolver(schema, fixtures.entities, createMutations(fixtures));
    const { routes: loginRoutes, accessTokens } = createLogin();
    /** @type {{ operation: string | undefined, variables: Record<string, unknown>, errors: string[] }[]} */
    const requests = [];
    /** What to do before a query is answered, by its name @type {Map<string, () => Promise<void>>} */
    const held = new Map();

    /** @type {Record<string, (request: import("node:http").IncomingMessage, url: URL) => Promise<import("./answers.mjs").Answer>>} */
    const routes = {
        ...loginRoutes,
        "POST /api/graphql": async (request) => {
            const { query, variables, operationName } = JSON.parse(await readBody(request));
            if (!accessTokens.has(request.headers.authorization?.replace(/^Bearer /i, ""))) {
                return json({ errors: [{ message: "Invalid jwt", extensions: { status: 403 } }] });
            }
            const operation = operationName ?? /^\s*(?:query|mutation)\s+(\w+)/m.exec(query)?.[1];
            await held.get(operation)?.();
            const result = await graphql({
                schema,
                source: query,
                rootValue: { currentUser: fixtures.alice },
                variableValues: variables,
                operationName,
                fieldResolver
            });
            requests.push({
                operation,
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
        /**
         * Lets a query wait for its answer like with a slow server
         *
         * @param {string} operation
         * @returns {{ received: Promise<void>, release: () => void }} `received` once the server got the query
         */
        hold(operation) {
            const received = Promise.withResolvers();
            const released = Promise.withResolvers();
            held.set(operation, () => {
                received.resolve(undefined);
                return released.promise;
            });
            return {
                received: received.promise,
                release() {
                    held.delete(operation);
                    released.resolve(undefined);
                }
            };
        },
        /** The next request with an old token is refused */
        expireTokens: () => accessTokens.clear(),
        stop: () => {
            server.closeAllConnections();
            return new Promise((resolve) => server.close(resolve));
        }
    };
}
