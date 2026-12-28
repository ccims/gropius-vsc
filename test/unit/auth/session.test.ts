import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import type * as vscode from "vscode";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { CallbackServer } from "../../../src/extension/auth/callback";
import { registerSession } from "../../../src/extension/auth/session";
import type { Session } from "../../../src/extension/services";
import { commands, env, settings, Uri, window, workspace } from "../vscode";
import { fakeSecrets, silentLog } from "./environment";
import { CLIENT_ID, FakeGropius } from "./fakeGropius";

let gropius: FakeGropius;
let context: vscode.ExtensionContext;
let session: Session;

beforeEach(async () => {
    gropius = await new FakeGropius().start();
    settings["gropius.url"] = `${gropius.url}/`;
    settings["gropius.clientId"] = CLIENT_ID;
    context = {
        subscriptions: [],
        secrets: fakeSecrets(),
        globalStorageUri: Uri.file(await mkdtemp(path.join(tmpdir(), "gropius-auth-")))
    } as unknown as vscode.ExtensionContext;
    session = registerSession(context, silentLog);
});

afterEach(async () => {
    vi.restoreAllMocks();
    context.subscriptions.forEach((subscription) => subscription.dispose());
    await gropius.stop();
    await rm(context.globalStorageUri.fsPath, { recursive: true });
});

/** @param arrive what happens with the address the browser ends at */
function browser(arrive: (address: string) => unknown) {
    return vi.spyOn(env, "openExternal").mockImplementation(async (uri) => {
        void gropius.browse(uri.toString()).then(arrive);
        return true;
    });
}

it("signs in with the browser and out again", async () => {
    browser(fetch);
    const execute = vi.spyOn(commands, "executeCommand");
    const changed = vi.fn();
    session.onDidChange(changed);
    await commands.executeCommand("gropius.signIn");
    expect(session.url).toBe(gropius.url);
    expect(session.user?.username).toBe("alice");
    expect(gropius.accessTokens).toContain(await session.accessToken(false));
    expect(changed).toHaveBeenCalled();
    expect(execute).toHaveBeenCalledWith("setContext", "gropius.signedIn", true);
    await commands.executeCommand("gropius.signOut");
    expect(session.user).toBeUndefined();
    expect(execute).toHaveBeenLastCalledWith("setContext", "gropius.signedIn", false);
});

it("signs in with a pasted address if the port is in use", async () => {
    const other = await CallbackServer.start("other", () => undefined);
    vi.spyOn(window, "showInputBox").mockImplementation(async () => pasted);
    let pasted = "";
    browser((address) => {
        pasted = address;
        return commands.executeCommand("gropius.pasteSignInAddress");
    });
    await commands.executeCommand("gropius.signIn");
    other.dispose();
    expect(session.user?.username).toBe("alice");
});

it("replaces an attempt that was not finished", async () => {
    const open = browser(() => undefined);
    const first = commands.executeCommand("gropius.signIn");
    await vi.waitFor(() => expect(open).toHaveBeenCalled());
    browser(fetch);
    await commands.executeCommand("gropius.signIn");
    await first;
    expect(session.user?.username).toBe("alice");
});

it("does not open the browser for a client the server does not know", async () => {
    const open = browser(fetch);
    const showError = vi.spyOn(window, "showErrorMessage");
    await workspace.getConfiguration("gropius").update("clientId", "wrong");
    await commands.executeCommand("gropius.signIn");
    expect(showError).toHaveBeenCalledWith("Gropius: Client unknown or unauthorized");
    expect(open).not.toHaveBeenCalled();
});

it("follows the settings", async () => {
    const warn = vi.spyOn(window, "showWarningMessage");
    await workspace.getConfiguration("gropius").update("url", "https://example.org");
    expect(session.url).toBe("https://example.org");
    await workspace.getConfiguration("gropius").update("url", "ftp://example.org");
    expect(session.url).toBeUndefined();
    expect(warn).toHaveBeenCalledOnce();
});

it("asks for the server and the client", async () => {
    await workspace.getConfiguration("gropius").update("url", "");
    const answers = ["http://127.0.0.1:9", gropius.url, "wrong", CLIENT_ID];
    vi.spyOn(window, "showInputBox").mockImplementation(async () => answers.shift());
    const showError = vi.spyOn(window, "showErrorMessage").mockResolvedValue("Change Input");
    const showInformation = vi.spyOn(window, "showInformationMessage");
    await commands.executeCommand("gropius.setUp");
    expect(showError).toHaveBeenCalledTimes(2);
    expect(session.url).toBe(gropius.url);
    expect(showInformation).toHaveBeenCalledWith("Gropius is set up.", "Sign In");
});
