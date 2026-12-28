import * as vscode from "vscode";
import { errorMessage } from "../shared/rpc";

/** Registers a command that shows the user why it failed */
export function registerCommand<Args extends unknown[]>(
    log: vscode.LogOutputChannel,
    name: string,
    run: (...args: Args) => Thenable<unknown>
): vscode.Disposable {
    return vscode.commands.registerCommand(name, async (...args: Args) => {
        try {
            await run(...args);
        } catch (error) {
            log.error(name, error);
            void vscode.window.showErrorMessage(errorMessage(error));
        }
    });
}
