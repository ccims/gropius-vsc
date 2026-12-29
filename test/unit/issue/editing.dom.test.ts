// @vitest-environment jsdom
import { flushPromises } from "@vue/test-utils";
import { expect, test } from "vitest";
import { deferred } from "../deferred";
import { api, extension, issue, issueChanged, load, send, setUp } from "./webview.dom";

setUp();

/** A call the test answers itself */
function answerLater(call: { mockImplementationOnce(run: () => Promise<void>): unknown }) {
    const { promise, resolve, reject } = deferred<void>();
    call.mockImplementationOnce(() => promise);
    const then = (answer: () => void) => async () => {
        answer();
        await flushPromises();
    };
    return { succeed: then(resolve), fail: then(() => reject(new Error("No permission"))) };
}

const tags = { name: "tags", schema: { elements: { type: "string" } }, value: ["a"] };

test("a refresh keeps what is typed in a field", async () => {
    const note = { name: "note", schema: { type: "string" }, value: "old" };
    extension.shown = issue({ fields: [note] });
    const { wrapper } = await load();
    const input = wrapper.find<HTMLInputElement>(".field input");
    input.element.value = "new te";
    await input.trigger("input");
    extension.shown = issue({ title: "Renamed", fields: [structuredClone(note)] });
    await issueChanged("1");
    expect(wrapper.find("h1").text()).toBe("Renamed");
    expect(input.element.value).toBe("new te");

    extension.shown = issue({ fields: [{ ...note, value: "by somebody else" }] });
    await issueChanged("1");
    expect(input.element.value).toBe("by somebody else");
});

test("a field that is entered as JSON survives hiding the view, also while it is not valid", async () => {
    extension.shown = issue({ fields: [tags] });
    const first = await load();
    await first.button("Edit tags").trigger("click");
    await first.wrapper.find(".parts textarea").setValue('["a", ');
    first.wrapper.unmount();

    const { wrapper, button } = await load();
    const textarea = wrapper.find<HTMLTextAreaElement>(".parts textarea");
    expect(textarea.element.value).toBe('["a", ');
    expect(button("Save").attributes("disabled")).toBeDefined();
    await textarea.setValue('["a", "b"]');
    await wrapper.find(".parts").trigger("submit");
    await flushPromises();
    expect(api.setField).toHaveBeenCalledWith("1", "tags", ["a", "b"]);
    expect(wrapper.find(".parts").exists()).toBe(false);
});

test("a new label survives hiding the view and belongs to its issue", async () => {
    extension.shown = issue({ canCreateLabelsOn: [{ id: "shop", name: "Shop" }] });
    const first = await load();
    await first.button("Create a label").trigger("click");
    await first.wrapper.find(".new-label input[aria-label=Name]").setValue("urgent");
    first.wrapper.unmount();

    const { wrapper } = await load();
    const name = () => wrapper.find<HTMLInputElement>(".new-label input[aria-label=Name]");
    expect(name().element.value).toBe("urgent");
    extension.shown = issue({ id: "2" });
    await send({ kind: "event", name: "issueSelected", value: { issueId: "2" } });
    expect(name().exists()).toBe(false);
});

test("a comment cannot be changed while it is sent", async () => {
    const { wrapper, button, editor } = await load();
    await button("Write a comment").trigger("click");
    await editor().setValue("Mine");
    const answer = answerLater(api.addComment);
    await wrapper.find(".comment-editor").trigger("submit");
    expect(editor().element.readOnly).toBe(true);
    expect(button("Bold").attributes("disabled")).toBeDefined();
    await answer.fail();
    expect(editor().element.readOnly).toBe(false);
    expect(editor().element.value).toBe("Mine");
});

test("a picker keeps the focus while it saves, the last choice counts", async () => {
    const { wrapper } = await load();
    const select = wrapper.find<HTMLSelectElement>("select[aria-label=Type]");
    select.element.focus();
    const answer = answerLater(api.setType);
    await select.setValue("task");
    expect(select.element.disabled).toBe(false);
    await select.setValue("bug");
    await select.setValue("task");
    await issueChanged("1");
    expect(select.element.value).toBe("task");
    expect(api.setType).toHaveBeenCalledTimes(1);
    await answer.succeed();
    expect(api.setType.mock.calls).toEqual([
        ["1", "task"],
        ["1", "task"]
    ]);
    expect(document.activeElement).toBe(select.element);
});

test("the focus moves to the next label, then to the button to add one", async () => {
    const label = (name: string) => ({ id: name, name, description: "", color: "#ff0000" });
    extension.shown = issue({ labels: [label("a"), label("b")] });
    const { button } = await load();
    for (const [name, next] of [
        ["a", "Remove the label b"],
        ["b", "Add a label"]
    ]) {
        api.removeLabel.mockImplementationOnce(async () => {
            extension.shown = issue({ labels: extension.shown!.labels.filter(({ id }) => id !== name) });
            await issueChanged("1");
        });
        button(`Remove the label ${name}`).element.focus();
        await button(`Remove the label ${name}`).trigger("click");
        await flushPromises();
        expect(document.activeElement!.getAttribute("title")).toBe(next);
    }
});

test("the error of the issue before is not shown", async () => {
    const answer = deferred<undefined>();
    api.load.mockImplementationOnce(() => answer.promise);
    const { wrapper, text } = await load();
    extension.shown = issue({ id: "2", title: "Another issue" });
    await send({ kind: "event", name: "issueSelected", value: { issueId: "2" } });
    answer.reject(new Error("No answer in time"));
    await flushPromises();
    expect(text()).toContain("Another issue");
    expect(wrapper.find("[role=alert]").exists()).toBe(false);
});
