import { inverse, sameChange, shiftLines } from "./lineShift";
import type { TextChange } from "./lineShift";
import { sameLines } from "./model";
import type { LineRange } from "./model";

interface TrackedArtefact {
    id: string;
    lines: LineRange | undefined;
}

interface Position {
    /** What the server had when the position was derived from it */
    stored: LineRange;
    current: LineRange;
    /** Changes that removed a part of the range, to get it back when they are undone */
    cuts: { undoneBy: TextChange; lines: LineRange }[];
}

/** Knows where the lines of artefacts are in the files that were edited since they were opened */
export class LineTracker {
    private readonly files = new Map<string, Map<string, Position>>();

    current(file: string, artefact: TrackedArtefact): LineRange | undefined {
        const position = this.files.get(file)?.get(artefact.id);
        // somebody else changed the stored lines: they are right, not what was derived from the old ones
        return position && sameLines(position.stored, artefact.lines) ? position.current : artefact.lines;
    }

    change(file: string, artefacts: readonly TrackedArtefact[], changes: TextChange[], isUndo: boolean): void {
        // positions of an event are those before all of its changes: from the end to the start none affects another
        const ordered = changes.toSorted(
            (a, b) => b.start.line - a.start.line || b.start.character - a.start.character
        );
        for (const artefact of artefacts) {
            const lines = this.current(file, artefact);
            if (!lines || !artefact.lines) {
                continue;
            }
            const position = this.files.get(file)?.get(artefact.id);
            const cuts = position?.current === lines ? position.cuts : [];
            const current = ordered.reduce((range, change) => applyChange(range, change, cuts, isUndo), lines);
            if (cuts.length > 0 || !sameLines(current, lines)) {
                this.set(file, artefact.id, { stored: artefact.lines, current, cuts });
            }
        }
    }

    move(file: string, artefact: TrackedArtefact, current: LineRange): void {
        if (artefact.lines) {
            this.set(file, artefact.id, { stored: artefact.lines, current, cuts: [] });
        }
    }

    /** The server got these lines. The file may have been edited since then, so the current ones stay. */
    stored(id: string, lines: LineRange): void {
        for (const positions of this.files.values()) {
            const position = positions.get(id);
            if (position) {
                position.stored = lines;
            }
        }
    }

    /**
     * The file was closed: the stored lines are the best knowledge again
     * @returns whether something was known about the file
     */
    forget(file: string): boolean {
        return this.files.delete(file);
    }

    private set(file: string, id: string, position: Position): void {
        const positions = this.files.get(file) ?? new Map<string, Position>();
        positions.set(id, position);
        this.files.set(file, positions);
    }
}

function applyChange(lines: LineRange, change: TextChange, cuts: Position["cuts"], isUndo: boolean): LineRange {
    const undone = isUndo ? cuts.findLastIndex(({ undoneBy }) => sameChange(undoneBy, change)) : -1;
    if (undone >= 0) {
        return cuts.splice(undone)[0].lines;
    }
    const shifted = shiftLines(lines, change);
    const undoneBy = inverse(change);
    if (!sameLines(shiftLines(shifted, undoneBy), lines)) {
        cuts.push({ undoneBy, lines });
    }
    return shifted;
}
