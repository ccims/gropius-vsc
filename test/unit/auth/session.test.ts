import { mkdtemp, rm } from "node:fs/promises";
import { connect, createServer } from "node:net";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import type * as vscode from "vscode";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { registerSession } from "../../../src/extension/auth/session";
import type { Session } from "../../../src/extension/services";
import { CancellationTokenSource, commands, env, settings, UIKind, Uri, window, workspace } from "../vscode";
import { fakeSecrets, silentLog } from "./environment";
import { FakeGropius } from "./fakeGropius";

let gropius: FakeGropius;
let context: vscode.ExtensionContext;
let session: Session;
let messages: string[];
let notification: CancellationTokenSource;

beforeEach(async () => {
    gropius = await new FakeGropius().start();
    settings["gropius.url"] = `${gropius.url}/`;
    context = {
        subscriptions: [],
        secrets: fakeSecrets(),
        globalStorageUri: Uri.file(await mkdtemp(path.join(tmpdir(), "gropius-auth-")))
    } as unknown as vscode.ExtensionContext;
    session = registerSession(context, silentLog);
    messages = [];
    vi.spyOn(window, "withProgress").mockImplementation((_options, task) => {
        notification = new CancellationTokenSource();
        const report = ({ message }: { message: string }) => messages.push(message);
        return task({ report }, notification.token);
    });
});

afterEach(async () => {
    vi.restoreAllMocks();
    context.subscriptions.forEach((subscription) => subscription.dispose());
    await gropius.stop();
    await rm(context.globalStorageUri.fsPath, { recursive: true });
});

/** @param arrive what happens with the address the login service sends the browser to */
function browser(arrive: (address: string) => unknown = fetch) {
    return vi.spyOn(env, "openExternal").mockImplementation(async (uri) => {
        void gropius.browse(uri.toString()).then((address) => arrive(address.href));
        return true;
    });
}

/** @returns the address of the server that waits for the browser, once it was opened */
async function waitForRedirectUri(open: ReturnType<typeof browser>): Promise<string> {
    await vi.waitFor(() => expect(open).toHaveBeenCalled());
    return new URL(open.mock.lastCall![0].toString()).searchParams.get("redirect_uri")!;
}

async function expectClosed(address: string) {
    await expect(fetch(address)).rejects.toMatchObject({ cause: { code: "ECONNREFUSED" } });
}

/** Clicks the link of the notification */
async function clickLink(text: string) {
    const link = await vi.waitFor(() => {
        const match = new RegExp(`\\[${text}\\]\\(command:(.+)\\)`, "i").exec(messages.at(-1) ?? "");
        expect(match).not.toBeNull();
        return match![1]!;
    });
    await commands.executeCommand(link);
}

