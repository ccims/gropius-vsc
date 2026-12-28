import { describe, expect, it } from "vitest";
import { issuesIcon } from "../../../src/extension/artefacts/icons";
import { markLines, mergeRanges } from "../../../src/extension/artefacts/lineMarks";
import type { ArtefactIssue, LineRange, PlacedArtefact } from "../../../src/extension/artefacts/model";

function issue(title: string, isOpen: boolean): ArtefactIssue {
    return { id: title, title, isOpen, state: isOpen ? "Open" : "Closed", type: "Bug", iconPath: "M0 0" };
}

function artefact(current: LineRange | undefined, ...issues: ArtefactIssue[]): PlacedArtefact {
    return { id: "a", file: "", lines: current, current, trackableId: "", editable: true, issues };
}

describe("markLines", () => {
    it("makes one mark for all artefacts that start on a line", () => {
        const [open, closed] = [issue("b", true), issue("a", false)];
        const marks = markLines([
            artefact({ from: 7, to: 9 }, closed),
            artefact({ from: 3, to: 3 }, closed),
            artefact({ from: 7, to: 7 }, closed, open)
        ]);
        expect(marks.map(({ line, issues }) => [line, issues])).toEqual([
            [3, [closed]],
            [7, [open, closed]]
        ]);
        expect(marks[1].artefacts).toHaveLength(2);
    });

    it("marks the first line for a whole file", () => {
        expect(markLines([artefact(undefined)])[0].line).toBe(1);
    });
});

it("merges overlapping and adjacent ranges", () => {
    const ranges = [
        { from: 10, to: 12 },
        { from: 1, to: 5 },
        { from: 2, to: 3 },
        { from: 6, to: 7 }
    ];
    expect(mergeRanges(ranges)).toEqual([
        { from: 1, to: 7 },
        { from: 10, to: 12 }
    ]);
    expect(ranges[1]).toEqual({ from: 1, to: 5 });
});

describe("issuesIcon", () => {
    const svg = (...issues: ArtefactIssue[]) =>
        Buffer.from(issuesIcon(issues).replace("data:image/svg+xml;base64,", ""), "base64").toString();

    it("shows the state and whether there are more issues", () => {
        expect(svg(issue("a", true))).toContain('fill="#00BA39" d="M0 0"');
        expect(svg(issue("a", false))).toContain("#FF0036");
        expect(svg(issue("a", true))).not.toContain("circle");
        expect(svg(issue("a", true), issue("b", false))).toContain("circle");
    });

    it("does not let the template add elements", () => {
        expect(svg({ ...issue("a", true), iconPath: '"/><script>' })).not.toContain("<script>");
    });
});
