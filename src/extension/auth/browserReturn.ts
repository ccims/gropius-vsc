import * as vscode from "vscode";
import { OAuthError } from "./oauth";

const EXTENSION_ID = "ccims.gropius-vsc";

/** The same as in the login service (`vscodeReturn.ts`): it only sends the browser to the computer of the user */
const EDITOR_SCHEMES = /^(vscode|vscodium)(-insiders)?:$|^(code-oss|cursor|windsurf):$/;
const LOCAL_HOSTS = ["localhost", "127.0.0.1", "[::1]"];

/** Receives the browser at the end of the sign-in, through the links VS Code opens itself */
export class BrowserReturn implements vscode.UriHandler {
    private readonly attempts = new Map<string, (answer: string | OAuthError) => void>();

    /** @param onForeign called for an answer nobody waits for, for example because the window was reloaded */
    constructor(private readonly onForeign: () => void) {}

    /** @returns the address that leads back to this window, undefined if the login service would not use it */
    async address(): Promise<string | undefined> {
        const uri = vscode.Uri.parse(`${vscode.env.uriScheme}://${EXTENSION_ID}/signed-in`);
        // without `true`, the characters that separate the parameters would be encoded
        const address = await vscode.env.asExternalUri(uri).then(
            (external) => external.toString(true),
            () => undefined
        );
        return address && isOnComputerOfUser(address) ? address : undefined;
    }

    /** @param onAnswer gets the authorization code or the error of the login service */
    expect(state: string, onAnswer: (answer: string | OAuthError) => void): vscode.Disposable {
        this.attempts.set(state, onAnswer);
        return new vscode.Disposable(() => this.attempts.delete(state));
    }

    handleUri(uri: vscode.Uri): void {
        const parameters = new URLSearchParams(uri.query);
        const onAnswer = this.attempts.get(parameters.get("state") ?? "");
        const code = parameters.get("code");
        const error = parameters.get("error");
        if (onAnswer && (code || error)) {
            onAnswer(code || new OAuthError(error!, parameters.get("error_description") ?? undefined));
        } else {
            this.onForeign();
        }
    }
}

export function isOnComputerOfUser(address: string): boolean {
    const { protocol, host, hostname } = new URL(address);
    return EDITOR_SCHEMES.test(protocol) ? host === EXTENSION_ID : LOCAL_HOSTS.includes(hostname);
}
