export interface Formatting {
    icon: string;
    title: string;
    /** Around the selected text */
    wrap?: [before: string, after: string];
    /** In front of every selected line */
    line?: string;
}

export const formattings: Formatting[] = [
    { icon: "bold", title: "Bold", wrap: ["**", "**"] },
    { icon: "italic", title: "Italic", wrap: ["_", "_"] },
    { icon: "code", title: "Code", wrap: ["`", "`"] },
    { icon: "link", title: "Link", wrap: ["[", "](https://)"] },
    { icon: "quote", title: "Quote", line: "> " },
    { icon: "list-unordered", title: "List", line: "- " },
    { icon: "tasklist", title: "Task list", line: "- [ ] " }
];

export interface TextChange {
    /** The range of the old text that is replaced */
    start: number;
    end: number;
    replacement: string;
    /** What is selected in the new text */
    selection: [start: number, end: number];
}

/** Several selected lines of code become a code block */
export function format(text: string, start: number, end: number, { wrap, line }: Formatting): TextChange {
    if (line !== undefined) {
        const lineStart = text.slice(0, start).lastIndexOf("\n") + 1;
        const replacement = text
            .slice(lineStart, end)
            .split("\n")
            .map((content) => line + content)
            .join("\n");
        const newEnd = lineStart + replacement.length;
        return { start: lineStart, end, replacement, selection: [start === end ? newEnd : lineStart, newEnd] };
    }
    const selected = text.slice(start, end);
    const [before, after] = wrap![0] === "`" && selected.includes("\n") ? ["```\n", "\n```"] : wrap!;
    return {
        start,
        end,
        replacement: before + selected + after,
        selection: [start + before.length, end + before.length]
    };
}
