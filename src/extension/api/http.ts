import * as vscode from "vscode";
import { isLoopback } from "../auth/server";

/** There was no answer from the server. This says nothing about the session. */
export class ConnectionError extends Error {}

const TIMEOUT_MS = 60_000;

/** `fetch` with a time limit and messages that can be shown to the user */
export async function request(url: string, init: RequestInit = {}): Promise<Response> {
    const timeout = AbortSignal.timeout(TIMEOUT_MS);
    const signal = init.signal ? AbortSignal.any([init.signal, timeout]) : timeout;
    try {
        return await fetch(url, { ...init, signal });
    } catch (error) {
        throw readable(error, url, init.signal);
    }
}

/** Reads the body as JSON; undefined if it is something else, for example the page of a proxy */
export async function readJson(response: Response): Promise<unknown> {
    let text: string;
    try {
        text = await response.text();
    } catch (error) {
        throw readable(error, response.url);
    }
    try {
        return JSON.parse(text);
    } catch {
        return undefined;
    }
}

export function isObject(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null;
}

function readable(error: unknown, url: string, signal?: AbortSignal | null): unknown {
    if (signal?.aborted) {
        return error;
    }
    const { origin } = new URL(url);
    if (error instanceof Error && error.name === "TimeoutError") {
        return new ConnectionError(`${origin} did not answer in time`, { cause: error });
    }
    return new ConnectionError(`There is no connection to ${origin} (${reason(error)})${hint(origin)}`, {
        cause: error
    });
}

/** The extension runs where the files are, so in a remote window not on the computer in front of the user */
function hint(origin: string): string {
    const isRemote = vscode.env.remoteName !== undefined || vscode.env.uiKind === vscode.UIKind.Web;
    return isRemote && isLoopback(origin)
        ? `. In this window, ${new URL(origin).hostname} is the remote computer the extension runs on`
        : "";
}

/** `fetch` hides the reason in the cause */
function reason(error: unknown): string {
    const cause = error instanceof Error && error.cause ? error.cause : error;
    if (isObject(cause)) {
        return String(cause.code || cause.message);
    }
    return String(cause);
}
