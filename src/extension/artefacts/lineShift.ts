import type { LineRange } from "./model";

interface TextPosition {
    line: number;
    character: number;
}

/** A replaced part of a text; the positions start at 0 like those of VS Code */
export interface TextChange {
    start: TextPosition;
    /** Of the replaced text */
    end: TextPosition;
    /** Of the new text */
    newEnd: TextPosition;
    /** The new text starts with a line break */
    startsWithBreak: boolean;
}

export function toTextChange(change: { range: { start: TextPosition; end: TextPosition }; text: string }): TextChange {
    const { start, end } = change.range;
    const lines = change.text.split(/\r\n|\r|\n/);
    const lastLength = lines[lines.length - 1].length;
    return {
        start: { line: start.line, character: start.character },
        end: { line: end.line, character: end.character },
        newEnd: {
            line: start.line + lines.length - 1,
            character: lines.length === 1 ? start.character + lastLength : lastLength
        },
        startsWithBreak: lines.length > 1 && lines[0] === ""
    };
}

/** @returns the change that takes this one back */
export function inverse({ start, end, newEnd }: TextChange): TextChange {
    return { start, end: newEnd, newEnd: end, startsWithBreak: false };
}

export function sameChange(a: TextChange, b: TextChange): boolean {
    return compare(a.start, b.start) === 0 && compare(a.end, b.end) === 0 && compare(a.newEnd, b.newEnd) === 0;
}

/** Other changes cannot move the lines of an artefact */
export function changesLineCount({ start, end, newEnd }: TextChange): boolean {
    return end.line !== start.line || newEnd.line !== start.line;
}

/** @returns where the lines are after the change */
export function shiftLines(lines: LineRange, change: TextChange): LineRange {
    const { start, end, newEnd } = change;
    // the range reaches from the start of its first line to the start of the line after it
    const first = { line: lines.from - 1, character: 0 };
    const after = { line: lines.to, character: 0 };
    const isInsertion = compare(start, end) === 0;

    if (isInsertion && change.startsWithBreak && start.line === lines.to - 1 && start.character > 0) {
        // Enter at the end of the last line: what is written there does not belong to the range
        return lines;
    }
    const startsBefore = compare(start, first);
    const endsAfter = compare(end, after);
    if (startsBefore <= 0 && endsAfter >= 0 && (startsBefore < 0 || endsAfter > 0)) {
        // All of it was replaced together with other text, for example by a formatter: the best guess is the same place
        const lastLine = Math.max(start.line, newEnd.character === 0 ? newEnd.line - 1 : newEnd.line);
        const clamp = (line: number) => Math.min(Math.max(line, start.line + 1), lastLine + 1);
        return { from: clamp(lines.from), to: clamp(lines.to) };
    }

    const newFirst = move(first, change, isInsertion ? newEnd : first, newEnd);
    const newAfter = move(after, change, after, start);
    const from = newFirst.line + 1;
    return { from, to: Math.max(from, newAfter.character === 0 ? newAfter.line : newAfter.line + 1) };
}

/**
 * @param atStart the result if the position is where the change starts
 * @param inside the result if the text around the position was replaced
 */
function move(
    position: TextPosition,
    { start, end, newEnd }: TextChange,
    atStart: TextPosition,
    inside: TextPosition
): TextPosition {
    const toStart = compare(position, start);
    if (toStart < 0) {
        return position;
    }
    if (toStart === 0) {
        return atStart;
    }
    if (compare(position, end) < 0) {
        return inside;
    }
    return {
        line: position.line + newEnd.line - end.line,
        character:
            position.line === end.line ? newEnd.character + position.character - end.character : position.character
    };
}

function compare(a: TextPosition, b: TextPosition): number {
    return a.line - b.line || a.character - b.character;
}
