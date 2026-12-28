import * as vscode from "vscode";
import type { Session } from "../services";

export function registerSession(_context: vscode.ExtensionContext, _log: vscode.LogOutputChannel): Session {
    return {
        url: undefined,
        user: undefined,
        onDidChange: new vscode.EventEmitter<void>().event,
        accessToken: async () => undefined,
        invalidate: () => undefined
    };
}
