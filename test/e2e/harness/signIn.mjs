/**
 * Signs in to Gropius with the button of the welcome view and the pages of the login service, which VS Code opens in
 * another page. The browser returns to VS Code by itself.
 *
 * @param {import("./vscodeWindow.mjs").VscodeWindow} window
 * @param {{ username: string, password: string }} account
 */
export async function signIn(window, account) {
    const page = await startSignIn(window);
    await logIn(page, account, page.waitForURL(/\/callback\?/));
    await window.view("Issues").waitFor();
    await page.close();
}

/** @returns {Promise<import("playwright-core").Page>} the page of the login service @param {import("./vscodeWindow.mjs").VscodeWindow} window */
export async function startSignIn(window) {
    await window.openGropius();
    // the button only appears once the settings have arrived
    return window.followLink(() => window.view("Components").getByRole("button", { name: "Sign In" }).click());
}

/**
 * Fills in the form of the login service, which it skips if the browser has a session
 *
 * @param {import("playwright-core").Page} page
 * @param {{ username: string, password: string }} account
 * @param {Promise<void>} done what happens after the login
 */
export async function logIn(page, { username, password }, done) {
    const passwordField = page.locator("input[type=password]");
    const next = await Promise.race([passwordField.waitFor().then(() => "password"), done]);
    if (next === "password") {
        await page.locator("input:not([type=password]):not([type=hidden])").first().fill(username);
        await passwordField.fill(password);
        await passwordField.press("Enter");
    }
    await done;
}
