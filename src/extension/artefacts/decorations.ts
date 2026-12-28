import * as vscode from "vscode";
import type { ArtefactStore } from "./artefactStore";
import { markHover } from "./hover";
import { closedColor, issuesIcon, openColor } from "./icons";
import { groupBy, markLines, mergeRanges } from "./lineMarks";
import type { LineRange, PlacedArtefact } from "./model";

const setting = "gropius.artefacts.showInEditor";

/** Marks the lines of artefacts in all visible editors */
export class ArtefactDecorations implements vscode.Disposable {
    private readonly highlight = vscode.window.createTextEditorDecorationType({
        isWholeLine: true,
        rangeBehavior: vscode.DecorationRangeBehavior.ClosedClosed,
        // the colour of themes for highlighted ranges is a bright yellow in light ones, too much for permanent marks
        light: { backgroundColor: "#0000000a" },
        dark: { backgroundColor: "#ffffff0b" }
    });
    private readonly openRuler = rulerDecoration(openColor);
    private readonly closedRuler = rulerDecoration(closedColor);
    /** By address of the icon: VS Code needs a type for every icon */
    private readonly icons = new Map<string, vscode.TextEditorDecorationType>();
    private readonly disposables: vscode.Disposable[];

    constructor(private readonly store: ArtefactStore) {
        this.disposables = [
            this.highlight,
            this.openRuler,
            this.closedRuler,
            store.onDidChange(() => this.showAll()),
            vscode.window.onDidChangeVisibleTextEditors(() => this.showAll()),
            vscode.workspace.onDidChangeConfiguration((event) => {
                if (event.affectsConfiguration(setting)) {
                    this.showAll();
                }
            })
        ];
        this.showAll();
    }

    dispose(): void {
        vscode.Disposable.from(...this.disposables, ...this.icons.values()).dispose();
    }

    private showAll(): void {
        const enabled = vscode.workspace.getConfiguration().get<boolean>(setting, true);
        for (const editor of vscode.window.visibleTextEditors) {
            this.show(editor, enabled ? this.store.at(editor.document.uri) : []);
        }
    }

    private show(editor: vscode.TextEditor, artefacts: PlacedArtefact[]): void {
        const { lineCount } = editor.document;
        // another version of the file can be shorter
        const visible = artefacts.filter(({ current }) => !current || current.from <= lineCount);
        const isOpen = ({ issues }: PlacedArtefact) => issues.some((issue) => issue.isOpen);
        const ranges = (selected: PlacedArtefact[]) =>
            mergeRanges(selected.flatMap(({ current }) => current ?? [])).map(toRange);

        editor.setDecorations(this.highlight, ranges(visible));
        editor.setDecorations(this.openRuler, ranges(visible.filter(isOpen)));
        editor.setDecorations(
            this.closedRuler,
            ranges(visible.filter((artefact) => artefact.issues.length > 0 && !isOpen(artefact)))
        );

        const marks = groupBy(markLines(visible), ({ issues }) => issuesIcon(issues));
        for (const icon of marks.keys()) {
            this.iconDecoration(icon);
        }
        for (const [icon, decoration] of this.icons) {
            editor.setDecorations(
                decoration,
                (marks.get(icon) ?? []).map((mark) => ({
                    range: toRange({ from: mark.line, to: mark.line }),
                    hoverMessage: markHover(mark)
                }))
            );
        }
    }

    private iconDecoration(icon: string): void {
        if (!this.icons.has(icon)) {
            const type = vscode.window.createTextEditorDecorationType({
                isWholeLine: true,
                rangeBehavior: vscode.DecorationRangeBehavior.ClosedClosed,
                gutterIconPath: vscode.Uri.parse(icon),
                gutterIconSize: "contain"
            });
            this.icons.set(icon, type);
        }
    }
}

function rulerDecoration(color: string): vscode.TextEditorDecorationType {
    return vscode.window.createTextEditorDecorationType({
        isWholeLine: true,
        rangeBehavior: vscode.DecorationRangeBehavior.ClosedClosed,
        overviewRulerColor: color,
        overviewRulerLane: vscode.OverviewRulerLane.Left
    });
}

function toRange({ from, to }: LineRange): vscode.Range {
    return new vscode.Range(from - 1, 0, to - 1, Number.MAX_SAFE_INTEGER);
}
