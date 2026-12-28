import { onScopeDispose } from "vue";
import type { Api, CommonEvents, ExtensionMessage, WebviewMessage } from "../shared/rpc";

declare function acquireVsCodeApi(): {
    postMessage(message: WebviewMessage): void;
    getState(): unknown;
    setState(state: unknown): void;
};

export interface ExtensionClient<T, Events extends object> {
    /** Calls the extension. A failed call is rejected with the message of the extension. */
    api: T;
    /** Has to be called in the setup of a component, stops with it */
    on<K extends keyof (Events & CommonEvents)>(name: K, listener: (value: (Events & CommonEvents)[K]) => void): void;
    /** To call once all listeners are registered: the extension sends the events that waited for the webview */
    ready(): void;
    /** What the view keeps while it is hidden */
    state: { get<S>(): S | undefined; set(value: unknown): void };
}

export function connect<T extends Api<T>, Events extends object>(): ExtensionClient<T, Events> {
    const vscode = acquireVsCodeApi();
    const calls = new Map<number, { resolve(value: unknown): void; reject(error: Error): void }>();
    const listeners = new Map<PropertyKey, Set<(value: never) => void>>();
    let lastId = 0;

    window.addEventListener("message", ({ data }: MessageEvent<ExtensionMessage>) => {
        if (data.kind === "event") {
            listeners.get(data.name)?.forEach((listener) => listener(data.value as never));
            return;
        }
        const call = calls.get(data.id);
        calls.delete(data.id);
        if (data.kind === "result") {
            call?.resolve(data.value);
        } else {
            call?.reject(new Error(data.message));
        }
    });

    return {
        api: new Proxy({} as T, {
            get:
                (_target, method: string) =>
                (...args: unknown[]) =>
                    new Promise((resolve, reject) => {
                        const id = ++lastId;
                        calls.set(id, { resolve, reject });
                        // reactive proxies cannot be cloned
                        vscode.postMessage({ kind: "call", id, method, args: JSON.parse(JSON.stringify(args)) });
                    })
        }),
        on(name, listener) {
            const registered = listeners.get(name) ?? new Set();
            listeners.set(name, registered.add(listener));
            onScopeDispose(() => registered.delete(listener));
        },
        ready: () => vscode.postMessage({ kind: "ready" }),
        state: {
            get: <S>() => vscode.getState() as S | undefined,
            set: (value) => vscode.setState(JSON.parse(JSON.stringify(value)))
        }
    };
}
