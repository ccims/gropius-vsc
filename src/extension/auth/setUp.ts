import * as vscode from "vscode";
import { errorMessage } from "../../shared/rpc";
import { checkServer } from "./oauth";
import { isInsecure, normalizeUrl } from "./server";

/** Asks for the server until it answers and writes it to the settings. @returns false if the user cancelled */
export async function setUpServer(): Promise<boolean> {
    const settings = vscode.workspace.getConfiguration("gropius");
    let value = settings.get<string>("url");
    for (;;) {
        value = await vscode.window.showInputBox({
            title: "Set Up Gropius",
            prompt: "Address of the Gropius server, as in the browser",
            placeHolder: "https://gropius.example.org",
            value,
            ignoreFocusOut: true,
            validateInput: validateUrl
        });
        if (value === undefined) {
            return false;
        }
        const input = value;
        try {
            const url = await vscode.window.withProgress(
                { location: vscode.ProgressLocation.Notification, title: "Checking the Gropius server…" },
                () => checkServer(normalizeUrl(input))
            );
            await settings.update("url", url, vscode.ConfigurationTarget.Global);
            return true;
        } catch (error) {
            const retry = "Change Address";
            if ((await vscode.window.showErrorMessage(errorMessage(error), retry)) !== retry) {
                return false;
            }
        }
    }
}

function validateUrl(value: string): string | vscode.InputBoxValidationMessage | undefined {
    try {
        if (isInsecure(normalizeUrl(value))) {
            return {
                message: "Without https, others in the network can read your password",
                severity: vscode.InputBoxValidationSeverity.Warning
            };
        }
        return undefined;
    } catch (error) {
        return errorMessage(error);
    }
}
