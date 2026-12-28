import { createServer } from "node:http";
import { logIn } from "../harness/signIn.mjs";
import { account } from "../mock/fixtures.mjs";
import { realServer } from "../harness/scenario.mjs";

const { username, password } = realServer ? realServer.account : account;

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
        name: "the user signs in by pasting the address if the port is in use",
        async run({ window }) {
            const other = createServer((_request, response) => response.end("Something else"));
            await new Promise((resolve) => other.listen(47811, "127.0.0.1", () => resolve(undefined)));
            try {
                await window.openGropius();
                const button = window.view("Components").getByRole("button", { name: "Sign In" });
                const page = await window.followLink(() => button.click());
                await logIn(page, username, password);
                const address = page.url();
                await page.close();
                await window.notification("port 47811 is in use").getByText("paste the address").click();
                await window.quickInput.locator("input.input").fill("http://localhost");
                await window.quickInput.getByText("The address has to start with").waitFor();
                await window.screenshot("paste-address");
                await window.enter(address);
                await window.view("Issues").waitFor();
            } finally {
                other.closeAllConnections();
                other.close();
            }
        }
    }
];