describe("sign-in with the browser", () => {
    it("signs in and out again", async () => {
        browser();
        const execute = vi.spyOn(commands, "executeCommand");
        const changed = vi.fn();
        session.onDidChange(changed);
        await commands.executeCommand("gropius.signIn");
        expect(messages.join()).toContain(`Sign in at ${new URL(gropius.url).host} in the browser`);
        expect(session.url).toBe(gropius.url);
        expect(session.user?.username).toBe("alice");
        expect(gropius.accessTokens).toContain(await session.accessToken(false));
        expect(changed).toHaveBeenCalled();
        expect(execute).toHaveBeenCalledWith("setContext", "gropius.signedIn", true);
        await commands.executeCommand("gropius.signOut");
        expect(session.user).toBeUndefined();
        expect(execute).toHaveBeenLastCalledWith("setContext", "gropius.signedIn", false);
    });

    it("returns through a port VS Code forwards from the computer of the user", async () => {
        let target = 0;
        const forwarder = createServer((socket) => {
            const connection = connect(target, "127.0.0.1");
            socket.pipe(connection).pipe(socket);
            [socket, connection].forEach((end) => end.on("error", () => undefined));
        });
        await new Promise<void>((resolve) => forwarder.listen(0, "127.0.0.1", resolve));
        const { port } = forwarder.address() as AddressInfo;
        vi.spyOn(env, "asExternalUri").mockImplementation(async (uri) => {
            target = Number(uri.authority.split(":")[1]);
            return Uri.parse(`http://localhost:${port}/callback`);
        });
        const open = browser();
        await commands.executeCommand("gropius.signIn");
        expect(session.user?.username).toBe("alice");
        expect(await waitForRedirectUri(open)).toBe(`http://localhost:${port}/callback`);
        forwarder.close();
    });

    it("stops to listen after the sign-in", async () => {
        const open = browser();
        await commands.executeCommand("gropius.signIn");
        const address = await waitForRedirectUri(open);
        expect(address).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/callback$/);
        await expectClosed(address);
    });

    it("replaces an attempt that was not finished", async () => {
        const open = browser(() => undefined);
        const first = commands.executeCommand("gropius.signIn");
        const address = await waitForRedirectUri(open);
        browser();
        await commands.executeCommand("gropius.signIn");
        await first;
        expect(session.user?.username).toBe("alice");
        await expectClosed(address);
    });

    it("ignores an answer to something else", async () => {
        browser(async (address) => {
            const foreign = new URL(address);
            foreign.searchParams.set("state", "foreign");
            foreign.searchParams.set("code", "foreign");
            expect((await fetch(foreign)).status).toBe(400);
            await fetch(address);
        });
        await commands.executeCommand("gropius.signIn");
        expect(session.user?.username).toBe("alice");
    });

    it.each([
        ["server_error", "It failed", "It failed"],
        ["access_denied", "The user did not grant permission.", "The sign-in was rejected in the browser"]
    ])("shows the error %s of the login service", async (error, description, message) => {
        const showError = vi.spyOn(window, "showErrorMessage");
        const open = browser((address) => {
            const url = new URL(address);
            url.searchParams.delete("code");
            url.searchParams.set("error", error);
            url.searchParams.set("error_description", description);
            return fetch(url);
        });
        await commands.executeCommand("gropius.signIn");
        expect(showError).toHaveBeenCalledWith(message);
        expect(session.user).toBeUndefined();
        await expectClosed(await waitForRedirectUri(open));
    });

    it("can be cancelled", async () => {
        const showError = vi.spyOn(window, "showErrorMessage");
        const open = browser(() => undefined);
        const attempt = commands.executeCommand("gropius.signIn");
        const address = await waitForRedirectUri(open);
        notification.cancel();
        await attempt;
        expect(session.user).toBeUndefined();
        expect(showError).not.toHaveBeenCalled();
        await expectClosed(address);
    });

    it("can be cancelled while VS Code forwards the port", async () => {
        const forward = vi.spyOn(env, "asExternalUri").mockReturnValue(new Promise(() => undefined));
        const attempt = commands.executeCommand("gropius.signIn");
        await vi.waitFor(() => expect(forward).toHaveBeenCalled());
        notification.cancel();
        await attempt;
        await expectClosed(forward.mock.lastCall![0].toString());
    });

    it("ends after some time", async () => {
        const showError = vi.spyOn(window, "showErrorMessage");
        const open = browser(() => undefined);
        const setTimeout = vi.spyOn(globalThis, "setTimeout");
        const attempt = commands.executeCommand("gropius.signIn");
        const address = await waitForRedirectUri(open);
        const [expire] = setTimeout.mock.calls.find(([, time]) => time === 10 * 60_000)!;
        expire();
        await attempt;
        expect(showError.mock.lastCall![0]).toContain("took too long");
        await expectClosed(address);
    });

    it("does not open the browser if the server is too old", async () => {
        gropius.knowsClient = false;
        const open = browser();
        const showError = vi.spyOn(window, "showErrorMessage");
        await commands.executeCommand("gropius.signIn");
        expect(showError.mock.lastCall![0]).toContain("too old for this extension");
        expect(open).not.toHaveBeenCalled();
    });

    it("explains that the server has another address", async () => {
        const open = browser();
        const showError = vi.spyOn(window, "showErrorMessage");
        const url = gropius.url.replace("127.0.0.1", "localhost");
        await workspace.getConfiguration("gropius").update("url", url);
        await commands.executeCommand("gropius.signIn");
        expect(showError.mock.lastCall![0]).toContain(
            `Use the address ${gropius.url}. The Gropius server does not accept a sign-in at ${url}`
        );
        expect(open).not.toHaveBeenCalled();
    });
});

