import * as vscode from "vscode";
import { CurrentUserDocument } from "../../gql/graphql";
import { postGraphQL } from "../api/graphql";
import type { GropiusUserInfo } from "../services";
import { exchangeCode, OAuthError, refreshTokens } from "./oauth";
import type { Tokens } from "./oauth";
import type { Server } from "./server";
import type { SessionStore } from "./sessionStore";

/** An access token is not used in the last seconds before it expires, as a request takes some time */
const EXPIRY_MARGIN_MS = 30_000;

/** The session of one server. The stored session decides who is signed in, so all windows agree about it. */
export class ServerSession implements vscode.Disposable {
    user: GropiusUserInfo | undefined;
    private access: Tokens | undefined;
    private refreshing: Promise<string | undefined> | undefined;
    private loading: Promise<void>;
    private watcher: vscode.Disposable | undefined;
    private disposed = false;
    private readonly changed = new vscode.EventEmitter<void>();
    readonly onDidChange = this.changed.event;
    private readonly ended = new vscode.EventEmitter<void>();
    /** The login service ended the session. Only fired in the window that noticed it. */
    readonly onDidEnd = this.ended.event;

    constructor(
        readonly server: Server,
        private readonly store: SessionStore,
        private readonly log: vscode.LogOutputChannel
    ) {
        this.loading = this.load();
        void this.watch();
    }

    async accessToken(): Promise<string | undefined> {
        await this.loading;
        if (!this.user) {
            return undefined;
        }
        if (this.access && Date.now() < this.access.expiresAt - EXPIRY_MARGIN_MS) {
            return this.access.accessToken;
        }
        this.refreshing ??= this.refresh().finally(() => (this.refreshing = undefined));
        return this.refreshing;
    }

    invalidate(token: string): void {
        if (this.access?.accessToken === token) {
            this.access = undefined;
        }
    }

    async signIn(code: string, codeVerifier: string): Promise<void> {
        const tokens = await exchangeCode(this.server, code, codeVerifier);
        const { currentUser } = await postGraphQL(this.server.url, tokens.accessToken, CurrentUserDocument);
        if (!currentUser) {
            throw new Error("The Gropius server does not know this user");
        }
        const { id, username, displayName } = currentUser;
        await this.store.exclusive(() =>
            this.store.write({ refreshToken: tokens.refreshToken, user: { id, username, displayName } })
        );
        this.access = tokens;
        await this.reload();
    }

    async signOut(): Promise<void> {
        await this.store.delete();
        await this.reload();
    }

    dispose(): void {
        this.disposed = true;
        this.watcher?.dispose();
        this.changed.dispose();
        this.ended.dispose();
    }

    private async refresh(): Promise<string | undefined> {
        return this.store.exclusive(async () => {
            // read again, as another window may have used up the token before
            const session = await this.store.read();
            if (!session) {
                await this.reload();
                return undefined;
            }
            let tokens: Tokens;
            try {
                tokens = await refreshTokens(this.server, session.refreshToken);
            } catch (error) {
                if (error instanceof OAuthError) {
                    this.log.warn(`The session ended: ${error.message}`);
                    await this.signOut();
                    this.ended.fire();
                    return undefined;
                }
                throw error;
            }
            // the user may have signed out in the meantime
            if (!(await this.store.read())) {
                return undefined;
            }
            await this.store.write({ ...session, refreshToken: tokens.refreshToken });
            this.access = tokens;
            return tokens.accessToken;
        });
    }

    private reload(): Promise<void> {
        this.loading = this.loading.then(() => this.load());
        return this.loading;
    }

    private async load(): Promise<void> {
        let user: GropiusUserInfo | undefined;
        try {
            user = (await this.store.read())?.user;
        } catch (error) {
            this.log.error(`The stored session cannot be read: ${error}`);
        }
        if (user?.id !== this.user?.id) {
            // signIn() already set the token of a user who was not known before
            if (!user || this.user) {
                this.access = undefined;
            }
            this.user = user;
            this.changed.fire();
        }
    }

    private async watch(): Promise<void> {
        const onError = (error: unknown) => this.log.warn(`Other windows are not noticed: ${error}`);
        try {
            const watcher = await this.store.watch(() => void this.reload(), onError);
            if (this.disposed) {
                watcher.dispose();
            } else {
                this.watcher = watcher;
            }
        } catch (error) {
            onError(error);
        }
    }
}
