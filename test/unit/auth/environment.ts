import type * as vscode from "vscode";
import { EventEmitter } from "../vscode";

/** Like in the browser, where every window has its own copy that is only loaded once, if `values` is not shared */
export function fakeSecrets(values: Map<string, string> = new Map()): vscode.SecretStorage {
    const changed = new EventEmitter<vscode.SecretStorageChangeEvent>();
    return {
        get: async (key) => values.get(key),
        keys: async () => [...values.keys()],
        store: async (key, value) => {
            values.set(key, value);
            changed.fire({ key });
        },
        delete: async (key) => {
            values.delete(key);
            changed.fire({ key });
        },
        onDidChange: changed.event
    } as vscode.SecretStorage;
}

export const silentLog = {
    info: () => undefined,
    warn: () => undefined,
    error: () => undefined
} as unknown as vscode.LogOutputChannel;