describe("sign-in with a code", () => {
    const { uiKind } = env;
    beforeEach(() => void (env.uiKind = UIKind.Web));
    afterEach(() => void (env.uiKind = uiKind));

    it("is used by VS Code in the browser", async () => {
        const open = vi.spyOn(env, "openExternal");
        const copy = vi.spyOn(env.clipboard, "writeText");
        gropius.deviceAnswers = Array(100).fill("authorization_pending");
        const attempt = commands.executeCommand("gropius.signIn");
        await clickLink("Copy Code and Open Browser");
        expect(messages.at(-1)).toContain(`BCDF-GHJK at ${gropius.url}/auth/flow/device`);
        expect(copy).toHaveBeenCalledWith("BCDF-GHJK");
        expect(open).toHaveBeenCalledExactlyOnceWith(`${gropius.url}/auth/flow/device?user_code=BCDF-GHJK`);
        gropius.deviceAnswers = [];
        await attempt;
        expect(session.user?.username).toBe("alice");
    });

    it.each([
        "https://code.example.org/callback",
        "https://127.0.0.1:8000/callback",
        "http://192.168.0.2:8000/callback",
        "http://localhost.example.org:8000/callback",
        "http://localhost:8000/callback?token=1",
        "http://localhost:8000/proxy/callback"
    ])("is used if VS Code would forward the port to %s", async (address) => {
        env.uiKind = UIKind.Desktop;
        const forward = vi.spyOn(env, "asExternalUri").mockResolvedValue(Uri.parse(address));
        const open = vi.spyOn(env, "openExternal");
        await commands.executeCommand("gropius.signIn");
        expect(session.user?.username).toBe("alice");
        expect(open).not.toHaveBeenCalled();
        await expectClosed(forward.mock.lastCall![0].toString());
    });

    it("is used if VS Code cannot forward the port", async () => {
        env.uiKind = UIKind.Desktop;
        vi.spyOn(env, "asExternalUri").mockRejectedValue(new Error("No tunnels"));
        await commands.executeCommand("gropius.signIn");
        expect(session.user?.username).toBe("alice");
    });

    it("can be chosen while the browser is open", async () => {
        env.uiKind = UIKind.Desktop;
        const open = browser(() => undefined);
        const attempt = commands.executeCommand("gropius.signIn");
        const address = await waitForRedirectUri(open);
        await clickLink("use a code instead");
        await attempt;
        expect(session.user?.username).toBe("alice");
        await expectClosed(address);
    });

    it("can be cancelled", async () => {
        gropius.deviceAnswers = Array(10_000).fill("authorization_pending");
        const attempt = commands.executeCommand("gropius.signIn");
        await vi.waitFor(() => expect(messages.at(-1)).toContain("BCDF-GHJK"));
        notification.cancel();
        await attempt;
        expect(session.user).toBeUndefined();
    });
});

it("follows the settings", async () => {
    const warn = vi.spyOn(window, "showWarningMessage");
    await workspace.getConfiguration("gropius").update("url", "https://example.org");
    expect(session.url).toBe("https://example.org");
    await workspace.getConfiguration("gropius").update("url", "ftp://example.org");
    expect(session.url).toBeUndefined();
    expect(warn).toHaveBeenCalledOnce();
});

it("asks for the server until it answers", async () => {
    await workspace.getConfiguration("gropius").update("url", "");
    const answers = ["http://127.0.0.1:9", gropius.url];
    vi.spyOn(window, "showInputBox").mockImplementation(async () => answers.shift());
    const showError = vi.spyOn(window, "showErrorMessage").mockResolvedValue("Change Address");
    const showInformation = vi.spyOn(window, "showInformationMessage");
    await commands.executeCommand("gropius.setUp");
    expect(showError).toHaveBeenCalledOnce();
    expect(session.url).toBe(gropius.url);
    expect(showInformation).toHaveBeenCalledWith("Gropius is set up.", "Sign In");
});
