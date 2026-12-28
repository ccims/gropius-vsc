import assert from "node:assert/strict";

/** Signs in and shows the issue of an artefact in `src/cart.ts` */
async function openIssue({ window, signIn }) {
    await signIn();
    await window.openFile("src/cart.ts");
    await window.page.locator(".view-line", { hasText: "checkOut" }).click();
    await window.runCommand("Gropius: Show Issues of This Line");
    const issue = await window.webview("issue");
    await issue.getByRole("heading", { name: "Checkout button does nothing" }).waitFor();
    return issue;
}

/** @type {import("../harness/scenario.mjs").Scenario[]} */
export default [
    {
        name: "an issue is changed in the details",
        only: "mock",
        async run(context) {
            const { window, mock } = context;
            const { checkout } = mock.fixtures;
            const issue = await openIssue(context);
            await window.screenshot("issue");

            await issue.getByLabel("State").selectOption("In progress");
            await issue.getByTitle("Remove the label urgent").click();
            await issue.getByText("urgent").waitFor({ state: "detached" });
            await issue.getByTitle("Assign me").click();
            await issue.getByText("Alice Archer").nth(1).waitFor();
            await issue.getByLabel("estimate").fill("4 h");
            await issue.getByLabel("estimate").press("Tab");
            await issue.locator("main[aria-busy=false]").waitFor();

            assert.equal(checkout.state.name, "In progress");
            assert.deepEqual(checkout.labels, []);
            assert.deepEqual(checkout.assignments.map(({ user }) => user.username).sort(), ["alice", "bob"]);
            assert.equal(checkout.templatedFields[0].value, "4 h");
        }
    },
    {
        name: "a comment is not lost when the view is hidden",
        only: "mock",
        async run(context) {
            const { window, mock } = context;
            const issue = await openIssue(context);
            await issue.getByTitle("Answer", { exact: true }).click();
            await issue.getByPlaceholder("Write a comment").fill("Not for **me**");

            await window.page.locator(".activitybar").getByRole("tab", { name: "Explorer" }).click();
            await window.openGropius();
            const shown = await window.webview("issue");
            const editor = shown.getByPlaceholder("Write a comment");
            assert.equal(await editor.inputValue(), "Not for **me**");
            await window.screenshot("issue-comment");
            await editor.press("Control+Enter");
            await shown.locator(".comment strong", { hasText: "me" }).waitFor();

            const { checkout, comment } = mock.fixtures;
            assert.equal(checkout.issueComments.at(-1).answers, comment);
        }
    },
    {
        name: "the details lead to related issues, files and the browser",
        only: "mock",
        async run(context) {
            const { window, mock } = context;
            const issue = await openIssue(context);
            await issue.getByRole("button", { name: "src/cart.ts:3-5", exact: true }).click();
            await window.page.getByText("Ln 5, Col 2").waitFor();
            // the mock has no pages, only the address counts
            const address = `/components/${mock.fixtures.frontend.id}/issues/${mock.fixtures.checkout.id}`;
            const requested = window.context.waitForEvent("request", (request) => request.url().endsWith(address));
            const page = await window.followLink(() => window.runCommand("Gropius: Open Issue in Browser"));
            await requested;
            await page.close();
            await issue.getByRole("button", { name: "Payment service answers slowly" }).click();
            await issue.getByRole("heading", { name: "Payment service answers slowly" }).waitFor();
        }
    },
    {
        name: "a link in a text opens exactly its address",
        only: "mock",
        async run(context) {
            const { window, mock } = context;
            const address = `${mock.url}/a/tree/feature%2Ffoo?x=a%26b%3Dc&u=1`;
            mock.fixtures.checkout.body.body = `See [the branch](${address})`;
            const issue = await openIssue(context);
            const requested = window.context.waitForEvent("request", (request) => request.url().includes("/a/tree"));
            const page = await window.followLink(() => issue.getByText("the branch").click());
            assert.equal((await requested).url(), address);
            await page.close();
        }
    }
];
