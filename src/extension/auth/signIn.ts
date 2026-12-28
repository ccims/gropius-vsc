import * as vscode from "vscode";
import { openUrl } from "../webAddresses";
import { CallbackServer, readCallback } from "./callback";
import { CALLBACK_PORT, checkClient, createAuthorizationRequest, OAuthError, REDIRECT_URI } from "./oauth";
import { isInsecure } from "./server";
import type { ServerSession } from "./serverSession";

/** The login service forgets an attempt after this time, too */
const TIMEOUT_MS = 10 * 60_000;
/** Not in the manifest, only used as link in the notification */
const PASTE_COMMAND = "gropius.pasteSignInAddress";

/** Signs in with the browser. Nothing happens if the user cancels or the attempt is replaced by another one. */
export async function signInWithBrowser(
    session: ServerSession,
    replaced: vscode.CancellationToken,
    log: vscode.LogOutputChannel
): Promise<void> {
    const { server } = session;
    if (isInsecure(server.url) && !(await confirmInsecure(server.url))) {
        return;
    }
    await vscode.window.withProgress(
        { location: vscode.ProgressLocation.Notification, title: "Gropius", cancellable: true },
        async (progress, cancellation) => {
            progress.report({ message: "Signing in…" });
            await checkClient(server);
            const request = createAuthorizationRequest(server);
            const code = await waitForCode(request.state, [cancellation, replaced], log, async (reachable) => {
                progress.report({ message: waitingMessage(reachable) });
                await openBrowser(request.url, log);
            });
            if (code) {
                progress.report({ message: "Signing in…" });
                await session.signIn(code, request.codeVerifier);
            }
        }
    );
}

function waitingMessage(reachable: boolean): string {
    const link = `(command:${PASTE_COMMAND})`;
    return reachable
        ? `Sign in in the browser. If it cannot open the last page, [paste its address]${link}.`
        : `Sign in in the browser, then [paste the address]${link} of the last page. It cannot be opened, as port ${CALLBACK_PORT} is in use.`;
}

/**
 * @param start called when the code can be received; its argument tells if the browser can bring it by itself
 * @returns undefined if the user cancelled
 */
async function waitForCode(
    state: string,
    cancellations: vscode.CancellationToken[],
    log: vscode.LogOutputChannel,
    start: (reachable: boolean) => Promise<void>
): Promise<string | undefined> {
    let resolve: (code: string | undefined) => void;
    let reject: (error: Error) => void;
    const result = new Promise<string | undefined>((...functions) => ([resolve, reject] = functions));
    const finish = (value: string | OAuthError) => (value instanceof OAuthError ? reject(value) : resolve(value));
    const input = new vscode.CancellationTokenSource();
    const timeout = setTimeout(() => reject(new Error("The sign-in took too long. Start it again")), TIMEOUT_MS);
    const disposables: vscode.Disposable[] = [
        input,
        ...cancellations.map((token) => token.onCancellationRequested(() => resolve(undefined))),
        vscode.commands.registerCommand(PASTE_COMMAND, () => pasteAddress(state, input.token, finish))
    ];
    try {
        if (cancellations.some((token) => token.isCancellationRequested)) {
            return undefined;
        }
        const callback = await CallbackServer.start(state, finish).catch((error: unknown) => {
            log.warn(`The browser cannot be received: ${error}`);
            return undefined;
        });
        if (callback) {
            disposables.push(callback);
        }
        // a failure or the cancellation counts even while the browser is being opened
        await Promise.race([start(callback !== undefined), result]);
        return await result;
    } finally {
        clearTimeout(timeout);
        input.cancel();
        disposables.forEach((disposable) => disposable.dispose());
    }
}

async function pasteAddress(
    state: string,
    token: vscode.CancellationToken,
    finish: (result: string | OAuthError) => void
): Promise<void> {
    const read = (address: string): string | OAuthError => {
        try {
            return readCallback(address.trim(), state);
        } catch (error) {
            if (error instanceof OAuthError) {
                return error;
            }
            throw error;
        }
    };
    const address = await vscode.window.showInputBox(
        {
            title: "Sign in to Gropius",
            prompt: "Address of the page at which the browser ended",
            placeHolder: `${REDIRECT_URI}?code=…`,
            ignoreFocusOut: true,
            validateInput: (value) => {
                try {
                    read(value);
                    return undefined;
                } catch (error) {
                    return (error as Error).message;
                }
            }
        },
        token
    );
    if (address) {
        finish(read(address));
    }
}

async function openBrowser(url: string, log: vscode.LogOutputChannel): Promise<void> {
    if (vscode.env.remoteName && vscode.env.uiKind === vscode.UIKind.Desktop) {
        // forwards the port of the remote machine to this one, so that the browser reaches the callback
        const callback = vscode.Uri.parse(new URL(REDIRECT_URI).origin);
        await vscode.env.asExternalUri(callback).then(undefined, (error) => log.warn(`No port forwarding: ${error}`));
    }
    await openUrl(url);
}

async function confirmInsecure(url: string): Promise<boolean> {
    const proceed = "Sign In Anyway";
    const answer = await vscode.window.showWarningMessage(
        `The connection to ${url} is not encrypted.`,
        { modal: true, detail: "Others in the network can read your password and use your account." },
        proceed
    );
    return answer === proceed;
}
