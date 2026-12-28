import path from "node:path";
import * as vscode from "vscode";
import { registerCommand } from "../command";
import type { GropiusUserInfo, Session } from "../services";
import { BrowserReturn } from "./browserReturn";
import { normalizeUrl } from "./server";
import { ServerSession } from "./serverSession";
import { SessionStore } from "./sessionStore";
import { setUpServer } from "./setUp";
import { signIn } from "./signIn";

export function registerSession(context: vscode.ExtensionContext, log: vscode.LogOutputChannel): Session {
    const session = new ConfiguredSession(context, log);
    context.subscriptions.push(
        session,
        vscode.window.registerUriHandler(session.browserReturn),
        registerCommand(log, "gropius.setUp", () => session.setUp()),
        registerCommand(log, "gropius.signIn", () => session.signIn()),
        registerCommand(log, "gropius.signOut", () => session.signOut())
    );
    return session;
}

/** The session of the server in the settings */
class ConfiguredSession implements Session, vscode.Disposable {
    private current: ServerSession | undefined;
    private signingIn: Promise<void> = Promise.resolve();
    private attempt: vscode.CancellationTokenSource | undefined;
    private readonly changed = new vscode.EventEmitter<void>();
    readonly onDidChange = this.changed.event;
    readonly browserReturn = new BrowserReturn(() => this.missedReturn());
    private readonly configurationListener: vscode.Disposable;

    constructor(
        private readonly context: vscode.ExtensionContext,
        private readonly log: vscode.LogOutputChannel
    ) {
        this.readSettings();
        this.configurationListener = vscode.workspace.onDidChangeConfiguration((event) => {
            if (event.affectsConfiguration("gropius.url")) {
                this.readSettings();
            }
        });
    }

    get url(): string | undefined {
        return this.current?.url;
    }

    get user(): GropiusUserInfo | undefined {
        return this.current?.user;
    }

    async accessToken(interactive: boolean): Promise<string | undefined> {
        const token = await this.current?.accessToken();
        if (token || !interactive) {
            return token;
        }
        await this.signIn();
        return this.current?.accessToken();
    }

    invalidate(token: string): void {
        this.current?.invalidate(token);
    }

    async setUp(): Promise<void> {
        if (!(await setUpServer())) {
            return;
        }
        // the event for the new settings may come later
        this.readSettings();
        // waits until the stored session is loaded
        if (!(await this.current?.accessToken())) {
            await this.offerSignIn("Gropius is set up.");
        }
    }

    async signIn(): Promise<void> {
        const { current } = this;
        if (!current) {
            return this.setUp();
        }
        // whoever starts again has probably closed the page in the browser
        this.attempt?.cancel();
        const attempt = new vscode.CancellationTokenSource();
        this.attempt = attempt;
        const start = () => signIn(current, this.browserReturn, attempt.token);
        this.signingIn = this.signingIn.then(start, start);
        return this.signingIn;
    }

    async signOut(): Promise<void> {
        await this.current?.signOut();
        void vscode.window.showInformationMessage(
            "Signed out of Gropius. To sign in as somebody else, log out in the browser, too."
        );
    }

    dispose(): void {
        this.attempt?.cancel();
        this.configurationListener.dispose();
        this.current?.dispose();
        this.changed.dispose();
    }

    private readSettings(): void {
        const url = this.configuredUrl();
        if (this.current && url === this.current.url) {
            return;
        }
        this.attempt?.cancel();
        this.current?.dispose();
        this.current = url === undefined ? undefined : this.createSession(url);
        this.update();
    }

    private configuredUrl(): string | undefined {
        const url = vscode.workspace.getConfiguration("gropius").get<string>("url")?.trim();
        if (!url) {
            return undefined;
        }
        try {
            return normalizeUrl(url);
        } catch (error) {
            const change = "Set Up";
            void vscode.window
                .showWarningMessage(`The setting gropius.url is wrong: ${(error as Error).message}`, change)
                .then((answer) => answer && vscode.commands.executeCommand("gropius.setUp"));
            return undefined;
        }
    }

    private createSession(url: string): ServerSession {
        const folder = path.join(this.context.globalStorageUri.fsPath, "sessions");
        const session = new ServerSession(url, new SessionStore(url, this.context.secrets, folder), this.log);
        session.onDidChange(() => this.update());
        session.onDidEnd(() => void this.offerSignIn("Your Gropius session has expired."));
        return session;
    }

    private update(): void {
        void vscode.commands.executeCommand("setContext", "gropius.configured", this.current !== undefined);
        void vscode.commands.executeCommand("setContext", "gropius.signedIn", this.user !== undefined);
        this.changed.fire();
    }

    /** The browser came back, but nobody waits for it any more, for example because the window was reloaded */
    private missedReturn(): void {
        this.log.warn("The browser came back from a sign-in that is not running");
        if (this.current && !this.user) {
            void this.offerSignIn("This sign-in to Gropius has ended. Start it again.");
        }
    }

    private async offerSignIn(message: string): Promise<void> {
        const signIn = "Sign In";
        if ((await vscode.window.showInformationMessage(message, signIn)) === signIn) {
            await vscode.commands.executeCommand("gropius.signIn");
        }
    }
}
