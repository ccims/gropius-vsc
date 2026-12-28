import * as vscode from "vscode";
import { uriKey } from "../mapping/uris";
import type { ArtefactStore } from "./artefactStore";
import { linesLabel } from "./model";
import type { PlacedArtefact } from "./model";
import { pickArtefact } from "./pickers";

const storeDelay = 1000;

/** Moves artefacts by single lines and stores the result when the user is done with it */
export class ArtefactMover implements vscode.Disposable {
    /** Ids of moved artefacts by file */
    private readonly pending = new Map<string, Set<string>>();
    private readonly disposables: vscode.Disposable[];
    private timer: NodeJS.Timeout | undefined;
    private lastMoved: string | undefined;

    constructor(
        private readonly store: ArtefactStore,
        private readonly showError: (error: unknown) => void
    ) {
        this.disposables = [
            // before the file can be closed
            vscode.window.onDidChangeActiveTextEditor(() => this.storePending()),
            vscode.workspace.onDidSaveTextDocument(() => this.storePending()),
            vscode.workspace.onDidCloseTextDocument(({ uri, isClosed }) => {
                // a file with another language is "closed" and opened again
                if (isClosed) {
                    this.pending.delete(uriKey(uri));
                }
            })
        ];
    }

    async move(editor: vscode.TextEditor, by: 1 | -1): Promise<void> {
        const { document, selection } = editor;
        const candidates = this.store
            .atLine(document.uri, selection.active.line + 1)
            .filter(({ editable, current }) => editable && current !== undefined);
        if (candidates.length === 0) {
            void vscode.window.showInformationMessage("No artefact that can be moved at the cursor.");
            return;
        }
        // The choice is kept while the shortcut is pressed several times. Without one, nothing may be awaited: the next
        // press would still start from the old lines.
        const known = candidates.length === 1 ? candidates[0] : candidates.find(({ id }) => id === this.lastMoved);
        const artefact = known ?? (await pickArtefact(candidates, "Move which artefact?"));
        if (!artefact?.current) {
            return;
        }
        const current = { from: artefact.current.from + by, to: artefact.current.to + by };
        if (current.from < 1 || current.to > document.lineCount) {
            return;
        }
        this.store.move(document.uri, artefact, current);
        const cursor = selection.active.translate(by);
        editor.selection = new vscode.Selection(cursor, cursor);
        editor.revealRange(editor.selection);

        this.schedule(document, artefact);
        const hint = document.isDirty ? ", stored when the file is saved" : "";
        vscode.window.setStatusBarMessage(`Artefact moved to ${linesLabel(current)}${hint}`, 3000);
    }

    dispose(): void {
        clearTimeout(this.timer);
        vscode.Disposable.from(...this.disposables).dispose();
    }

    private schedule(document: vscode.TextDocument, { id }: PlacedArtefact): void {
        const file = uriKey(document.uri);
        this.pending.set(file, (this.pending.get(file) ?? new Set()).add(id));
        this.lastMoved = id;
        clearTimeout(this.timer);
        this.timer = setTimeout(() => this.storePending(), storeDelay);
    }

    /** Lines of a file with unsaved changes only make sense for others when it is saved */
    private storePending(): void {
        clearTimeout(this.timer);
        this.lastMoved = undefined;
        for (const document of vscode.workspace.textDocuments) {
            const file = uriKey(document.uri);
            const ids = this.pending.get(file);
            if (ids && !document.isDirty) {
                this.pending.delete(file);
                this.store.storeLines(this.store.moved(document).filter(({ id }) => ids.has(id))).catch(this.showError);
            }
        }
    }
}
