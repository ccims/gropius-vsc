/**
 * Signs in to Gropius with the button of the welcome view and the pages of the login service, which VS Code opens in
 * another page. VS Code in the browser shows a code for them.
 *
 * @param {import("./vscodeWindow.mjs").VscodeWindow} window
 * @param {{ username: string, password: string }} account
 */
export async function signIn(window, account) {
    const { page, approve } = await openCodePage(window, account);
    await approve.click();
    await window.view("Issues").waitFor();
    await page.close();
}

/**
 * Starts the sign-in, opens the page for the code from the notification of VS Code and logs in there if necessary
 *
 * @param {import("./vscodeWindow.mjs").VscodeWindow} window
 * @param {{ username: string, password: string }} account
 */
export async function openCodePage(window, account) {
    await window.openGropius();
    // the button only appears once the settings have arrived
    await window.view("Components").getByRole("button", { name: "Sign In" }).click();
    const page = await window.followLink(() => window.notification("Enter the code").getByText("Copy Code").click());
    const approve = page.getByRole("button", { name: "Sign In", exact: true });
    await logIn(page, account, approve.waitFor());
    return { page, approve };
}

/**
 * Fills in the form of the login service, which it skips if the browser has a session
 *
 * @param {import("playwright-core").Page} page
 * @param {{ username: string, password: string }} account
 * @param {Promise<void>} done what happens after the login
 */
async function logIn(page, { username, password }, done) {
    const passwordField = page.locator("input[type=password]");
    const next = await Promise.race([passwordField.waitFor().then(() => "password"), done]);
    if (next === "password") {
        await page.locator("input:not([type=password]):not([type=hidden])").first().fill(username);
        await passwordField.fill(password);
        await passwordField.press("Enter");
    }
    await done;
}
