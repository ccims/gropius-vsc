import * as vscode from "vscode";
import type { ArtefactStore } from "./artefactStore";
import { storeLinesCommand } from "./hover";
import { linesLabel, plural } from "./model";

/** What depends on the active editor: the context key for menus and shortcuts, and the offer to store moved lines */
export class ArtefactCursor implements vscode.Disposable {
    private readonly movedItem = vscode.window.createStatusBarItem(
        "gropius.movedArtefacts",
        vscode.StatusBarAlignment.Right
    );
    private readonly disposables: vscode.Disposable[];
    private atCursor = false;

    constructor(private readonly store: ArtefactStore) {
        this.movedItem.name = "Gropius: Moved Artefacts";
        this.movedItem.command = storeLinesCommand;
        this.disposables = [
            this.movedItem,
            store.onDidChange(() => this.update()),
            vscode.window.onDidChangeActiveTextEditor(() => this.update()),
            vscode.window.onDidChangeTextEditorSelection(() => this.updateContext())
        ];
        this.update();
    }

    dispose(): void {
        vscode.Disposable.from(...this.disposables).dispose();
    }

    private update(): void {
        this.updateContext();
        this.updateMovedItem();
    }

    private updateContext(): void {
        const editor = vscode.window.activeTextEditor;
        const atCursor =
            editor !== undefined && this.store.atLine(editor.document.uri, editor.selection.active.line + 1).length > 0;
        if (atCursor !== this.atCursor) {
            this.atCursor = atCursor;
            void vscode.commands.executeCommand("setContext", "gropius.artefactAtCursor", atCursor);
        }
    }

    private updateMovedItem(): void {
        const document = vscode.window.activeTextEditor?.document;
        const moved = document ? this.store.moved(document) : [];
        if (moved.length === 0) {
            this.movedItem.hide();
            return;
        }
        const changes = moved.flatMap(({ lines, current }) =>
            lines && current ? `${linesLabel(lines)} → ${linesLabel(current)}` : []
        );
        this.movedItem.text = `$(link) ${plural(moved.length, "artefact")} moved`;
        this.movedItem.tooltip = [
            "Click to store the new lines in Gropius for everybody.",
            "Only do this if others get this version of the file, too.",
            "",
            ...changes
        ].join("\n");
        this.movedItem.show();
    }
}
