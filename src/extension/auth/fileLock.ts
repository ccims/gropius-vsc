import { open, rm, stat, utimes } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";

const HEARTBEAT_MS = 2_000;
/** A lock without a sign of life for this time was left behind by a process that crashed */
const ABANDONED_MS = 15_000;
const RETRY_MS = 50;
const MAX_WAIT_MS = 90_000;

/** Runs the action while no other process (window) of this computer runs one with the same lock file */
export async function withFileLock<T>(file: string, action: () => Promise<T>): Promise<T> {
    const deadline = Date.now() + MAX_WAIT_MS;
    while (!(await tryLock(file))) {
        if (Date.now() > deadline) {
            throw new Error("Another window of VS Code is still using the sign-in. Try again");
        }
        await sleep(RETRY_MS);
    }
    const heartbeat = setInterval(() => {
        const now = new Date();
        utimes(file, now, now).catch(() => undefined);
    }, HEARTBEAT_MS);
    try {
        return await action();
    } finally {
        clearInterval(heartbeat);
        await rm(file, { force: true });
    }
}

async function tryLock(file: string): Promise<boolean> {
    try {
        await (await open(file, "wx")).close();
        return true;
    } catch (error) {
        // Windows reports EPERM while the file is being deleted
        const { code } = error as NodeJS.ErrnoException;
        if (code !== "EEXIST" && code !== "EPERM") {
            throw error;
        }
    }
    const modified = await stat(file).then(
        (info) => info.mtimeMs,
        () => undefined
    );
    if (modified !== undefined && Date.now() - modified > ABANDONED_MS) {
        await rm(file, { force: true });
    }
    return false;
}
