import { spawn, execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, rename, rm, symlink, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { promisify } from "node:util";

const repository = path.join(import.meta.dirname, "..", "..", "..");
const run = promisify(execFile);

/** @returns {Promise<string>} the path of the `code-server` script of VS Code, downloaded if necessary */
async function findServer() {
    if (process.env.VSCODE_SERVER) {
        return process.env.VSCODE_SERVER;
    }
    const version = process.env.VSCODE_VERSION ?? "stable";
    const folder = path.join(repository, ".vscode-test", `server-${version}`);
    if (!existsSync(folder)) {
        const release = version === "stable" ? "latest" : version;
        const url = `https://update.code.visualstudio.com/${release}/server-linux-x64-web/stable`;
        console.log(`Downloading ${url}`);
        const response = await fetch(url);
        if (!response.ok || !response.body) {
            throw new Error(`Download of VS Code failed: ${response.status} ${url}`);
        }
        const partial = `${folder}.partial`;
        await rm(partial, { recursive: true, force: true });
        await mkdir(partial, { recursive: true });
        const tar = spawn("tar", ["-xz", "--strip-components=1", "-C", partial], {
            stdio: ["pipe", "ignore", "inherit"]
        });
        const extracted = new Promise((resolve, reject) => {
            tar.on("error", reject);
            tar.on("exit", (code) => (code === 0 ? resolve(undefined) : reject(new Error(`tar ended with ${code}`))));
        });
        await Promise.all([pipeline(Readable.fromWeb(response.body), tar.stdin), extracted]);
        await rename(partial, folder);
    }
    return path.join(folder, "bin", "code-server");
}

/**
 * Starts VS Code with its own data below `folder` and the extension installed: the package in `VSIX`, otherwise the
 * build of the working copy.
 *
 * @param {string} folder
 * @param {Record<string, unknown>} settings
 */
export async function startVscode(folder, settings) {
    const server = await findServer();
    const data = path.join(folder, "server");
    const extensions = path.join(folder, "extensions");
    await mkdir(path.join(data, "data", "Machine"), { recursive: true });
    await mkdir(extensions, { recursive: true });
    await writeFile(path.join(data, "data", "Machine", "settings.json"), JSON.stringify(settings, undefined, 4));

    const folders = ["--server-data-dir", data, "--extensions-dir", extensions];
    if (process.env.VSIX) {
        await run(server, [...folders, "--install-extension", path.resolve(process.env.VSIX)]);
    } else {
        await symlink(repository, path.join(extensions, "ccims.gropius-vsc"));
    }

    const port = await freePort();
    const child = spawn(
        server,
        [
            ...folders,
            ...["--host", "127.0.0.1", "--port", String(port)],
            ...[
                "--without-connection-token",
                "--disable-workspace-trust",
                "--accept-server-license-terms",
                "--telemetry-level",
                "off"
            ]
        ],
        // its own process group, because the script starts further processes
        { detached: true, stdio: ["ignore", "pipe", "pipe"], env: environment(folder) }
    );
    const kill = () => child.pid !== undefined && child.exitCode === null && process.kill(-child.pid, "SIGTERM");
    // also if the run is interrupted
    process.once("exit", kill);
    const url = `http://127.0.0.1:${port}`;
    let output = "";
    child.stdout.on("data", (chunk) => (output += chunk));
    child.stderr.on("data", (chunk) => (output += chunk));
    await waitForServer(url, child, () => output);
    return {
        url,
        /** @returns {Promise<string>} what the extension host and the extension logged */
        logs: () => readLogs(path.join(data, "data", "logs")),
        async stop() {
            const stopped = new Promise((resolve) => child.once("exit", resolve));
            if (kill()) {
                await stopped;
            }
            process.off("exit", kill);
        }
    };
}

/** @param {string} temporary where VS Code puts its sockets */
function environment(temporary) {
    // a terminal inside of VS Code has variables that would connect the new server with that instance
    const inherited = Object.entries(process.env).filter(([name]) => !name.startsWith("VSCODE_"));
    return { ...Object.fromEntries(inherited), TMPDIR: temporary, XDG_RUNTIME_DIR: temporary };
}

/** @returns {Promise<number>} */
function freePort() {
    return new Promise((resolve, reject) => {
        const server = createServer();
        server.on("error", reject);
        server.listen(0, "127.0.0.1", () => {
            const address = server.address();
            server.close(() => resolve(typeof address === "object" && address ? address.port : 0));
        });
    });
}

async function waitForServer(url, child, output) {
    for (let attempt = 0; attempt < 150; attempt++) {
        if (child.exitCode !== null) {
            break;
        }
        try {
            if ((await fetch(url)).ok) {
                return;
            }
        } catch {
            // not listening yet
        }
        await new Promise((resolve) => setTimeout(resolve, 200));
    }
    throw new Error(`VS Code did not start:\n${output()}`);
}

async function readLogs(folder) {
    if (!existsSync(folder)) {
        return "";
    }
    const files = (await readdir(folder, { recursive: true })).filter((file) => /exthost.*\.log$/.test(file)).sort();
    const contents = await Promise.all(
        files.map(async (file) => `--- ${file}\n${await readFile(path.join(folder, file), "utf8")}`)
    );
    return contents.join("\n");
}
