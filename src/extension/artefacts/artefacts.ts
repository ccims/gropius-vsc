import * as vscode from "vscode";
import { errorMessage } from "../../shared/rpc";
import { registerCommand } from "../command";
import type { Services } from "../services";
import { ArtefactStore } from "./artefactStore";
import { createArtefact } from "./createArtefact";
import { createArtefactTemplate } from "./createArtefactTemplate";
import { ArtefactCursor } from "./cursor";
import { deleteArtefact } from "./deleteArtefact";
import { ArtefactDecorations } from "./decorations";
import { showIssueCommand, storeLinesCommand } from "./hover";
import { issuesOf } from "./lineMarks";
import { ArtefactMover } from "./moveArtefact";
import { pickIssue } from "./pickers";

export function registerArtefacts(services: Services): void {
    const { context, issues, log } = services;
    const store = new ArtefactStore(services);
    const mover = new ArtefactMover(store, (error) => {
        log.error("Storing the lines of an artefact failed", error);
        void vscode.window.showErrorMessage(errorMessage(error));
    });

    const register = <Args extends unknown[]>(name: string, run: (...args: Args) => Promise<void>) =>
        registerCommand(log, name, run);
    const withEditor = async (run: (editor: vscode.TextEditor) => Promise<void>) => {
        if (vscode.window.activeTextEditor) {
            await run(vscode.window.activeTextEditor);
        }
    };
    context.subscriptions.push(
        store,
        mover,
        new ArtefactDecorations(store),
        new ArtefactCursor(store),
        register("gropius.showIssuesAtCursor", () => showIssuesAtCursor(services, store)),
        register("gropius.createArtefact", () => createArtefact(services, store)),
        register("gropius.moveArtefactUp", () => withEditor((editor) => mover.move(editor, -1))),
        register("gropius.moveArtefactDown", () => withEditor((editor) => mover.move(editor, 1))),
        register("gropius.deleteArtefact", () => withEditor((editor) => deleteArtefact(store, editor))),
        register("gropius.createArtefactTemplate", () => createArtefactTemplate(services.api)),
        register(showIssueCommand, (issueId: string) => issues.showIssue(issueId)),
        register(storeLinesCommand, () => withEditor(({ document }) => store.storeLines(store.moved(document))))
    );
}

async function showIssuesAtCursor({ issues }: Services, store: ArtefactStore): Promise<void> {
    const editor = vscode.window.activeTextEditor;
    const artefacts = editor ? store.atLine(editor.document.uri, editor.selection.active.line + 1) : [];
    const candidates = issuesOf(artefacts);
    if (candidates.length === 0) {
        void vscode.window.showInformationMessage(
            artefacts.length > 0 ? "The artefact of this line has no issue." : "No artefact at this line."
        );
        return;
    }
    const issue = await pickIssue(candidates, "Issues of This Line");
    if (issue) {
        await issues.showIssue(issue.id);
    }
}
