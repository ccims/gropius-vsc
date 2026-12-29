import path from "node:path";

/** Drives one window of VS Code like a user */
export class VscodeWindow {
    /** Errors of the page, those of the webviews included */
    consoleErrors = [];

    /**
     * @param {import("playwright-core").BrowserContext} context
     * @param {import("playwright-core").Page} page
     * @param {string} artefacts folder for the screenshots
     */
    constructor(context, page, artefacts) {
        this.context = context;
        this.page = page;
        this.artefacts = artefacts;
        page.on("console", (message) => {
            if (message.type() === "error") {
                this.consoleErrors.push(`${message.text()} (${message.location().url})`);
            }
        });
        page.on("pageerror", (error) => this.consoleErrors.push(String(error)));
    }

    /** @param {string} url the address of the server @param {string} target the folder or `.code-workspace` file */
    async open(url, target) {
        const parameter = target.endsWith(".code-workspace") ? "workspace" : "folder";
        await this.page.goto(`${url}/?${parameter}=${encodeURIComponent(target)}`);
        await this.page.locator(".monaco-workbench").waitFor();
        await this.page.locator(".activitybar").waitFor();
    }

    /** Clicks a button of a dialog @param {string | RegExp} button */
    async confirm(button) {
        await this.page.locator(".monaco-dialog-box").getByRole("button", { name: button }).click();
    }

    /** Runs a command by the title the command palette shows, for example `Gropius: Sign In` @param {string} title */
    async runCommand(title) {
        await this.page.keyboard.press("F1");
        await this.quickInput.waitFor();
        await this.quickInput.locator("input.input").fill(`>${title}`);
        // the label also contains the keybinding and the category
        await this.quickInput.getByRole("option").filter({ hasText: title }).first().click();
    }

    /** @returns {Promise<boolean>} whether the command palette offers the command @param {string} title */
    async offersCommand(title) {
        await this.page.keyboard.press("F1");
        await this.quickInput.locator("input.input").fill(`>${title}`);
        const options = this.quickInput.getByRole("option");
        await options.first().waitFor();
        const offered = (await options.filter({ hasText: title }).count()) > 0;
        await this.page.keyboard.press("Escape");
        return offered;
    }

    get quickInput() {
        return this.page.locator(".quick-input-widget:visible");
    }

    /** Picks an item of a quick pick; `search` is typed first if the item is only found that way */
    async pick(item, search) {
        if (search !== undefined) {
            await this.quickInput.locator("input.input").fill(search);
        }
        await this.quickInput.getByRole("option").filter({ hasText: item }).first().click();
    }

    /** Answers an input box @param {string} value */
    async enter(value) {
        const input = this.quickInput.locator("input.input");
        await input.fill(value);
        await input.press("Enter");
    }

    /** Shows the views of the extension */
    async openGropius() {
        const tab = this.page.locator(".activitybar").getByRole("tab", { name: "Gropius" });
        if ((await tab.getAttribute("aria-expanded")) !== "true") {
            await tab.click();
        }
        await this.view("Components").waitFor();
    }

    /** The section of a view of the side bar, with its title and actions @param {string} title */
    view(title) {
        return this.page.locator(".sidebar .split-view-view > .pane").filter({
            has: this.page.locator(".pane-header .title", { hasText: new RegExp(`^${title}$`) })
        });
    }

    /** Expands a view of the side bar, by its title @param {string} title */
    async expandView(title) {
        const header = this.view(title).locator(".pane-header");
        if ((await header.getAttribute("aria-expanded")) !== "true") {
            await header.click();
        }
    }

    /**
     * The content of a webview that is visible, whether it is a view or an editor.
     *
     * @param {"issues" | "issue" | "graph"} bundle
     * @returns {Promise<import("playwright-core").Frame>}
     */
    async webview(bundle, timeout = 15_000) {
        const end = Date.now() + timeout;
        while (Date.now() < end) {
            for (const frame of this.page.frames()) {
                // frames are replaced while the webview loads
                const script = await frame.$(`script[src$="/out/webview/${bundle}.js"]`).catch(() => null);
                if (script) {
                    return frame;
                }
            }
            await this.page.waitForTimeout(100);
        }
        throw new Error(`The webview "${bundle}" is not shown`);
    }

    /**
     * Opens the context menu of something in a webview.
     *
     * VS Code closes a menu when its window loses the focus. The first click into a webview moves the focus there, but
     * the webview is another process: on a busy machine, VS Code opens the menu before it notices that, and closes it at
     * once. So the webview gets the focus with an ordinary click first.
     *
     * @param {import("playwright-core").Locator} target
     * @param {import("playwright-core").Locator} harmless something in the same webview where a click only moves the focus
     */
    async openWebviewMenu(target, harmless) {
        await harmless.click();
        await this.page.waitForFunction(() => document.activeElement?.tagName === "IFRAME");
        await target.click({ button: "right" });
        const menu = this.page.locator(".monaco-menu");
        await menu.waitFor();
        return menu;
    }

    /** Opens a file of the workspace in the editor @param {string} file its path or name */
    async openFile(file) {
        await this.page.keyboard.press("Control+P");
        await this.quickInput.locator("input.input").fill(file);
        await this.quickInput
            .getByRole("option")
            .filter({ hasText: path.basename(file) })
            .first()
            .click();
        await this.page.getByRole("tab", { name: path.basename(file) }).waitFor();
    }

    /**
     * A notification that has arrived: while it still slides in, it can move away between the press and the release of
     * the mouse button, and the click is lost.
     *
     * @param {string | RegExp} text
     */
    notification(text) {
        return this.page
            .locator(".notification-toast.notification-fade-in-done .monaco-list-row")
            .filter({ hasText: text });
    }

    /**
     * Does something that opens a page in the browser and returns that page. VS Code asks before it opens a link, but
     * not for the addresses of this machine.
     *
     * @param {() => Promise<void>} action
     */
    async followLink(action) {
        const opened = this.context.waitForEvent("page");
        await action();
        const question = this.page.locator(".monaco-dialog-box").getByRole("button", { name: "Open", exact: true });
        await Promise.race([opened, question.click()]);
        return await opened;
    }

    /** @param {string} name */
    async screenshot(name) {
        const file = path.join(this.artefacts, `${name}.png`);
        await this.page.screenshot({ path: file });
        return file;
    }
}
