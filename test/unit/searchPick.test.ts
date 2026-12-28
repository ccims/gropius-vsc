import { afterEach, beforeEach, expect, test, vi } from "vitest";
import * as vscode from "vscode";
import { searchPick } from "../../src/extension/searchPick";
import * as stub from "./vscode";

const showError = vi.spyOn(vscode.window, "showErrorMessage");
let pick: ReturnType<typeof createPick>;

function createPick() {
    const [changed, accepted, hidden] = [
        new stub.EventEmitter<string>(),
        new stub.EventEmitter<void>(),
        new stub.EventEmitter<void>()
    ];
    return {
        items: [] as vscode.QuickPickItem[],
        busy: false,
        /** Like VS Code, which always selects the first item */
        get selectedItems() {
            return this.items.slice(0, 1);
        },
        onDidChangeValue: changed.event,
        onDidAccept: accepted.event,
        onDidHide: hidden.event,
        show: vi.fn(),
        dispose: vi.fn(),
        type: (text: string) => changed.fire(text),
        enter: () => accepted.fire(),
        hide: () => hidden.fire()
    };
}

beforeEach(() => {
    vi.useFakeTimers();
    showError.mockClear();
    pick = createPick();
    Object.assign(vscode.window, { createQuickPick: () => pick });
});
afterEach(() => void vi.useRealTimers());

const labels = () => pick.items.map(({ label }) => label);
const open = (search: (text: string) => Promise<vscode.QuickPickItem[]>, actions?: vscode.QuickPickItem[]) => {
    const picked = vi.fn();
    void searchPick({ title: "", placeholder: "", actions, search }).then(picked);
    return picked;
};

test("Enter never takes a result of the text before", async () => {
    const picked = open(async (text) => {
        await new Promise((resolve) => setTimeout(resolve, 100));
        return [{ label: `result of "${text}"` }];
    });
    await vi.advanceTimersByTimeAsync(100);
    expect(labels()).toEqual(['result of ""']);
    pick.type("new");
    pick.enter();
    await vi.advanceTimersByTimeAsync(300);
    pick.enter();
    expect(picked).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(100);
    pick.enter();
    await vi.advanceTimersByTimeAsync(0);
    expect(picked).toHaveBeenCalledWith(expect.objectContaining({ label: 'result of "new"' }));
    expect(pick.dispose).toHaveBeenCalled();
});

test("ignores the answer to a text that was changed in the meantime", async () => {
    const answers = new Map<string, (items: vscode.QuickPickItem[]) => void>();
    open((text) => new Promise((resolve) => answers.set(text, resolve)));
    pick.type("new");
    answers.get("")!([{ label: "old" }]);
    await vi.advanceTimersByTimeAsync(250);
    expect([labels(), pick.busy]).toEqual([[], true]);
    answers.get("new")!([{ label: "new" }]);
    await vi.advanceTimersByTimeAsync(0);
    expect([labels(), pick.busy]).toEqual([["new"], false]);
});

test("stays open if a search fails, and still offers the actions", async () => {
    const picked = open(
        async (text) => {
            if (text === "") throw new Error("offline");
            return [{ label: "found" }];
        },
        [{ label: "Remove" }]
    );
    await vi.advanceTimersByTimeAsync(0);
    expect(showError).toHaveBeenCalledWith("offline");
    expect(labels()).toEqual(["Remove"]);
    pick.type("a");
    await vi.advanceTimersByTimeAsync(250);
    expect(labels()).toEqual(["found"]);
    pick.hide();
    await vi.advanceTimersByTimeAsync(0);
    expect(picked).toHaveBeenCalledWith(undefined);
});
