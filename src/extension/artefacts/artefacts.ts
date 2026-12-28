import * as vscode from "vscode";
import { errorMessage } from "../../shared/rpc";
import type { Services } from "../services";
import { ArtefactStore } from "./artefactStore";
import { createArtefact } from "./createArtefact";
import { createArtefactTemplate } from "./createArtefactTemplate";
import { ArtefactCursor } from "./cursor";
import { ArtefactDecorations } from "./decorations";
import { showIssueCommand, storeLinesCommand } from "./hover";
import { issuesOf } from "./lineMarks";
import { ArtefactMover } from "./moveArtefact";
import { pickIssue } from "./pickers";

export function registerArtefacts(services: Services): void {
    const { context, issues, log } = services;
    const showError = (error: unknown) => {
        log.error(error instanceof Error ? error : String(error));
        void vscode.window.showErrorMessage(errorMessage(error));
    };
    const store = new ArtefactStore(services);
    const mover = new ArtefactMover(store, showError);

    const register = <Args extends unknown[]>(id: string, run: (...args: Args) => Promise<void>) =>
        vscode.commands.registerCommand(id, (...args: Args) => run(...args).catch(showError));
    const move = async (by: 1 | -1) => {
        if (vscode.window.activeTextEditor) {
            await mover.move(vscode.window.activeTextEditor, by);
        }
    };
    context.subscriptions.push(
        store,
        mover,
        new ArtefactDecorations(store),
        new ArtefactCursor(store),
        register("gropius.showIssuesAtCursor", () => showIssuesAtCursor(services, store)),
        register("gropius.createArtefact", () => createArtefact(services, store, showError)),
        register("gropius.moveArtefactUp", () => move(-1)),
        register("gropius.moveArtefactDown", () => move(1)),
        register("gropius.createArtefactTemplate", () => createArtefactTemplate(services.api)),
        register(showIssueCommand, (issueId: string) => issues.showIssue(issueId)),
        register(storeLinesCommand, async () => {
            const document = vscode.window.activeTextEditor?.document;
            if (document) {
                await store.storeLines(store.moved(document));
            }
        })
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
