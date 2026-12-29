import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const issueTitle = "Checkout button does nothing";

/** The icons of artefacts, one for each marked line @param {import("../harness/vscodeWindow.mjs").VscodeWindow} window */
function icons(window) {
    return window.page.locator(".glyph-margin-widgets .cgmr[class*=TextEditorDecorationType]");
}

async function openMarkedFile(window) {
    await window.openFile("cart.ts");
    await icons(window).first().waitFor();
}

/** @param {import("../harness/vscodeWindow.mjs").VscodeWindow} window @param {number} line */
async function goToLine(window, line) {
    await window.page.keyboard.press("Control+G");
    await window.enter(`:${line}`);
    await window.page.locator(".statusbar-item", { hasText: `Ln ${line}, Col 1` }).waitFor();
}

/** Waits until the extension did something that only the server sees */
async function eventually(check, message) {
    for (let attempt = 0; attempt < 50; attempt++) {
        if (check()) {
            return;
        }
        await new Promise((resolve) => setTimeout(resolve, 100));
    }
    assert.fail(message);
}

/** Opens the context menu of the editor with a click on a text, wherever the cursor was before */
async function contextMenu(window, text) {
    await window.page.locator(".view-line", { hasText: text }).click({ button: "right", position: { x: 80, y: 8 } });
    const menu = window.page.locator(".context-view .monaco-menu");
    await menu.getByRole("menuitem", { name: "Command Palette" }).waitFor();
    // VS Code ignores clicks directly after it opened the menu
    await window.page.waitForTimeout(300);
    return menu;
}

