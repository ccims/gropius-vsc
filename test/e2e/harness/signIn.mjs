/**
 * Signs in to Gropius with the button of the welcome view and the form of the login service, which VS Code opens in
 * another page
 *
 * @param {import("./vscodeWindow.mjs").VscodeWindow} window
 * @param {{ username: string, password: string }} account
 */
export async function signIn(window, { username, password }) {
    await window.openGropius();
    // the button only appears once the settings have arrived
    const button = window.view("Components").getByRole("button", { name: "Sign In" });
    const page = await window.followLink(() => button.click());
    await logIn(page, username, password);
    await page.waitForURL(/^http:\/\/127\.0\.0\.1:47811\/callback/);
    await page.close();
    await window.view("Issues").waitFor();
}

/**
 * The login service skips the steps that are not necessary: the form if the browser has a session, the question for
 * consent if the user agreed before.
 *
 * @param {import("playwright-core").Page} page
 */
export async function logIn(page, username, password) {
    const passwordField = page.locator("input[type=password]");
    const consent = page.getByRole("button", { name: /^(grant access|authorize)$/i });
    const done = page.waitForURL(/\/callback\?/).then(() => "done");
    const next = () =>
        Promise.race([passwordField.waitFor().then(() => "password"), consent.waitFor().then(() => "consent"), done]);
    if ((await next()) === "password") {
        await page.locator("input:not([type=password]):not([type=hidden])").first().fill(username);
        await passwordField.fill(password);
        await passwordField.press("Enter");
        await Promise.race([consent.waitFor(), done]);
    }
    if (await consent.isVisible()) {
        await consent.click();
    }
    await done;
}
