import assert from "node:assert/strict";
import { logIn, startSignIn } from "../harness/signIn.mjs";

/** Opens the page for the code from the notification of VS Code and logs in there if necessary */
async function openCodePage(window, account) {
    const page = await window.followLink(() => window.notification("Enter the code").getByText("Copy Code").click());
    const approve = page.getByRole("button", { name: "Sign In", exact: true });
    await logIn(page, account, approve.waitFor());
    return { page, approve };
}

/** @type {import("../harness/scenario.mjs").Scenario[]} */
export default [
    {
        name: "the user signs in and out",
        async run({ window, signIn }) {
            await signIn();
            await window.screenshot("signed-in");
            await window.runCommand("Gropius: Sign Out");
            await window.view("Components").getByRole("button", { name: "Sign In" }).waitFor();
        }
    },
    {
        name: "the session goes on after the token has expired",
        only: "mock",
        async run({ window, signIn, mock }) {
            await signIn();
            await window.view("Components").getByText("Shop frontend").waitFor();
            mock?.expireTokens();
            const before = mock?.requests.length;
            await window.runCommand("Gropius: Refresh");
            while (mock?.requests.length === before) {
                await window.page.waitForTimeout(100);
            }
            await window.view("Components").getByText("Shop frontend").waitFor();
            assert.equal(await window.view("Issues").count(), 1, "still signed in");
        }
    },
    {
        name: "the user signs in with a code if the browser does not return",
        async run({ window, account }) {
            const loginPage = await startSignIn(window);
            await loginPage.close();
            await window.screenshot("sign-in");
            await window.notification("Sign in at").getByText("use a code instead").click();
            const { page, approve } = await openCodePage(window, account);
            await window.screenshot("sign-in-code");
            await approve.click();
            await page.getByText("Signed in").waitFor();
            await window.view("Issues").waitFor();
        }
    },
    {
        name: "VS Code on another computer uses a code, and the user can reject it",
        // resolved to this computer by the browser, but the login service cannot know that
        host: "code.localhost",
        async run({ window, account }) {
            await window.openGropius();
            const button = window.view("Components").getByRole("button", { name: "Sign In" });
            await button.click();
            const { page } = await openCodePage(window, account);
            await page.getByRole("button", { name: "Reject" }).click();
            await window.notification("The sign-in was rejected").waitFor();
            await window.view("Components").getByRole("button", { name: "Sign In" }).waitFor();
        }
    }
];
