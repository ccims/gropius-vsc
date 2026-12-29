import assert from "node:assert/strict";

/** A component version or the issues of one, by the start of its label */
const element = (graph, label) => graph.locator(`[data-element][aria-label^="${label}"]`);

/** @type {import("../harness/scenario.mjs").Scenario[]} */
export default [
    {
        name: "the graphs show the workspace and an issue, also after a reload",
        only: "mock",
        async run({ window, signIn, mock }) {
            const { page } = window;
            await signIn();
            await window.view("Components").getByText("Shop frontend").first().waitFor();
            await window.runCommand("Gropius: Show Workspace Graph");
            await page.getByRole("tab", { name: "Workspace Graph" }).waitFor();
            const workspaceGraph = await window.webview("graph");
            await element(workspaceGraph, "Shop frontend 2.0, mapped").waitFor();
            await element(workspaceGraph, "Shop backend 1.0, mapped").waitFor();
            await window.screenshot("workspace-graph");

            // there is only one issue behind it, so it is opened at once
            await element(workspaceGraph, "Shop frontend: 1 × Bug, open").locator(".issue-type-folder").click();
            await window.view("Issue Details").getByRole("button", { name: "Show Issue Graph" }).click();
            const issueTab = page.getByRole("tab", { name: mock.fixtures.checkout.title });
            await issueTab.waitFor();
            const showsIssueGraph = async () => {
                const issueGraph = await window.webview("graph");
                await element(issueGraph, "Shop backend: 1 × Bug, open").waitFor();
                await issueGraph.locator(".sprotty .issue-relation").first().waitFor({ state: "attached" });
            };
            await showsIssueGraph();
            await window.screenshot("issue-graph");

            await window.runCommand("Developer: Reload Window");
            await window.view("Components").getByRole("button", { name: "Sign In" }).waitFor();
            const neutralTab = page.getByRole("tab", { name: "Issue Graph" });
            await neutralTab.waitFor();
            const reloaded = await window.webview("graph");
            await reloaded.getByText("Sign in to see the graph").waitFor();
            await window.screenshot("issue-graph-signed-out");
            await signIn();
            await showsIssueGraph();
            await issueTab.waitFor();
            await window.screenshot("issue-graph-reloaded");

            // without a reload, the panel must not keep what it has shown
            await window.runCommand("Gropius: Sign Out");
            await neutralTab.waitFor();
            const signedOut = await window.webview("graph");
            await signedOut.getByText("Sign in to see the graph").waitFor();
            assert.equal(await element(signedOut, "Shop").count(), 0);
            assert.equal(await window.offersCommand("Gropius: Show Issue Graph"), false);
        }
    },
    {
        name: "a graph that is still loading comes back after a reload",
        only: "mock",
        async run({ window, signIn, mock }) {
            const { page } = window;
            const { title } = mock.fixtures.checkout;
            await signIn();
            await window.expandView("Issues");
            await window.view("Components").getByText("Shop frontend").first().click();
            await (await window.webview("issues")).getByText(title).click();
            const query = mock.hold("graphIssue");
            await window.view("Issue Details").getByRole("button", { name: "Show Issue Graph" }).click();
            const neutralTab = page.getByRole("tab", { name: "Issue Graph" });
            await neutralTab.waitFor();
            await query.received;

            await window.runCommand("Developer: Reload Window");
            await window.view("Components").getByRole("button", { name: "Sign In" }).waitFor();
            query.release();
            await neutralTab.waitFor();
            await signIn();
            await page.getByRole("tab", { name: title }).waitFor();
            await element(await window.webview("graph"), "Shop backend: 1 × Bug, open").waitFor();
        }
    }
];
