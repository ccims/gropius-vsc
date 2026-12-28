import { expect, test } from "vitest";
import { format, formattings } from "../../../src/webview/ui/markdownFormatting";

function apply(title: string, text: string, start: number, end: number) {
    const change = format(
        text,
        start,
        end,
        formattings.find((formatting) => formatting.title === title)!
    );
    const result = text.slice(0, change.start) + change.replacement + text.slice(change.end);
    return { result, selected: result.slice(...change.selection) };
}

test("wraps the selection and keeps it selected", () => {
    expect(apply("Bold", "a word", 2, 6)).toEqual({ result: "a **word**", selected: "word" });
});

test("puts the cursor between the marks if nothing is selected", () => {
    expect(apply("Code", "a ", 2, 2)).toEqual({ result: "a ``", selected: "" });
});

test("makes a block of several lines of code", () => {
    expect(apply("Code", "a\nb", 0, 3)).toEqual({ result: "```\na\nb\n```", selected: "a\nb" });
});

test("marks all selected lines from their start", () => {
    expect(apply("Task list", "x\none\ntwo", 4, 8).result).toBe("x\n- [ ] one\n- [ ] two");
    expect(apply("List", "\none", 0, 0).result).toBe("- \none");
});
