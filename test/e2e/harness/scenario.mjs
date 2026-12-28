import { cp, writeFile } from "node:fs/promises";
import path from "node:path";
import { account } from "../mock/fixtures.mjs";
import { startMock } from "../mock/server.mjs";
import { signIn } from "./signIn.mjs";
import { startVscode } from "./vscodeServer.mjs";
import { VscodeWindow } from "./vscodeWindow.mjs";

const timeout = 120_000;

/**
 * @typedef {object} Context what a scenario gets
 * @property {VscodeWindow} window a new window of VS Code
 * @property {string} workspace the folder it shows, a copy of `test/e2e/workspace`
 * @property {Awaited<ReturnType<typeof startMock>> | undefined} mock undefined with a real server
 * @property {{ username: string, password: string }} account
 * @property {() => Promise<void>} signIn signs in to Gropius
 */

/**
 * @typedef {object} Scenario
 * @property {string} name
 * @property {"mock" | "real"} [only]
 * @property {Record<string, unknown>} [settings] settings of VS Code, instead of the address of the server
 * @property {string} [host] the name the browser uses for the server of VS Code
 * @property {(context: Context) => Promise<void>} run
 */

/** The real server of the environment variables, undefined to use the mock */
export const realServer = process.env.GROPIUS_URL && {
    url: process.env.GROPIUS_URL,
    account: { username: required("GROPIUS_USER"), password: required("GROPIUS_PASSWORD") },
    mapping: required("GROPIUS_MAPPING")
};

function required(name) {
    const value = process.env[name];
    if (process.env.GROPIUS_URL && !value) {
        throw new Error(`GROPIUS_URL also needs ${name}`);
    }
    return value ?? "";
}

/** The login service allows only a few logins per minute, so all scenarios share its session */
let session;

/**
 * Runs a scenario with its own servers, data and window
 *
 * @param {import("playwright-core").Browser} browser
 * @param {Scenario} scenario
 * @param {string} folder for everything VS Code writes
 * @param {string} output folder for screenshots and logs
 * @returns {Promise<unknown>} the error, undefined if the scenario passed
 */
export async function runScenario(browser, { name, settings, host = "127.0.0.1", run }, folder, output) {
    const cleanUp = [];
    const file = name.replace(/\W+/g, "-");
    let window;
    let vscode;
    try {
        const workspace = path.join(folder, "shop");
        await cp(path.join(import.meta.dirname, "..", "workspace"), workspace, { recursive: true });
        const mock = realServer ? undefined : await startMock();
        if (mock) {
            cleanUp.push(mock.stop);
        } else {
            await cp(realServer.mapping, path.join(workspace, ".gropius.yaml"));
        }
        const { url } = realServer || mock;
        vscode = await startVscode(folder, {
            "chat.disableAIFeatures": true,
            ...(settings ?? { "gropius.url": url })
        });
        cleanUp.push(vscode.stop);
        const context = await browser.newContext({ viewport: { width: 1400, height: 900 }, storageState: session });
        cleanUp.push(() => context.close());
        window = new VscodeWindow(context, await context.newPage(), output);
        await window.open(vscode.url.replace("127.0.0.1", host), workspace);
        const user = realServer ? realServer.account : account;
        const signInOnce = async () => {
            await signIn(window, user);
            if (realServer) {
                const { cookies } = await context.storageState();
                session = { cookies, origins: [] };
            }
        };
        await withTimeout(run({ window, workspace, mock, account: user, signIn: signInOnce }));
        return undefined;
    } catch (error) {
        await window?.screenshot(`${file}-failed`).catch(() => undefined);
        return error;
    } finally {
        const logs = (await vscode?.logs()) ?? "";
        await writeFile(
            path.join(output, `${file}.log`),
            [logs, "--- browser", ...(window?.consoleErrors ?? [])].join("\n")
        );
        for (const step of cleanUp.reverse()) {
            await step();
        }
    }
}

function withTimeout(promise) {
    let timer;
    const expired = new Promise((_resolve, reject) => {
        timer = setTimeout(() => reject(new Error(`Not finished after ${timeout / 1000} s`)), timeout);
    });
    return Promise.race([promise, expired]).finally(() => clearTimeout(timer));
}
