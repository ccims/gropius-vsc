import { sameLines } from "./model";
import type { ArtefactIssue, LineRange, PlacedArtefact } from "./model";

/** The artefacts that start on the same line: a line only has space for one icon */
export interface LineMark {
    line: number;
    artefacts: PlacedArtefact[];
    /** Without duplicates, open ones first */
    issues: ArtefactIssue[];
}

export function markLines(artefacts: PlacedArtefact[]): LineMark[] {
    const byLine = groupBy(artefacts, ({ current }) => current?.from ?? 1);
    return [...byLine]
        .map(([line, artefacts]) => ({ line, artefacts, issues: issuesOf(artefacts) }))
        .sort((a, b) => a.line - b.line);
}

export function issuesOf(artefacts: PlacedArtefact[]): ArtefactIssue[] {
    const issues = new Map(artefacts.flatMap(({ issues }) => issues.map((issue) => [issue.id, issue])));
    return [...issues.values()].sort((a, b) => Number(b.isOpen) - Number(a.isOpen) || a.title.localeCompare(b.title));
}

/** @returns the ranges without overlaps, otherwise a transparent colour would be drawn several times */
export function mergeRanges(ranges: LineRange[]): LineRange[] {
    const merged: LineRange[] = [];
    for (const range of ranges.toSorted((a, b) => a.from - b.from)) {
        const last = merged.at(-1);
        if (last && range.from <= last.to + 1) {
            last.to = Math.max(last.to, range.to);
        } else {
            merged.push({ ...range });
        }
    }
    return merged;
}

export function isMoved({ lines, current }: PlacedArtefact): boolean {
    return !sameLines(lines, current);
}

export function groupBy<K, T>(items: T[], keyOf: (item: T) => K): Map<K, T[]> {
    const groups = new Map<K, T[]>();
    for (const item of items) {
        const key = keyOf(item);
        const group = groups.get(key);
        if (group) {
            group.push(item);
        } else {
            groups.set(key, [item]);
        }
    }
    return groups;
}
