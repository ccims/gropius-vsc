/** Lines of a file like in the API: the first one is 1, both ends belong to the range */
export interface LineRange {
    from: number;
    to: number;
}

export interface ArtefactIssue {
    id: string;
    title: string;
    type: string;
    /** Data of an SVG path in a view box of 24 x 24 */
    iconPath: string;
    state: string;
    isOpen: boolean;
}

export interface Artefact {
    id: string;
    /** The stored address */
    file: string;
    /** The stored lines, undefined if the artefact stands for the whole file */
    lines: LineRange | undefined;
    trackableId: string;
    /** The user may change it */
    editable: boolean;
    issues: ArtefactIssue[];
}

/** An artefact in a file of the workspace */
export interface PlacedArtefact extends Artefact {
    /** Where the stored lines are now: they move with the text while the file is edited */
    current: LineRange | undefined;
}

export function sameLines(a: LineRange | undefined, b: LineRange | undefined): boolean {
    return a?.from === b?.from && a?.to === b?.to;
}

export function linesLabel({ from, to }: LineRange): string {
    return from === to ? `line ${from}` : `lines ${from}–${to}`;
}

export function toLineRange(from: number | null | undefined, to: number | null | undefined): LineRange | undefined {
    if (from == null) {
        return undefined;
    }
    const first = Math.max(1, from);
    return { from: first, to: Math.max(first, to ?? first) };
}

export function plural(count: number, noun: string): string {
    return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

export function selectedLines({
    start,
    end
}: {
    start: { line: number };
    end: { line: number; character: number };
}): LineRange {
    // whole lines are selected up to the start of the next one
    const last = end.character === 0 && end.line > start.line ? end.line - 1 : end.line;
    return { from: start.line + 1, to: last + 1 };
}
