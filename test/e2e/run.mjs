/** Runs the extension in a real VS Code: `node test/e2e/run.mjs [part of the name of a scenario …]`, see docs/testing.md */
import { mkdir, mkdtemp, readdir, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { chromium } from "playwright-core";
import { realServer, runScenario } from "./harness/scenario.mjs";

const here = import.meta.dirname;
const output = path.resolve(process.env.E2E_OUTPUT ?? path.join(here, "..", "..", ".vscode-test", "output"));

async function loadScenarios() {
    const folder = path.join(here, "scenarios");
    const filters = process.argv.slice(2);
    const files = (await readdir(folder)).sort();
    const modules = await Promise.all(files.map((file) => import(path.join(folder, file))));
    return modules
        .flatMap((module) => /** @type {import("./harness/scenario.mjs").Scenario[]} */ (module.default))
        .filter(({ only }) => only === undefined || only === (realServer ? "real" : "mock"))
        .filter(({ name }) => filters.length === 0 || filters.some((filter) => name.includes(filter)));
}

for (const signal of ["SIGINT", "SIGTERM"]) {
    process.once(signal, () => process.exit(1));
}
const scenarios = await loadScenarios();
await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });
const temporary = await mkdtemp(path.join(os.tmpdir(), "gropius-e2e-"));
const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM,
    channel: process.env.CHROMIUM ? undefined : "chrome"
});
let failed = 0;
try {
    for (const [index, scenario] of scenarios.entries()) {
        const start = Date.now();
        const error = await runScenario(browser, scenario, path.join(temporary, String(index)), output);
        const seconds = ((Date.now() - start) / 1000).toFixed(1);
        console.log(`${error ? "FAILED" : "ok    "} ${scenario.name} (${seconds} s)`);
        if (error) {
            failed++;
            console.log(error instanceof Error ? error.stack : error);
        }
    }
} finally {
    await browser.close();
    await rm(temporary, { recursive: true, force: true, maxRetries: 5 });
}
console.log(`${scenarios.length - failed} of ${scenarios.length} scenarios passed, screenshots and logs in ${output}`);
process.exitCode = failed > 0 || scenarios.length === 0 ? 1 : 0;
