import { describe, expect, it } from "vitest";
import { changesLineCount, shiftLines, toTextChange } from "../../../src/extension/artefacts/lineShift";
import { LineTracker } from "../../../src/extension/artefacts/lineTracker";
import { selectedLines } from "../../../src/extension/artefacts/model";

/** Positions like in VS Code: they start at 0 */
function edit(startLine: number, startCharacter: number, endLine: number, endCharacter: number, text: string) {
    return toTextChange({
        range: {
            start: { line: startLine, character: startCharacter },
            end: { line: endLine, character: endCharacter }
        },
        text
    });
}

const lines = { from: 10, to: 20 };

describe("shiftLines", () => {
    it.each([
        ["a line inserted above", edit(2, 0, 2, 0, "new\n"), 11, 21],
        ["Windows line breaks", edit(2, 0, 2, 0, "a\r\nb\r\n"), 12, 22],
        ["lines deleted above", edit(2, 0, 5, 0, ""), 7, 17],
        ["Enter at the start of the first line", edit(9, 0, 9, 0, "\n"), 11, 21],
        ["Enter at the end of the line above", edit(8, 5, 8, 5, "\n    "), 11, 21],
        ["the first line joined with the one above", edit(8, 5, 9, 0, ""), 9, 19],
        ["typing in the first line", edit(9, 0, 9, 3, "abc"), 10, 20],
        ["a line inserted inside", edit(14, 3, 14, 3, "\n"), 10, 21],
        ["lines deleted inside", edit(12, 0, 15, 0, ""), 10, 17],
        ["Enter at the end of the last line", edit(19, 8, 19, 8, "\n  "), 10, 20],
        ["the last line joined with the next one", edit(19, 8, 20, 0, ""), 10, 20],
        ["lines inserted below", edit(20, 0, 20, 0, "x\ny\n"), 10, 20],
        ["lines deleted over the start", edit(5, 0, 12, 0, ""), 6, 13],
        ["lines deleted over the end", edit(15, 0, 25, 0, ""), 10, 15],
        ["all of its lines replaced by fewer", edit(9, 0, 20, 0, "a\nb\n"), 10, 11],
        ["the whole file replaced by a formatter", edit(0, 0, 40, 0, "x\n".repeat(38)), 10, 20],
        ["the whole file replaced by a short one", edit(0, 0, 40, 0, "a\nb\nc"), 3, 3]
    ])("%s", (_, change, from, to) => {
        expect(shiftLines(lines, change)).toEqual({ from, to });
    });

    it("moves a single line down with Enter at its start", () => {
        expect(shiftLines({ from: 3, to: 3 }, edit(2, 0, 2, 0, "\n"))).toEqual({ from: 4, to: 4 });
    });

    it("knows which changes matter", () => {
        expect(changesLineCount(edit(1, 0, 1, 4, "word"))).toBe(false);
        expect(changesLineCount(edit(1, 0, 2, 0, ""))).toBe(true);
        expect(changesLineCount(edit(1, 0, 1, 0, "\n"))).toBe(true);
    });
});

describe("LineTracker", () => {
    const artefact = { id: "a", lines };

    it("applies all changes of an event to the text before it", () => {
        const tracker = new LineTracker();
        // in the coordinates before the event: the second one is inside, although the first one moves it out
        tracker.change("f", [artefact], [edit(0, 0, 5, 0, ""), edit(18, 0, 19, 0, "")], false);
        expect(tracker.current("f", artefact)).toEqual({ from: 5, to: 14 });
        expect(tracker.current("other", artefact)).toEqual(lines);
    });

    it("gets deleted lines back with undo", () => {
        const tracker = new LineTracker();
        tracker.change("f", [artefact], [edit(9, 0, 20, 0, "")], false);
        tracker.change("f", [artefact], [edit(0, 0, 0, 0, "\n")], false);
        tracker.change("f", [artefact], [edit(0, 0, 1, 0, "")], true);
        tracker.change("f", [artefact], [edit(9, 0, 9, 0, "x\n".repeat(11))], true);
        expect(tracker.current("f", artefact)).toEqual(lines);
    });

    it("keeps moved lines when they are stored, and later changes", () => {
        const tracker = new LineTracker();
        const stored = { ...artefact };
        tracker.move("f", stored, { from: 11, to: 21 });
        tracker.change("f", [stored], [edit(0, 0, 0, 0, "\n")], false);
        tracker.stored("a", { from: 11, to: 21 });
        stored.lines = { from: 11, to: 21 };
        expect(tracker.current("f", stored)).toEqual({ from: 12, to: 22 });
    });

    it("prefers lines somebody else stored", () => {
        const tracker = new LineTracker();
        tracker.move("f", artefact, { from: 11, to: 21 });
        const changed = { id: "a", lines: { from: 30, to: 31 } };
        expect(tracker.current("f", changed)).toEqual(changed.lines);
        tracker.change("f", [changed], [edit(0, 0, 0, 0, "\n")], false);
        expect(tracker.current("f", changed)).toEqual({ from: 31, to: 32 });
    });

    it("forgets closed files", () => {
        const tracker = new LineTracker();
        tracker.move("f", artefact, { from: 11, to: 21 });
        expect(tracker.forget("f")).toBe(true);
        expect(tracker.forget("f")).toBe(false);
        expect(tracker.current("f", artefact)).toEqual(lines);
    });
});

describe("selectedLines", () => {
    it("does not count the line after selected whole lines", () => {
        expect(selectedLines({ start: { line: 4 }, end: { line: 7, character: 0 } })).toEqual({ from: 5, to: 7 });
        expect(selectedLines({ start: { line: 4 }, end: { line: 7, character: 1 } })).toEqual({ from: 5, to: 8 });
        expect(selectedLines({ start: { line: 4 }, end: { line: 4, character: 0 } })).toEqual({ from: 5, to: 5 });
    });
});
