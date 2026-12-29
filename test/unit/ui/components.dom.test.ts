// @vitest-environment jsdom
import { flushPromises, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import Markdown from "../../../src/webview/ui/Markdown.vue";
import SearchSelect from "../../../src/webview/ui/SearchSelect.vue";
import { localSearch } from "../../../src/webview/ui/localSearch";
import { relativeTime } from "../../../src/webview/ui/relativeTime";
import { useAction, useLoading } from "../../../src/webview/ui/useAction";
import { deferred } from "../deferred";

const attachment = "0f8fad5b-d9cb-469f-a165-70867728950e";

describe("Markdown", () => {
    test("removes everything that could run or load something", () => {
        const source = [
            '<script>alert(1)</script><img src="x" onerror="alert(1)">',
            '<a href="javascript:alert(1)">bad</a> <style>*{}</style><form><input type="text"></form>',
            '![plain](http://example.org/a.png) <img srcset="https://example.org/a.png">',
            '<p style="position: fixed" class="popover" id="app">styled</p>'
        ].join("\n\n");
        const html = mount(Markdown, { props: { source } }).html();
        expect(html).not.toMatch(/script|onerror|<style|style=|<form|type="text"|http:|srcset|class="popover"|id=/);
        expect(html).toContain("styled");
    });

    test("shows task lists, line breaks and images", () => {
        const wrapper = mount(Markdown, {
            props: { source: "- [x] done\n- [ ] open\n\na\nb\n\n![x](https://example.org/a.png)" }
        });
        const boxes = wrapper.findAll<HTMLInputElement>("input[type=checkbox][disabled]");
        expect(boxes.map((box) => box.element.checked)).toEqual([true, false]);
        expect(wrapper.find("br").exists()).toBe(true);
        expect(wrapper.find("img").attributes("src")).toBe("https://example.org/a.png");
    });

    test("loads attachments once and says if there is none", async () => {
        const resolveImage = vi.fn(async (id: string) => (id === attachment ? "data:image/png;base64,AA" : undefined));
        const missing = attachment.replace("0", "1");
        const source = `![a](gropius-attachment:${attachment}) ![b](gropius-attachment:${missing})`;
        const wrapper = mount(Markdown, { props: { source, resolveImage } });
        await flushPromises();
        const [found, notFound] = wrapper.findAll("img");
        expect(found.attributes("src")).toBe("data:image/png;base64,AA");
        expect(notFound.attributes()).toMatchObject({ alt: "b", title: "This image is not available" });
        await wrapper.setProps({ source: source + " more" });
        await flushPromises();
        expect(resolveImage).toHaveBeenCalledTimes(2);
    });

    test("leaves opening links to the extension", async () => {
        const wrapper = mount(Markdown, { props: { source: "[a **b**](https://example.org) [c](/relative)" } });
        await wrapper.find("strong").trigger("click");
        await wrapper.findAll("a")[1].trigger("click");
        expect(wrapper.emitted("open")).toEqual([["https://example.org"]]);
    });
});

describe("SearchSelect", () => {
    beforeEach(() => {
        vi.useFakeTimers();
        Element.prototype.scrollIntoView = vi.fn();
    });
    afterEach(() => {
        vi.useRealTimers();
        document.body.replaceChildren();
    });

    const all = ["Alpha", "Beta", "Gamma"].map((name) => ({ id: name, name }));
    const search = async (query: string) => all.filter(({ name }) => name.toLowerCase().includes(query));
    const input = () => document.querySelector<HTMLInputElement>(".popover input");
    const press = async (key: string) => {
        input()!.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
        await flushPromises();
    };
    const options = () => Array.from(document.querySelectorAll("[role=option]"), (option) => option.textContent.trim());

    async function open(keepOpen = false) {
        const wrapper = mount(SearchSelect<(typeof all)[number]>, {
            props: { search, placeholder: "Pick", keepOpen },
            attachTo: document.body
        });
        const trigger = wrapper.find("button");
        trigger.element.focus();
        await trigger.trigger("click");
        await flushPromises();
        return { wrapper, trigger };
    }

    test("picks an item with the keyboard and gives the focus back", async () => {
        const { wrapper, trigger } = await open();
        expect(document.activeElement).toBe(input());
        await press("ArrowDown");
        await press("Enter");
        expect(wrapper.emitted("select")).toEqual([[all[1]]]);
        expect(input()).toBeNull();
        expect(document.activeElement).toBe(trigger.element);
    });

    test("searches while typing", async () => {
        await open();
        input()!.value = "ga";
        input()!.dispatchEvent(new Event("input"));
        await vi.advanceTimersByTimeAsync(300);
        expect(options()).toEqual(["Gamma"]);
    });

    test("Enter does not pick an item of the text before", async () => {
        const { wrapper } = await open();
        input()!.value = "ga";
        input()!.dispatchEvent(new Event("input"));
        await press("Enter");
        expect(wrapper.emitted("select")).toBeUndefined();
        await vi.advanceTimersByTimeAsync(300);
        await press("Enter");
        expect(wrapper.emitted("select")).toEqual([[all[2]]]);
    });

    test("Enter waits for the answer of the server", async () => {
        const { wrapper } = await open(true);
        const answer = deferred<typeof all>();
        await wrapper.setProps({ search: () => answer.promise });
        await press("Enter");
        await press("Enter");
        expect(wrapper.emitted("select")).toEqual([[all[0]]]);
        answer.resolve(all.slice(1));
        await flushPromises();
        await press("Enter");
        expect(wrapper.emitted("select")).toEqual([[all[0]], [all[1]]]);
    });

    test("can stay open to pick several items, Escape closes it", async () => {
        const { wrapper } = await open(true);
        await press("Enter");
        await press("ArrowDown");
        await press("Enter");
        expect(wrapper.emitted("select")).toEqual([[all[0]], [all[1]]]);
        await press("Escape");
        expect(input()).toBeNull();
    });
});

test("useAction reports the error until the next action", async () => {
    const { run, running, error } = useAction();
    const failed = run(() => Promise.reject(new Error("No permission")));
    expect(running.value).toBe(true);
    expect(await failed).toBeUndefined();
    expect(running.value).toBe(false);
    expect(error.value).toBe("No permission");
    expect(await run(async () => 1)).toBe(1);
    expect(error.value).toBeUndefined();
});

test("useLoading ignores the error and the result of an outdated action", async () => {
    const { run, running, error } = useLoading();
    const [first, second] = [deferred<number>(), deferred<number>()];
    const results = [run(() => first.promise), run(() => second.promise)];
    first.reject(new Error("No answer in time"));
    expect(await results[0]).toBeUndefined();
    expect([running.value, error.value]).toEqual([true, undefined]);
    second.resolve(2);
    expect(await results[1]).toBe(2);
    expect(running.value).toBe(false);
});

test("localSearch loads once for each opening, again after an error", async () => {
    const load = vi.fn(async () => ["Alpha", "Beta"]);
    const { reset, search } = localSearch(load, (query) => (item) => item.includes(query));
    load.mockRejectedValueOnce(new Error("There is no connection"));
    await expect(search("")).rejects.toThrow("There is no connection");
    expect(await search("")).toEqual(["Alpha", "Beta"]);
    expect(await search("Be")).toEqual(["Beta"]);
    expect(load).toHaveBeenCalledTimes(2);
    reset();
    await search("");
    expect(load).toHaveBeenCalledTimes(3);
});

test("relativeTime", () => {
    const now = Date.parse("2026-01-10T12:00:00Z");
    expect(relativeTime("2026-01-10T11:59:40Z", now)).toBe("just now");
    expect(relativeTime("2026-01-10T09:00:00Z", now)).toBe("3 hours ago");
    expect(relativeTime("2026-01-09T10:00:00Z", now)).toBe("yesterday");
});
