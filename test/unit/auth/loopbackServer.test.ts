import { once } from "node:events";
import { connect } from "node:net";
import { networkInterfaces } from "node:os";
import { afterEach, beforeEach, expect, it } from "vitest";
import { LoopbackServer } from "../../../src/extension/auth/loopbackServer";
import { OAuthError } from "../../../src/extension/auth/oauth";

let server: LoopbackServer;
let address: string;

beforeEach(async () => {
    server = await LoopbackServer.start();
    address = (await server.redirectUri())!;
});

afterEach(() => server.dispose());

function answer(parameters: Record<string, string>): Promise<Response> {
    return fetch(`${address}?${new URLSearchParams(parameters)}`);
}

/** Sends exactly this text. @returns the first line of the answer */
async function send(text: string): Promise<string> {
    const socket = connect(Number(new URL(address).port), "127.0.0.1").setEncoding("utf8");
    socket.write(text);
    const [data] = await once(socket, "data");
    socket.destroy();
    return data.split("\r\n")[0];
}

it("receives the code and shows a page that contains nothing of the request", async () => {
    const response = await answer({ state: server.state, code: "<b>secret</b>" });
    expect(await server.answer).toBe("<b>secret</b>");
    expect(response.status).toBe(200);
    expect(await response.text()).toBe("You can go back to VS Code now and close this page.");
    expect(Object.fromEntries(response.headers)).toMatchObject({
        "content-type": "text/plain; charset=utf-8",
        "x-content-type-options": "nosniff",
        "content-security-policy": "default-src 'none'; frame-ancestors 'none'",
        "referrer-policy": "no-referrer",
        "cache-control": "no-store"
    });
    await expect(answer({ state: server.state, code: "again" })).rejects.toThrow();
});

it("receives an error", async () => {
    const response = await answer({ state: server.state, error: "server_error", error_description: "It failed" });
    expect(await server.answer).toEqual(new OAuthError("server_error", "It failed"));
    expect(await response.text()).toMatch(/^Gropius did not sign you in\. Go back to VS Code/);
});

it("goes on after requests that are not the answer", async () => {
    const valid = `/callback?${new URLSearchParams({ state: server.state, code: "code" })}`;
    const statuses = {
        [`POST ${valid}`]: 405,
        [`HEAD ${valid}`]: 405,
        [`OPTIONS ${valid}`]: 405,
        [`GET ${valid.replace("callback", "callback/")}`]: 404,
        [`GET /x/..${valid}`]: 404,
        [`GET /`]: 404,
        [`GET //`]: 404,
        [`GET /favicon.ico`]: 404,
        [`GET /callback`]: 400,
        [`GET /callback?code=code`]: 400,
        [`GET /callback?code=code&state=foreign`]: 400,
        [`GET /callback?code=code&state=${"é".repeat(server.state.length)}`]: 400,
        [`GET /callback?code=code&state=${"x".repeat(server.state.length)}`]: 400,
        [`GET /callback?state=${server.state}`]: 400
    };
    for (const [request, status] of Object.entries(statuses)) {
        const text = Buffer.from(`${request} HTTP/1.1\r\nHost: localhost\r\n\r\n`).toString("latin1");
        expect(await send(text), request).toMatch(new RegExp(`^HTTP/1.1 ${status} `));
    }
    expect(await send("nonsense\r\n\r\n")).toContain("400");
    await answer({ state: server.state, code: "code" });
    expect(await server.answer).toBe("code");
});

it("closes the connections the browser keeps open", async () => {
    const port = Number(new URL(address).port);
    const unused = connect(port, "127.0.0.1");
    const unfinished = connect(port, "127.0.0.1");
    await Promise.all([once(unused, "connect"), once(unfinished, "connect")]);
    unfinished.write("GET /callback HTTP/1.1\r\n");
    const closed = [unused, unfinished].map((socket) => {
        socket.on("error", () => undefined).resume();
        return once(socket, "close");
    });
    await answer({ state: server.state, code: "code" });
    await Promise.all(closed);
});

it("can only be reached from this computer", async () => {
    const own = Object.values(networkInterfaces())
        .flat()
        .find((network) => network?.family === "IPv4" && !network.internal);
    if (own) {
        await expect(fetch(address.replace("127.0.0.1", own.address))).rejects.toThrow();
    }
});

it("uses another state for each attempt", async () => {
    const other = await LoopbackServer.start();
    expect(other.state).not.toBe(server.state);
    expect(server.state).toMatch(/^[\w-]{43}$/);
    other.dispose();
});
