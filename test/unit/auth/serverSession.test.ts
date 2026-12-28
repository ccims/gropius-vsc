import { mkdtemp, readdir, readFile, rm, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import type * as vscode from "vscode";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ConnectionError } from "../../../src/extension/api/http";
import { withFileLock } from "../../../src/extension/auth/fileLock";
import { createAuthorizationRequest } from "../../../src/extension/auth/oauth";
import { ServerSession } from "../../../src/extension/auth/serverSession";
import { SessionStore } from "../../../src/extension/auth/sessionStore";
import { fakeSecrets, silentLog } from "./environment";
import { CLIENT_ID, FakeGropius } from "./fakeGropius";

const TOKEN_REQUEST = "POST /auth/oauth/token";

let gropius: FakeGropius;
let folder: string;
let windows: ServerSession[];

beforeEach(async () => {
    gropius = await new FakeGropius().start();
    folder = await mkdtemp(path.join(tmpdir(), "gropius-auth-"));
    windows = [];
});

afterEach(async () => {
    windows.forEach((window) => window.dispose());
    await gropius.stop();
    await rm(folder, { recursive: true });
});

function openWindow(secrets: vscode.SecretStorage): ServerSession {
    const server = { url: gropius.url, clientId: CLIENT_ID };
    const window = new ServerSession(server, new SessionStore(server, secrets, folder), silentLog);
    windows.push(window);
    return window;
}

async function signIn(window: ServerSession): Promise<void> {
    const request = createAuthorizationRequest(window.server);
    const address = new URL(await gropius.browse(request.url));
    await window.signIn(address.searchParams.get("code")!, request.codeVerifier);
}

it("signs in, and another window started later is signed in, too", async () => {
    const values = new Map<string, string>();
    const first = openWindow(fakeSecrets(values));
    expect(await first.accessToken()).toBeUndefined();
    await signIn(first);
    expect(first.user?.username).toBe("alice");
    expect(gropius.accessTokens).toContain(await first.accessToken());
    // a copy, as the windows in the browser do not see changes of each other
    const second = openWindow(fakeSecrets(new Map(values)));
    expect(gropius.accessTokens).toContain(await second.accessToken());
    expect(second.user?.username).toBe("alice");
});

it("stores no token readable", async () => {
    const window = openWindow(fakeSecrets());
    await signIn(window);
    const files = await readdir(folder);
    expect(files).toHaveLength(1);
    expect((await readFile(path.join(folder, files[0]!))).toString("latin1")).not.toContain("alice");
});

it("refreshes once for parallel calls, and never uses a refresh token twice in several windows", async () => {
    const values = new Map<string, string>();
    const first = openWindow(fakeSecrets(values));
    await signIn(first);
    const others = [1, 2, 3].map(() => openWindow(fakeSecrets(new Map(values))));
    const all = [first, ...others];
    for (let round = 0; round < 5; round++) {
        const before = gropius.count(TOKEN_REQUEST);
        const old = await Promise.all(all.map((window) => window.accessToken()));
        all.forEach((window, index) => window.invalidate(old[index]!));
        const tokens = await Promise.all(all.flatMap((window) => [window.accessToken(), window.accessToken()]));
        expect(tokens.every((token) => token && gropius.accessTokens.has(token))).toBe(true);
        expect(gropius.count(TOKEN_REQUEST) - before).toBe(round === 0 ? 7 : 4);
    }
});

it("refreshes a token that is about to expire", async () => {
    gropius.expiresIn = 10;
    const window = openWindow(fakeSecrets());
    await signIn(window);
    expect(await window.accessToken()).not.toBe(await window.accessToken());
});

it("stays signed in if the server cannot be reached", async () => {
    const window = openWindow(fakeSecrets());
    await signIn(window);
    window.invalidate((await window.accessToken())!);
    gropius.unavailable = true;
    await expect(window.accessToken()).rejects.toThrow("502");
    vi.spyOn(globalThis, "fetch").mockRejectedValueOnce(new TypeError("fetch failed"));
    await expect(window.accessToken()).rejects.toThrow(ConnectionError);
    vi.restoreAllMocks();
    gropius.unavailable = false;
    expect(window.user).toBeDefined();
    expect(await window.accessToken()).toBeDefined();
});

it("is signed out in all windows if the session ended, but only one reports it", async () => {
    const values = new Map<string, string>();
    const first = openWindow(fakeSecrets(values));
    await signIn(first);
    const second = openWindow(fakeSecrets(new Map(values)));
    await second.accessToken();
    const ended = vi.fn();
    [first, second].forEach((window) => window.onDidEnd(ended));
    gropius.endSessions();
    first.invalidate((await first.accessToken())!);
    expect(await first.accessToken()).toBeUndefined();
    expect(first.user).toBeUndefined();
    await vi.waitFor(() => expect(second.user).toBeUndefined());
    expect(ended).toHaveBeenCalledOnce();
});

it("follows the sign-out and sign-in of another window", async () => {
    const values = new Map<string, string>();
    const first = openWindow(fakeSecrets(values));
    await signIn(first);
    const second = openWindow(fakeSecrets(new Map(values)));
    await second.accessToken();
    await first.signOut();
    await vi.waitFor(() => expect(second.user).toBeUndefined());
    expect(await second.accessToken()).toBeUndefined();
    await signIn(first);
    await vi.waitFor(() => expect(second.user).toBeDefined());
});

it("does not sign in again if the user signs out during a refresh", async () => {
    const window = openWindow(fakeSecrets());
    await signIn(window);
    window.invalidate((await window.accessToken())!);
    const token = window.accessToken();
    await vi.waitFor(() => expect(gropius.count(TOKEN_REQUEST)).toBe(2));
    await window.signOut();
    await token;
    expect(window.user).toBeUndefined();
    expect(await window.accessToken()).toBeUndefined();
});

it("does not use the session of another server", async () => {
    const secrets = fakeSecrets();
    await signIn(openWindow(secrets));
    const other = new SessionStore({ url: "https://example.org", clientId: CLIENT_ID }, secrets, folder);
    expect(await other.read()).toBeUndefined();
});

it("takes over the lock of a crashed window", async () => {
    const file = path.join(folder, "lock");
    await writeFile(file, "");
    const old = new Date(Date.now() - 60_000);
    await utimes(file, old, old);
    expect(await withFileLock(file, async () => "done")).toBe("done");
    expect(await readdir(folder)).toEqual([]);
});
