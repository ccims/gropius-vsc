import * as vscode from "vscode";
import type { ComponentMapping, Services } from "../services";

export function registerMapping(
    _context: vscode.ExtensionContext,
    _services: Pick<Services, "log" | "session" | "api">
): ComponentMapping {
    return {
        components: [],
        onDidChange: new vscode.EventEmitter<void>().event,
        forUri: () => undefined,
        refresh: async () => undefined
    };
}
