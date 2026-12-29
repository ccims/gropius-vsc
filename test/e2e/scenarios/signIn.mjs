import assert from "node:assert/strict";
import { openCodePage } from "../harness/signIn.mjs";

/** @type {import("../harness/scenario.mjs").Scenario[]} */
export default [
    {
        name: "the user signs in and out",
        async run({ window, signIn }) {
            await signIn();
            await window.screenshot("after-sign-in");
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
        name: "the user rejects the sign-in",
        async run({ window, account }) {
            const { page } = await openCodePage(window, account);
            await window.screenshot("sign-in-code");
            await page.getByRole("button", { name: "Reject" }).click();
            await window.notification("The sign-in was rejected").waitFor();
            await window.view("Components").getByRole("button", { name: "Sign In" }).waitFor();
        }
    }
];
