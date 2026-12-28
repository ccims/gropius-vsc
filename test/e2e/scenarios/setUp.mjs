import assert from "node:assert/strict";

/** @type {import("../harness/scenario.mjs").Scenario[]} */
export default [
    {
        name: "without settings, the extension asks for the server",
        settings: {},
        async run({ window }) {
            await window.openGropius();
            const components = window.view("Components");
            await components.getByText("Set the address of your Gropius server").waitFor();
            await components.getByRole("button", { name: "Set Up Gropius" }).waitFor();
            assert.equal(await window.view("Issues").count(), 0, "issues are only shown after the sign-in");
            await window.screenshot("set-up");
        }
    }
];
