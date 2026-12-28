import { createCipheriv, createDecipheriv, createHmac, randomBytes, randomUUID } from "node:crypto";
import { watch } from "node:fs";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Disposable, SecretStorage } from "vscode";
import type { GropiusUserInfo } from "../services";
import { withFileLock } from "./fileLock";
import type { Server } from "./server";

export interface StoredSession {
    refreshToken: string;
    user: GropiusUserInfo;
}

const KEY_SECRET = "gropius.sessionKey";
const IV_BYTES = 12;
const TAG_BYTES = 16;

/**
 * The session of one server, shared by all windows.
 *
 * Every refresh replaces the refresh token, and using an old one ends the session. The secret storage cannot share such a
 * value: other windows see a change late, and in the browser (`code serve-web`) only after a reload. So it only has a key
 * that stays the same, and the session is in a file encrypted with it, which is always up to date and can be locked.
 */
export class SessionStore {
    private readonly id: string;

    constructor(
        server: Server,
        private readonly secrets: SecretStorage,
        private readonly folder: string
    ) {
        this.id = JSON.stringify([server.url, server.clientId]);
    }

    async read(): Promise<StoredSession | undefined> {
        const key = await this.key();
        if (!key) {
            return undefined;
        }
        let content: Buffer;
        try {
            content = await readFile(this.file(key));
        } catch (error) {
            if ((error as NodeJS.ErrnoException).code === "ENOENT") {
                return undefined;
            }
            throw error;
        }
        return this.decrypt(key, content);
    }

    async write(session: StoredSession): Promise<void> {
        const key = (await this.key()) ?? (await this.createKey());
        await this.createFolder();
        const file = this.file(key);
        // renamed, so that no window reads a file that is only partly written
        const temporary = `${file}.${randomUUID()}`;
        await writeFile(temporary, this.encrypt(key, session), { mode: 0o600 });
        await rename(temporary, file);
    }

    async delete(): Promise<void> {
        const key = await this.key();
        if (key) {
            await rm(this.file(key), { force: true });
        }
    }

    /** Runs the action while no other window changes the session */
    async exclusive<T>(action: () => Promise<T>): Promise<T> {
        await this.createFolder();
        const key = (await this.key()) ?? (await this.createKey());
        return withFileLock(`${this.file(key)}.lock`, action);
    }

    /** Calls the listener after changes, also by other windows */
    async watch(listener: () => void, onError: (error: unknown) => void): Promise<Disposable> {
        await this.createFolder();
        const watcher = watch(this.folder, (_event, name) => {
            if (!name?.endsWith(".lock")) {
                listener();
            }
        });
        watcher.on("error", onError);
        const secret = this.secrets.onDidChange((event) => {
            if (event.key === KEY_SECRET) {
                listener();
            }
        });
        return {
            dispose: () => {
                watcher.close();
                secret.dispose();
            }
        };
    }

    private async key(): Promise<Buffer | undefined> {
        const key = await this.secrets.get(KEY_SECRET);
        return key ? Buffer.from(key, "base64") : undefined;
    }

    private async createKey(): Promise<Buffer> {
        const key = randomBytes(32);
        await this.secrets.store(KEY_SECRET, key.toString("base64"));
        return key;
    }

    private async createFolder(): Promise<void> {
        await mkdir(this.folder, { recursive: true, mode: 0o700 });
    }

    /** The name depends on the key, so windows that do not share the secret storage do not share a session either */
    private file(key: Buffer): string {
        const name = createHmac("sha256", key).update(this.id).digest("hex").slice(0, 32);
        return path.join(this.folder, name);
    }

    private encrypt(key: Buffer, session: StoredSession): Buffer {
        const iv = randomBytes(IV_BYTES);
        const cipher = createCipheriv("aes-256-gcm", key, iv).setAAD(Buffer.from(this.id));
        const content = Buffer.concat([cipher.update(JSON.stringify(session), "utf8"), cipher.final()]);
        return Buffer.concat([iv, cipher.getAuthTag(), content]);
    }

    /** @returns undefined if the file is damaged, which is the same as not being signed in */
    private decrypt(key: Buffer, content: Buffer): StoredSession | undefined {
        try {
            const decipher = createDecipheriv("aes-256-gcm", key, content.subarray(0, IV_BYTES), {
                authTagLength: TAG_BYTES
            });
            decipher.setAAD(Buffer.from(this.id));
            decipher.setAuthTag(content.subarray(IV_BYTES, IV_BYTES + TAG_BYTES));
            const text = decipher.update(content.subarray(IV_BYTES + TAG_BYTES), undefined, "utf8");
            return JSON.parse(text + decipher.final("utf8")) as StoredSession;
        } catch {
            return undefined;
        }
    }
}