/** @type {import("../harness/scenario.mjs").Scenario[]} */
export default [
    {
        name: "artefacts are marked in the editor and lead to their issues",
        only: "mock",
        async run({ window, signIn, workspace, mock }) {
            const { artefact, frontend } = mock.fixtures;
            const second = frontend.issues.find(({ title }) => title === "Typo on the start page");
            artefact.issues.push(second);
            const { page } = window;
            await signIn();
            await openMarkedFile(window);
            assert.equal(await icons(window).count(), 1);

            await page.locator(".view-line", { hasText: "checkOut" }).hover({ position: { x: 100, y: 8 } });
            const hover = page.locator(".monaco-hover");
            await hover.locator("a", { hasText: second.title }).waitFor();
            await window.screenshot("artefacts-hover");
            await hover.locator("a", { hasText: issueTitle }).click();
            const details = await window.webview("issue");
            await details.getByRole("heading", { name: issueTitle }).waitFor();

            const menu = await contextMenu(window, "items.length");
            await menu.getByRole("menuitem", { name: "Show Issues of This Line" }).click();
            await window.quickInput.getByRole("option", { name: issueTitle }).waitFor();
            await window.pick(second.title);
            await details.getByRole("heading", { name: second.title }).waitFor();

            await mkdir(path.join(workspace, ".vscode"));
            const write = (values) =>
                writeFile(path.join(workspace, ".vscode", "settings.json"), JSON.stringify(values));
            for (const [name, theme] of Object.entries({
                vs: "Default Light Modern",
                "vs-dark": "Default Dark Modern"
            })) {
                await write({ "workbench.colorTheme": theme });
                await page.locator(`.monaco-workbench.${name}`).waitFor();
                await window.screenshot(`artefacts-${name}`);
            }
            await write({ "gropius.artefacts.showInEditor": false });
            await icons(window).waitFor({ state: "detached" });
            await window.screenshot("artefacts-hidden");
        }
    },
    {
        name: "the user creates, moves and deletes artefacts",
        only: "mock",
        async run({ window, signIn, mock }) {
            const { artefact, frontend, checkout } = mock.fixtures;
            const { page } = window;
            await signIn();
            await openMarkedFile(window);

            await goToLine(window, 7);
            await page.keyboard.press("Shift+ArrowDown");
            await page.keyboard.press("Shift+ArrowDown");
            await window.runCommand("Gropius: Create Artefact from Selection");
            await window.pick("Search an Issue");
            await window.quickInput.getByRole("option", { name: "Dark theme" }).waitFor();
            await window.quickInput.locator("input.input").fill("checkout but");
            await window.quickInput.getByRole("option", { name: "Dark theme" }).waitFor({ state: "detached" });
            await window.pick(issueTitle);
            await eventually(() => checkout.artefacts.length === 2, "the artefact is attached");
            const created = checkout.artefacts[1];
            assert.equal(created.file, `gropius-file://${frontend.id}/src/cart.ts`);
            assert.deepEqual([created.from, created.to], [7, 8]);
            await icons(window).nth(1).waitFor();

            // the lines move with the text, but are only stored when the user wants it
            await goToLine(window, 1);
            await page.keyboard.press("Enter");
            await page.keyboard.press("Control+S");
            const moved = page.locator(".statusbar-item", { hasText: "2 artefacts moved" });
            await moved.waitFor();
            await window.screenshot("artefacts-moved");
            assert.equal(artefact.from, 3);
            await moved.click();
            await eventually(() => artefact.from === 4 && artefact.to === 6, "the new lines are stored");
            await moved.waitFor({ state: "detached" });

            await goToLine(window, 8);
            // the shortcut works as soon as the extension knows the new cursor, which is not visible
            await page.waitForTimeout(300);
            for (let step = 0; step < 2; step++) {
                await page.keyboard.press("Control+K");
                await page.keyboard.press("Alt+ArrowDown");
            }
            await eventually(() => created.from === 10 && created.to === 11, "the moved artefact is stored");

            // the only issue is opened without a question
            await (
                await contextMenu(window, "items.length")
            )
                .getByRole("menuitem", { name: "Show Issues of This Line" })
                .click();
            const details = await window.webview("issue");
            await details.getByText("src/cart.ts:4-6").waitFor();
            await details.getByText("src/cart.ts:10-11").waitFor();

            const menu = await contextMenu(window, "items.length");
            await window.screenshot("artefacts-menu");
            await menu.getByRole("menuitem", { name: "Delete Artefact" }).click();
            await page.locator(".monaco-dialog-box", { hasText: "1 issue will lose it" }).waitFor();
            await window.screenshot("artefacts-delete");
            await window.confirm("Delete");
            await eventually(() => !frontend.artefacts.includes(artefact), "the artefact is deleted");
            await icons(window).nth(1).waitFor({ state: "detached" });
            assert.deepEqual(checkout.artefacts, [created]);
            await details.getByText("src/cart.ts:4-6").waitFor({ state: "detached" });
            await details.getByText("src/cart.ts:10-11").waitFor();
        }
    },
    {
        name: "artefacts cannot be changed without the permission",
        only: "mock",
        async run({ window, signIn, mock }) {
            const { artefact, frontend } = mock.fixtures;
            frontend.hasPermission = false;
            const { page } = window;
            await signIn();
            await openMarkedFile(window);

            const menu = await contextMenu(window, "items.length");
            await menu.getByRole("menuitem", { name: "Show Issues of This Line" }).waitFor();
            assert.equal(await menu.getByRole("menuitem", { name: "Delete Artefact" }).count(), 0);
            await page.keyboard.press("Escape");
            assert.equal(await window.offersCommand("Gropius: Move Artefact Down"), false);

            await goToLine(window, 1);
            await page.keyboard.press("Enter");
            await page.keyboard.press("Control+S");
            await page.keyboard.press("Shift+ArrowDown");
            await window.runCommand("Gropius: Create Artefact from Selection");
            await window.notification("You are not allowed to create artefacts for Shop frontend").waitFor();
            assert.equal(await page.locator(".statusbar-item", { hasText: "moved" }).count(), 0);
            assert.deepEqual([artefact.from, frontend.artefacts.length], [3, 1]);
        }
    }
];
