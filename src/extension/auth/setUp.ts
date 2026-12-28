import * as vscode from "vscode";
import { checkClient, checkServer, REDIRECT_URI } from "./oauth";
import { isInsecure, normalizeUrl } from "./server";

const TITLE = "Set Up Gropius";

/** Asks for the server and the client and writes them to the settings. @returns false if the user cancelled */
export async function setUpServer(): Promise<boolean> {
    const settings = vscode.workspace.getConfiguration("gropius");
    const url = await ask(
        {
            title: `${TITLE} (1/2)`,
            prompt: "Address of the Gropius server",
            placeHolder: "https://gropius.example.org",
            value: settings.get<string>("url"),
            validateInput: validateUrl
        },
        (value) => checkServer(normalizeUrl(value))
    );
    if (!url) {
        return false;
    }
    const clientId = await ask(
        {
            title: `${TITLE} (2/2)`,
            prompt: `Client ID for VS Code. An administrator creates the client in Gropius at Admin → OAuth2, with the scope "backend", the redirect URL ${REDIRECT_URI} and no secret.`,
            value: settings.get<string>("clientId"),
            validateInput: (value) => (value.trim() ? undefined : "Ask an administrator of the server for the ID")
        },
        async (value) => {
            const id = value.trim();
            await checkClient({ url, clientId: id });
            return id;
        }
    );
    if (!clientId) {
        return false;
    }
    await update(settings, "url", url);
    await update(settings, "clientId", clientId);
    return true;
}

/** Asks again until the check succeeds. @returns undefined if the user cancelled */
async function ask(
    options: vscode.InputBoxOptions,
    check: (value: string) => Promise<string>
): Promise<string | undefined> {
    let { value } = options;
    for (;;) {
        value = await vscode.window.showInputBox({ ...options, value, ignoreFocusOut: true });
        if (value === undefined) {
            return undefined;
        }
        const input = value;
        try {
            return await vscode.window.withProgress(
                { location: vscode.ProgressLocation.Notification, title: "Checking the Gropius server…" },
                () => check(input)
            );
        } catch (error) {
            const retry = "Change Input";
            const message = error instanceof Error ? error.message : String(error);
            if ((await vscode.window.showErrorMessage(message, retry)) !== retry) {
                return undefined;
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
        return (error as Error).message;
    }
}

/** A value of the workspace would hide the one of the user, so it is changed where it is set */
async function update(settings: vscode.WorkspaceConfiguration, key: string, value: string): Promise<void> {
    const isSetInWorkspace = vscode.workspace.isTrusted && settings.inspect(key)?.workspaceValue !== undefined;
    const target = isSetInWorkspace ? vscode.ConfigurationTarget.Workspace : vscode.ConfigurationTarget.Global;
    await settings.update(key, value, target);
}
