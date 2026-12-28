// @vitest-environment jsdom
import { flushPromises } from "@vue/test-utils";
import { expect, test } from "vitest";
import { api, comment, extension, issue, issueChanged, load, send, setUp, user } from "./webview.dom";

setUp();

test("says what to do without an issue, and that an issue is gone", async () => {
    api.currentIssueId.mockResolvedValueOnce(undefined);
    const { text } = await load();
    expect(text()).toContain("Select an issue in the list");
    extension.shown = undefined;
    await send({ kind: "event", name: "issueSelected", value: { issueId: "2" } });
    expect(api.load).toHaveBeenLastCalledWith("2");
    expect(text()).toContain("does not exist any more");
});

test("shows why loading failed and tries it again", async () => {
    api.load.mockRejectedValueOnce(new Error("There is no connection"));
    const { text, button } = await load();
    expect(text()).toContain("There is no connection");
    await button("Try Again").trigger("click");
    await flushPromises();
    expect(text()).toContain("Checkout fails");
    expect(text()).not.toContain("There is no connection");
});

test("only loads again if the shown issue may have changed", async () => {
    const { text } = await load();
    await issueChanged("2");
    expect(api.load).toHaveBeenCalledTimes(1);
    extension.shown = issue({ title: "Renamed" });
    await issueChanged(undefined);
    expect(text()).toContain("Renamed");
});

test("offers no changes without the permission", async () => {
    extension.shown = issue({
        canManage: false,
        canComment: false,
        description: comment({ id: "body", canEdit: false }),
        comments: [comment({ canEdit: false })]
    });
    const { wrapper, text } = await load();
    expect(text()).toMatch(/Open.*Bug.*Shop/s);
    expect(wrapper.find("select, input, textarea").exists()).toBe(false);
    const buttons = wrapper.findAll("button").map((button) => button.attributes("title") ?? button.text());
    expect(buttons.filter((name) => /\b(add|remove|edit|create|assign|answer|delete|write)\b/i.test(name))).toEqual([]);
});

test("shows an error next to the picker and the saved value again", async () => {
    api.setState.mockRejectedValueOnce(new Error("No permission"));
    const { wrapper } = await load();
    const select = wrapper.find<HTMLSelectElement>("select[aria-label=State]");
    await select.setValue("done");
    await flushPromises();
    expect(api.setState).toHaveBeenCalledWith("1", "done");
    expect(select.element.value).toBe("open");
    expect(select.element.parentElement!.textContent).toContain("No permission");
});

test("a comment being written survives hiding the view and changes by others", async () => {
    const first = await load();
    await first.button("Answer").trigger("click");
    await first.editor().setValue("My answer");
    first.wrapper.unmount();

    const { button, editor } = await load();
    expect(editor().element.value).toBe("My answer");
    extension.shown = issue({ comments: [comment({}), comment({ id: "new", text: "Another one" })] });
    await issueChanged("1");
    expect(editor().element.value).toBe("My answer");

    api.addComment.mockRejectedValueOnce(new Error("There is no connection"));
    await button("Comment").trigger("submit");
    await flushPromises();
    expect(editor().element.value).toBe("My answer");
    await button("Comment").trigger("submit");
    await flushPromises();
    expect(api.addComment).toHaveBeenLastCalledWith("1", { text: "My answer", answersId: "comment", artefactIds: [] });
    expect(editor().exists()).toBe(false);
});

test("warns if somebody else changed the edited text", async () => {
    const artefact = (id: string) => ({ id, file: id, from: null, to: null, trackableId: "shop", label: id });
    extension.shown = issue({ comments: [comment({ artefacts: [artefact("a.ts"), artefact("b.ts")] })] });
    const { wrapper, text, button, editor } = await load();
    await button("Edit").trigger("click");
    await editor().setValue("Mine");
    await button("Remove a.ts").trigger("click");
    expect(text()).not.toContain("changed in the meantime");

    extension.shown = issue({ comments: [{ ...extension.shown.comments[0], text: "Theirs" }] });
    await issueChanged("1");
    expect(text()).toContain("changed in the meantime");
    expect(editor().element.value).toBe("Mine");
    await wrapper.find(".comment-editor").trigger("submit");
    await flushPromises();
    expect(api.updateComment).toHaveBeenCalledWith("1", "comment", {
        text: "Mine",
        addedArtefactIds: [],
        removedArtefactIds: ["a.ts"]
    });
});

test("asks before a comment is deleted", async () => {
    const { wrapper, button } = await load();
    await button("Delete").trigger("click");
    expect(api.deleteComment).not.toHaveBeenCalled();
    await wrapper.find(".confirm button").trigger("click");
    expect(api.deleteComment).toHaveBeenCalledWith("1", "comment");
});

test("waits for the changed issue, so the old value does not come back", async () => {
    api.setTitle.mockImplementationOnce(async (_issue, title) => {
        extension.shown = issue({ title: title as string });
        await issueChanged("1");
    });
    const { wrapper, button } = await load();
    await button("Edit title").trigger("click");
    await wrapper.find("input[aria-label=Title]").setValue("New title");
    await wrapper.find(".title-form").trigger("submit");
    await flushPromises();
    expect(wrapper.find("h1").text()).toBe("New title");
    expect(api.load).toHaveBeenCalledTimes(2);
});

test("loads the history only on demand and sorts it between the comments", async () => {
    api.history.mockResolvedValue([
        { id: "h1", createdAt: "2025-12-31T00:00:00Z", createdBy: user, text: "changed the title" },
        { id: "h2", createdAt: "2026-01-02T00:00:00Z", createdBy: user, text: "added the label ux" }
    ]);
    const { button, text } = await load();
    expect(api.history).not.toHaveBeenCalled();
    await button("Show the history").trigger("click");
    await flushPromises();
    expect(text()).toMatch(/changed the title.*A comment.*added the label ux/s);
});

test("remembers which sections are closed", async () => {
    const closed = async () => {
        const { wrapper } = await load();
        const toggle = wrapper.findAll("button[aria-expanded]").find((button) => button.text().startsWith("Labels"))!;
        return { wrapper, toggle, expanded: toggle.attributes("aria-expanded") };
    };
    const { wrapper, toggle, expanded } = await closed();
    expect(expanded).toBe("true");
    await toggle.trigger("click");
    wrapper.unmount();
    expect((await closed()).expanded).toBe("false");
});
