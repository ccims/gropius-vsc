/**
 * Typed calls between the extension and its webviews.
 *
 * The extension implements an interface of async functions (see the `*Api.ts` files next to this one), a webview calls
 * them through a proxy. In the other direction there are only events, which nobody answers.
 */

/** The functions a webview can call. All of them are async and all values have to survive a structured clone. */
export type Api<T> = { [K in keyof T]: (...args: never[]) => Promise<unknown> };

export type WebviewMessage = { kind: "ready" } | { kind: "call"; id: number; method: string; args: unknown[] };

export type ExtensionMessage =
    | { kind: "result"; id: number; value: unknown }
    | { kind: "error"; id: number; message: string }
    | { kind: "event"; name: string; value: unknown };

/** The events of every webview, each view adds its own */
export interface CommonEvents {
    /** An issue was changed, by any view or by a command. Views that show it load it again. */
    issueChanged: { issueId: string | undefined };
}

export function errorMessage(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}
