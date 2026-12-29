import * as vscode from "vscode";
import { openUrl } from "../webAddresses";
import { waitForApproval } from "./deviceFlow";
import { LoopbackServer } from "./loopbackServer";
import { checkClient, createAuthorizationRequest, exchangeCode, OAuthError, requestDeviceCode } from "./oauth";
import type { Tokens } from "./oauth";
import { isInsecure, isLoopback } from "./server";
import type { ServerSession } from "./serverSession";

/** The login service forgets an attempt after this time, too */
const TIMEOUT_MS = 10 * 60_000;
// Not in the manifest, only used as links in the notification
const USE_CODE_COMMAND = "gropius.signInWithCode";
const OPEN_PAGE_COMMAND = "gropius.openSignInPage";

type Report = (message: string) => void;

/**
 * Signs in on the pages of the Gropius server in the browser; the credentials are only ever entered there. The browser
 * leads back to a port of this computer, or if it cannot reach it, the user enters a code in the browser.
 *
 * Nothing happens if the user cancels or the attempt is replaced by another one.
 */
export async function signIn(session: ServerSession, replaced: vscode.CancellationToken): Promise<void> {
    const { url } = session;
    if (isInsecure(url) && !(await confirmInsecure(url))) {
        return;
    }
    await vscode.window.withProgress(
        { location: vscode.ProgressLocation.Notification, title: "Gropius", cancellable: true },
        async (progress, cancelled) => {
            const report: Report = (message) => progress.report({ message });
            const abort = new AbortController();
            const listeners = [cancelled, replaced].map((token) => token.onCancellationRequested(() => abort.abort()));
            if (replaced.isCancellationRequested) {
                abort.abort();
            }
            try {
                report("Signing in…");
                const tokens = await requestTokens(url, report, abort.signal);
                abort.signal.throwIfAborted();
                report("Signing in…");
                await session.signIn(tokens);
            } catch (error) {
                if (!abort.signal.aborted) {
                    throw error;
                }
            } finally {
                vscode.Disposable.from(...listeners).dispose();
            }
        }
    );
}

async function requestTokens(url: string, report: Report, signal: AbortSignal): Promise<Tokens> {
    await checkClient(url);
    signal.throwIfAborted();
    // VS Code in the browser may run on another computer, where the browser cannot reach a port of this one
    const isDesktop = vscode.env.uiKind === vscode.UIKind.Desktop;
    const tokens = isDesktop ? await signInWithReturn(url, report, signal) : undefined;
    return tokens ?? signInWithCode(url, report, signal);
}

/** @returns undefined if the browser cannot return to VS Code or the user prefers a code */
async function signInWithReturn(url: string, report: Report, signal: AbortSignal): Promise<Tokens | undefined> {
    const server = await LoopbackServer.start().catch(() => undefined);
    if (!server) {
        return undefined;
    }
    const listeners: vscode.Disposable[] = [server];
    const ended = new Promise<never>((_resolve, reject) => {
        const onAbort = () => reject(signal.reason);
        signal.addEventListener("abort", onAbort);
        if (signal.aborted) {
            onAbort();
        }
        const timeout = setTimeout(() => reject(new Error("The sign-in took too long. Start it again")), TIMEOUT_MS);
        listeners.push(
            new vscode.Disposable(() => {
                clearTimeout(timeout);
                signal.removeEventListener("abort", onAbort);
            })
        );
    });
    try {
        const redirectUri = await Promise.race([server.redirectUri(), ended]);
        if (redirectUri === undefined) {
            return undefined;
        }
        const request = createAuthorizationRequest(url, redirectUri, server.state);
        const useCode = new Promise<undefined>((resolve) => {
            listeners.push(vscode.commands.registerCommand(USE_CODE_COMMAND, () => resolve(undefined)));
        });
        report(
            `Sign in at ${new URL(url).host} in the browser. If VS Code does not notice it, [use a code instead](command:${USE_CODE_COMMAND}).`
        );
        const answered = Promise.race([server.answer, useCode, ended]);
        // the answer counts even while VS Code still asks if it may open the browser
        await Promise.race([openUrl(request.url), answered]);
        const answer = await answered;
        if (answer instanceof OAuthError) {
            throw answer.code === "access_denied" ? new Error("The sign-in was rejected in the browser") : answer;
        }
        return answer === undefined ? undefined : await exchangeCode(url, answer, request);
    } finally {
        vscode.Disposable.from(...listeners).dispose();
    }
}

async function signInWithCode(url: string, report: Report, signal: AbortSignal): Promise<Tokens> {
    const device = await requestDeviceCode(url);
    const page = `${url}/auth/flow/device`;
    const command = vscode.commands.registerCommand(OPEN_PAGE_COMMAND, async () => {
        await vscode.env.clipboard.writeText(device.userCode);
        await openUrl(`${page}?user_code=${encodeURIComponent(device.userCode)}`);
    });
    const hint = isLoopback(url) ? " The browser has to run where this address is available." : "";
    try {
        report(
            `Enter the code ${device.userCode} at ${page}, on any device.${hint} [Copy Code and Open Browser](command:${OPEN_PAGE_COMMAND})`
        );
        return await waitForApproval(url, device, signal);
    } finally {
        command.dispose();
    }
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
