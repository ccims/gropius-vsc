import * as vscode from "vscode";
import type { ArtefactStore } from "./artefactStore";
import { storeLinesCommand } from "./hover";
import { linesLabel, plural } from "./model";

const contextDelay = 50;

/** What depends on the active editor: the context keys for menus and shortcuts, and the offer to store moved lines */
export class ArtefactCursor implements vscode.Disposable {
    private readonly movedItem = vscode.window.createStatusBarItem(
        "gropius.movedArtefacts",
        vscode.StatusBarAlignment.Right
    );
    private readonly disposables: vscode.Disposable[];
    private readonly contextKeys = new Map<string, boolean>();
    private contextTimer: NodeJS.Timeout | undefined;

    constructor(private readonly store: ArtefactStore) {
        this.movedItem.name = "Gropius: Moved Artefacts";
        this.movedItem.command = storeLinesCommand;
        this.disposables = [
            this.movedItem,
            store.onDidChange(() => this.update()),
            vscode.window.onDidChangeActiveTextEditor(() => this.update()),
            vscode.window.onDidChangeTextEditorSelection(() => this.scheduleContext())
        ];
        this.update();
    }

    dispose(): void {
        clearTimeout(this.contextTimer);
        vscode.Disposable.from(...this.disposables).dispose();
    }

    private update(): void {
        this.scheduleContext();
        this.updateMovedItem();
    }

    /** If an artefact is moved together with the cursor, the keys must not change in between: shortcuts depend on it */
    private scheduleContext(): void {
        clearTimeout(this.contextTimer);
        this.contextTimer = setTimeout(() => this.updateContext(), contextDelay);
    }

    private updateContext(): void {
        const editor = vscode.window.activeTextEditor;
        const inFile = editor ? this.store.at(editor.document.uri) : [];
        const atCursor = editor ? this.store.atLine(editor.document.uri, editor.selection.active.line + 1) : [];
        // the context menu opens before the extension knows that the click moved the cursor, so it uses those of the file
        this.setContext("gropius.artefactInFile", inFile.length > 0);
        this.setContext(
            "gropius.editableArtefactInFile",
            inFile.some(({ editable }) => editable)
        );
        this.setContext(
            "gropius.editableArtefactAtCursor",
            // an artefact of the whole file has no lines to move
            atCursor.some(({ editable, current }) => editable && current !== undefined)
        );
    }

    private setContext(key: string, value: boolean): void {
        if (this.contextKeys.get(key) !== value) {
            this.contextKeys.set(key, value);
            void vscode.commands.executeCommand("setContext", key, value);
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
