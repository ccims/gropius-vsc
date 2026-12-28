// @vitest-environment jsdom
import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { openIssues } from "../../../src/shared/issueListApi";
import type { IssueRequest, NewIssueOptions, Shown } from "../../../src/shared/issueListApi";
import type { WebviewMessage } from "../../../src/shared/rpc";
import { generalOptions, toggleOption } from "../../../src/webview/issues/filterSelection";
import { deferred } from "../deferred";

const issue = (id: string) => ({
    id,
    title: `Issue ${id}`,
    lastUpdatedAt: "2026-01-01T00:00:00Z",
    type: { name: "Bug", iconPath: "" },
    state: { name: "Open", isOpen: true },
    priority: null,
    incomingRelations: { totalCount: 0 },
    outgoingRelations: { totalCount: 0 },
    labels: { nodes: [] },
    assignments: { nodes: [] }
});

const template = {
    id: "template",
    name: "Development",
    description: "",
    issueTypes: { nodes: [{ id: "bug", name: "Bug", iconPath: "" }] },
    issueStates: {
        nodes: [
            { id: "open", name: "Open", isOpen: true },
            { id: "done", name: "Done", isOpen: false }
        ]
    },
    templateFieldSpecifications: [
        { name: "severity", value: { enum: ["minor", "major"] } },
        { name: "estimate", value: { type: "float64", nullable: true } }
    ]
} as unknown as NewIssueOptions["templates"][number];

const shown: Shown = { scope: { componentId: "shop", componentName: "Shop" }, currentIssueId: "2" };
const options: NewIssueOptions = { canCreate: true, templates: [template], labels: [], versions: [] };

const api = {
    shown: vi.fn(async () => shown),
    issues: vi.fn(async (_request: IssueRequest) => ({ issues: [issue("1"), issue("2")], hasMore: false, total: 2 })),
    filterOptions: vi.fn(async () => [{ kind: "label", id: "ux", name: "ux" }]),
    showIssue: vi.fn(async (_id: string) => undefined),
    newIssueOptions: vi.fn(async () => options),
    createIssue: vi.fn(async (_issue: unknown) => undefined)
};
let state: unknown;

const send = async (data: unknown) => {
    window.dispatchEvent(new MessageEvent("message", { data }));
    await flushPromises();
};

/** The view as it is loaded by VS Code */
async function load() {
    vi.resetModules();
    const { default: App } = await import("../../../src/webview/issues/App.vue");
    const wrapper = mount(App, { attachTo: document.body });
    await vi.waitFor(() => expect(api.issues).toHaveBeenCalled());
    await flushPromises();
    return wrapper;
}

enableAutoUnmount(afterEach);

beforeEach(() => {
    vi.clearAllMocks();
    document.body.replaceChildren();
    Element.prototype.scrollTo = vi.fn() as never;
    Element.prototype.scrollIntoView = vi.fn();
    state = undefined;
    vi.stubGlobal("acquireVsCodeApi", () => ({
        getState: () => state,
        setState: (value: unknown) => (state = value),
        async postMessage(message: WebviewMessage) {
            if (message.kind === "call") {
                const method = api[message.method as keyof typeof api] as (...args: unknown[]) => Promise<unknown>;
                const { id } = message;
                await method(...message.args).then(
                    (value) => send({ kind: "result", id, value }),
                    (error: Error) => send({ kind: "error", id, message: error.message })
                );
            }
        }
    }));
});

describe("the list", () => {
    test("marks the shown issue and opens others with the keyboard", async () => {
        const wrapper = await load();
        const list = wrapper.find("[role=listbox]");
        expect(wrapper.find("[aria-selected=true]").text()).toContain("Issue 2");
        await list.trigger("focus");
        await list.trigger("keydown", { key: "ArrowUp" });
        await list.trigger("keydown", { key: "Enter" });
        expect(api.showIssue).toHaveBeenCalledWith("1");
    });

    test("loads once at the start, and again after a change", async () => {
        await load();
        expect(api.issues).toHaveBeenCalledTimes(1);
        expect(api.issues.mock.lastCall![0]).toMatchObject({ filter: [openIssues], skip: 0 });
        await send({ kind: "event", name: "issueChanged", value: { issueId: "1" } });
        expect(api.issues).toHaveBeenCalledTimes(2);
    });

    test("removing a filter loads the list again", async () => {
        const wrapper = await load();
        await wrapper.find("button[title='Remove the filter Open issues']").trigger("click");
        await flushPromises();
        expect(api.issues.mock.lastCall![0].filter).toEqual([]);
    });
});

