/** The sign-in of the desktop against the mock server of the end-to-end tests, which only run VS Code in the browser */
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import type * as vscode from "vscode";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { registerSession } from "../../../src/extension/auth/session";
import type { Session } from "../../../src/extension/services";
import { account } from "../../e2e/mock/fixtures.mjs";
import { startMock } from "../../e2e/mock/server.mjs";
import { commands, env, settings, Uri, window } from "../vscode";
import { fakeSecrets, silentLog } from "./environment";

let mock: Awaited<ReturnType<typeof startMock>>;
let context: vscode.ExtensionContext;
let session: Session;

beforeEach(async () => {
    mock = await startMock();
    settings["gropius.url"] = mock.url;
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
    await mock.stop();
    await rm(context.globalStorageUri.fsPath, { recursive: true });
});

/** Opens a page and sends its forms like a browser. @returns the text of the last page */
async function browse(start: string, forms: Record<string, string>[]): Promise<string> {
    let cookie = "";
    const load = async (url: string, init?: RequestInit): Promise<Response> => {
        const response = await fetch(url, { ...init, redirect: "manual", headers: { cookie } });
        cookie = response.headers.get("set-cookie")?.split(";")[0] ?? cookie;
        const location = response.headers.get("location");
        return location ? load(new URL(location, url).href) : response;
    };
    let page = await load(start);
    for (const form of forms) {
        page = await load(page.url, { method: "POST", body: new URLSearchParams(form) });
    }
    return page.text();
}

function signIn(decision: string): Promise<string> {
    return new Promise((resolve, reject) => {
        vi.spyOn(env, "openExternal").mockImplementation(async (uri) => {
            browse(uri.toString(), [account, { decision }]).then(resolve, reject);
            return true;
        });
        commands.executeCommand("gropius.signIn").catch(reject);
    });
}

it("signs in after the login and the consent", async () => {
    expect(await signIn("approve")).toContain("You can go back to VS Code");
    await vi.waitFor(() => expect(session.user?.username).toBe(account.username));
});

it("ends if the user rejects it", async () => {
    const showError = vi.spyOn(window, "showErrorMessage");
    expect(await signIn("reject")).toContain("Gropius did not sign you in");
    await vi.waitFor(() => expect(showError).toHaveBeenCalledWith("The sign-in was rejected in the browser"));
    expect(session.user).toBeUndefined();
});
