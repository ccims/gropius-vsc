import * as vscode from "vscode";
import type { ArtefactStore } from "./artefactStore";
import { linesLabel, plural } from "./model";
import { pickArtefact } from "./pickers";

export async function deleteArtefact(store: ArtefactStore, { document, selection }: vscode.TextEditor): Promise<void> {
    const candidates = store.atLine(document.uri, selection.active.line + 1).filter(({ editable }) => editable);
    if (candidates.length === 0) {
        void vscode.window.showInformationMessage("No artefact that can be deleted at the cursor.");
        return;
    }
    const artefact = await pickArtefact(candidates, "Delete which artefact?");
    if (!artefact) {
        return;
    }
    const { current, issues } = artefact;
    const place = current ? linesLabel(current) : "the whole file";
    const titles = issues.map(({ title }) => `\n• ${title}`).join("");
    const button = "Delete";
    const answer = await vscode.window.showWarningMessage(
        `Delete the artefact of ${place}?`,
        {
            modal: true,
            detail: issues.length > 0 ? `${plural(issues.length, "issue")} will lose it:${titles}` : "No issue uses it."
        },
        button
    );
    if (answer === button) {
        await store.delete(artefact);
        vscode.window.setStatusBarMessage("Artefact deleted", 5000);
    }
}