test("the error of the component before is not shown", async () => {
    const answer = deferred<never>();
    api.issues.mockImplementationOnce(() => answer.promise);
    const wrapper = await load();
    const scope = { componentId: "bank", componentName: "Bank" };
    await send({ kind: "event", name: "shown", value: { ...shown, scope } });
    answer.reject(new Error("No answer in time"));
    await flushPromises();
    expect(wrapper.text()).toContain("Issue 1");
    expect(wrapper.find("[role=alert]").exists()).toBe(false);
});

test("the options of the filter are only loaded when it is opened", async () => {
    const wrapper = await load();
    await wrapper.find("button[title=Filter]").trigger("click");
    const input = document.querySelector<HTMLInputElement>(".popover input")!;
    for (const text of ["u", "ux"]) {
        input.value = text;
        input.dispatchEvent(new Event("input"));
        await new Promise((resolve) => setTimeout(resolve, 250));
    }
    expect(document.querySelectorAll(".popover [role=option]")).toHaveLength(1);
    expect(api.filterOptions).toHaveBeenCalledTimes(1);
});

describe("a new issue", () => {
    const newIssue = { kind: "event", name: "newIssue", value: shown.scope };

    test("is kept while the view is hidden and created with the values of the template", async () => {
        const first = await load();
        await send(newIssue);
        await first.find("form input[type=text]").setValue("Crash");
        await flushPromises();
        first.unmount();

        const wrapper = await load();
        await flushPromises();
        const title = wrapper.find<HTMLInputElement>("form input[type=text]");
        expect(title.element.value).toBe("Crash");
        await wrapper.findAll("form select").at(-1)!.setValue("major");
        await wrapper.find("form").trigger("submit");
        await flushPromises();
        expect(api.createIssue).toHaveBeenCalledWith({
            componentId: "shop",
            templateId: "template",
            typeId: "bug",
            stateId: "open",
            title: "Crash",
            body: "",
            templatedFields: [
                { name: "severity", value: "major" },
                { name: "estimate", value: null }
            ],
            labelIds: []
        });
        expect(wrapper.find("form").exists()).toBe(false);
    });

    test("is kept while the list is shown", async () => {
        const wrapper = await load();
        const isShown = (selector: string) => wrapper.find(selector).isVisible();
        await send(newIssue);
        await wrapper.find("form input[type=text]").setValue("Crash");
        await wrapper.find("button[title^='Back to the list']").trigger("click");
        expect([isShown("form"), isShown("[role=listbox]")]).toEqual([false, true]);
        await wrapper.find(".continue").trigger("click");
        expect([isShown("form"), isShown(".view")]).toEqual([true, false]);

        const scope = { componentId: "bank", componentName: "Bank" };
        // the active editor changed
        await send({ kind: "event", name: "shown", value: { ...shown, scope } });
        expect(isShown("form")).toBe(true);
        // the user asked for the issues
        await send({ kind: "event", name: "showList", value: null });
        expect(isShown("form")).toBe(false);
        await send(newIssue);
        expect(wrapper.find<HTMLInputElement>("form input[type=text]").element.value).toBe("Crash");
        expect(isShown("form")).toBe(true);
    });

    test("stays open with the reason if it could not be created", async () => {
        const wrapper = await load();
        await send(newIssue);
        await wrapper.find("form input[type=text]").setValue("Crash");
        api.createIssue.mockRejectedValueOnce(new Error("The title is too long"));
        await wrapper.find("form").trigger("submit");
        await flushPromises();
        expect(wrapper.find("form [role=alert]").text()).toBe("The title is too long");
        expect(wrapper.find<HTMLInputElement>("form input[type=text]").element.value).toBe("Crash");
    });

    test("is not offered without the permission", async () => {
        api.newIssueOptions.mockResolvedValueOnce({ ...options, canCreate: false });
        const wrapper = await load();
        await send(newIssue);
        expect(wrapper.find("form").text()).toContain("You may not create issues on Shop.");
        expect(wrapper.find("form button[type=submit]").exists()).toBe(false);
    });
});

describe("the filter", () => {
    const closed = { kind: "status" as const, id: "closed", name: "Closed issues" };
    const done = { kind: "state" as const, id: "done", name: "Done" };
    const label = { kind: "label" as const, id: "ux", name: "ux" };

    test("a state replaces open or closed and the other way round", () => {
        expect(toggleOption([openIssues, label], closed)).toEqual([label, closed]);
        expect(toggleOption([openIssues], done)).toEqual([done]);
        expect(toggleOption([done], openIssues)).toEqual([openIssues]);
        expect(toggleOption([openIssues, label], label)).toEqual([openIssues]);
    });

    test("labels and types of one component are not kept for another", () => {
        expect(generalOptions([openIssues, done, label])).toEqual([openIssues]);
    });
});
