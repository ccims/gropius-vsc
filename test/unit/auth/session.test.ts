import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import type * as vscode from "vscode";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { registerSession } from "../../../src/extension/auth/session";
import type { Session } from "../../../src/extension/services";
import { CancellationTokenSource, commands, env, settings, Uri, window, workspace } from "../vscode";
import { fakeSecrets, silentLog } from "./environment";
import { FakeGropius } from "./fakeGropius";

const WEB_CALLBACK = "/callback?vscode-reqid=1&vscode-scheme=vscode&vscode-authority=ccims.gropius-vsc";

let gropius: FakeGropius;
let context: vscode.ExtensionContext;
let session: Session;
/** VS Code opens a link to the extension */
let openLink: (address: string) => void;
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
    const register = vi.spyOn(window, "registerUriHandler");
    session = registerSession(context, silentLog);
    openLink = (address) => register.mock.lastCall![0].handleUri(Uri.parse(address));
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

/** @param arrive what happens with the address the page of the login service sends the browser to */
function browser(arrive: (address: string) => unknown = openLink) {
    return vi.spyOn(env, "openExternal").mockImplementation(async (uri) => {
        void gropius.browse(uri.toString()).then((address) => arrive(address.href));
        return true;
    });
}

function serveVscodeAt(origin: string) {
    vi.spyOn(env, "asExternalUri").mockResolvedValue(Uri.parse(origin + WEB_CALLBACK));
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

    it("returns to VS Code in the browser on this computer", async () => {
        serveVscodeAt("http://localhost:9999");
        browser((address) => {
            expect(address).toMatch(/^http:\/\/localhost:9999\/callback\?vscode-reqid=1&.*vscode-authority=/);
            openLink(`vscode://ccims.gropius-vsc/signed-in${new URL(address).search}`);
        });
        await commands.executeCommand("gropius.signIn");
        expect(session.user?.username).toBe("alice");
    });

    it("replaces an attempt that was not finished", async () => {
        const open = browser(() => undefined);
        const first = commands.executeCommand("gropius.signIn");
        await vi.waitFor(() => expect(open).toHaveBeenCalled());
        browser();
        await commands.executeCommand("gropius.signIn");
        await first;
        expect(session.user?.username).toBe("alice");
    });

    it("ignores an answer to something else, and offers a new attempt if none is running", async () => {
        const showInformation = vi.spyOn(window, "showInformationMessage");
        openLink("vscode://ccims.gropius-vsc/signed-in?code=foreign&state=foreign");
        expect(showInformation).toHaveBeenCalledOnce();
        browser((address) => {
            openLink("vscode://ccims.gropius-vsc/signed-in?code=foreign&state=foreign");
            openLink(address);
        });
        await commands.executeCommand("gropius.signIn");
        expect(session.user?.username).toBe("alice");
    });

    it("shows the error of the login service", async () => {
        const showError = vi.spyOn(window, "showErrorMessage");
        browser((address) => {
            const url = new URL(address);
            url.searchParams.delete("code");
            url.searchParams.set("error", "server_error");
            url.searchParams.set("error_description", "It failed");
            openLink(url.href);
        });
        await commands.executeCommand("gropius.signIn");
        expect(showError).toHaveBeenCalledWith("It failed");
    });

    it("can be cancelled", async () => {
        const showError = vi.spyOn(window, "showErrorMessage");
        const open = browser(() => undefined);
        const attempt = commands.executeCommand("gropius.signIn");
        await vi.waitFor(() => expect(open).toHaveBeenCalled());
        notification.cancel();
        await attempt;
        expect(session.user).toBeUndefined();
        expect(showError).not.toHaveBeenCalled();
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
        const showError = vi.spyOn(window, "showErrorMessage");
        await workspace.getConfiguration("gropius").update("url", gropius.url.replace("127.0.0.1", "localhost"));
        await commands.executeCommand("gropius.signIn");
        expect(showError.mock.lastCall![0]).toContain("does not know http://localhost");
    });
});

describe("sign-in with a code", () => {
    it("is used if the browser cannot return to VS Code", async () => {
        serveVscodeAt("https://code.example.org");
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

    it("can be chosen while the browser is open", async () => {
        browser(() => undefined);
        const attempt = commands.executeCommand("gropius.signIn");
        await clickLink("use a code instead");
        await attempt;
        expect(session.user?.username).toBe("alice");
    });

    it("can be cancelled", async () => {
        serveVscodeAt("https://code.example.org");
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
