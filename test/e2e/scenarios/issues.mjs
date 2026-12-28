import assert from "node:assert/strict";

/** Signs in and shows the view with the issues of a component */
async function openIssues({ window, signIn }, component) {
    await signIn();
    await window.expandView("Issues");
    await window.view("Components").getByText(component, { exact: true }).first().click();
    const issues = await window.webview("issues");
    await issues.locator(".issue-row").first().waitFor();
    return issues;
}

/** @type {import("../harness/scenario.mjs").Scenario[]} */
export default [
    {
        name: "the issues of the component of the open file are listed",
        async run({ window, signIn }) {
            await signIn();
            await window.expandView("Issues");
            await window.openFile("src/cart.ts");
            const issues = await window.webview("issues");
            const row = issues.locator(".issue-row").first();
            await row.waitFor();
            await window.screenshot("issues");
            await row.click({ button: "right" });
            const menu = window.page.locator(".monaco-menu");
            await menu.getByText("Show Issue Graph").waitFor();
            await window.screenshot("issues-menu");
            // right after it opened, the menu ignores clicks
            await menu.getByText("Open in Browser").hover();
            await window.followLink(() => window.page.keyboard.press("Enter"));
        }
    },
    {
        name: "issues are filtered and searched",
        only: "mock",
        async run(context) {
            const issues = await openIssues(context, "Shop frontend");
            const rows = issues.locator(".issue-row");
            await issues.getByText("Checkout button does nothing").waitFor();
            assert.equal(await rows.count(), 2, "only the open issues");

            await issues.getByTitle("Remove the filter Open issues").click();
            await issues.getByText("Typo on the start page").waitFor();

            await issues.getByTitle("Filter", { exact: true }).click();
            const filter = issues.getByPlaceholder("Filter by type, label, …");
            await filter.fill("urgent");
            await issues.getByRole("option", { name: "urgent Label" }).click();
            await issues.getByText("Dark theme").waitFor({ state: "detached" });
            assert.equal(await rows.count(), 1);
            await filter.press("Escape");

            await issues.getByTitle("Remove the filter urgent").click();
            await issues.getByPlaceholder("Search issues").fill("dark");
            await issues.getByText("Checkout button does nothing").waitFor({ state: "detached" });
            await issues.getByText("Dark theme").waitFor();
        }
    },
    {
        name: "an issue is created with a label and an affected version",
        only: "mock",
        async run(context) {
            const { window, mock } = context;
            const issues = await openIssues(context, "Shop frontend");
            await window.runCommand("Gropius: New Issue");
            await issues.getByLabel("Title").fill("Cart is empty after the login");
            await issues.getByLabel("Type").selectOption("Bug");
            await issues.getByLabel("State").selectOption("Open");
            await issues.getByRole("textbox", { name: "Description" }).fill("Only with **two** tabs");
            await issues.getByTitle("Add a label").click();
            await issues.getByRole("option", { name: "design" }).click();
            await issues.getByRole("combobox", { name: "Label" }).press("Escape");
            await issues.getByLabel("Affected version").selectOption("2.0");
            await window.screenshot("new-issue");

            // the view is gone for a moment, what was entered is still there
            await window.page.locator(".activitybar").getByRole("tab", { name: "Explorer" }).click();
            await window.openGropius();
            const form = await window.webview("issues");
            assert.equal(await form.getByLabel("Title").inputValue(), "Cart is empty after the login");
            await form.getByRole("button", { name: "Create Issue" }).click();
            await form.locator(".issue-row", { hasText: "Cart is empty after the login" }).waitFor();

            const created = mock.fixtures.frontend.issues.at(-1);
            assert.deepEqual(
                [created.labels.map(({ name }) => name), created.affects.map(({ version }) => version)],
                [["design"], ["2.0"]]
            );
            await window.screenshot("issue-created");
        }
    },
    {
        name: "an issue of any component is found by its title",
        only: "mock",
        async run({ window, signIn }) {
            await signIn();
            await window.runCommand("Gropius: Open Issue");
            const other = window.quickInput.getByText("Payment service answers slowly");
            await other.waitFor();
            await window.quickInput.locator("input.input").fill("dark");
            await other.waitFor({ state: "detached" });
            await window.pick("Dark theme");
            await window.quickInput.waitFor({ state: "hidden" });
        }
    },
    {
        name: "a version in the workspace graph shows its issues in the list",
        only: "mock",
        async run({ window, signIn }) {
            await signIn();
            await window.expandView("Issues");
            await window.view("Components").getByText("Shop frontend").first().waitFor();
            await window.runCommand("Gropius: Show Workspace Graph");
            const graph = await window.webview("graph");
            await graph
                .locator('[data-element][aria-label^="Shop frontend 2.0"]')
                .locator("span", { hasText: "Shop frontend" })
                .click();
            const issues = await window.webview("issues");
            await issues.getByText("Checkout button does nothing").waitFor();
            assert.equal(await issues.locator(".issue-row").count(), 1, "only the issues of the version");
            await issues.getByTitle("Only show issues that affect a version").getByText("2.0").waitFor();
            await window.screenshot("graph-to-issues");
        }
    }
];
