import * as vscode from "vscode";
import type { Services } from "../services";
import { openUrl } from "../webAddresses";
import { parseArtefactUrl, resolveArtefact } from "./addresses";
import { fileExists } from "./files";
import { toLineRange } from "./model";

interface StoredArtefact {
    file: string;
    from?: number | null;
    to?: number | null;
}

/** Shows the lines of an artefact in the editor, or the page if it is an address of the web */
export async function openArtefact(
    services: Services,
    artefact: StoredArtefact & { trackableId: string }
): Promise<void> {
    const address = parseArtefactUrl(artefact.file, artefact.trackableId, services.mapping.components);
    if (address.kind === "web") {
        await openUrl(address.url);
        return;
    }
    if (address.kind === "unknown") {
        void vscode.window.showWarningMessage(`The address of the artefact cannot be opened: ${artefact.file}`);
        return;
    }
    const uri = await resolveArtefact(address, fileExists);
    if (uri) {
        await showLines(uri, artefact);
    } else if (address.candidates.length > 0) {
        void vscode.window.showWarningMessage(
            `${address.path} does not exist in the folder of its component. It may be part of another version or branch.`
        );
    } else {
        const map = "Map a Folder";
        const message = `${address.path} belongs to a component that is not mapped to a folder of this workspace.`;
        if ((await vscode.window.showWarningMessage(message, map)) === map) {
            await vscode.commands.executeCommand("gropius.mapFolder");
        }
    }
}

/** @returns for example `src/main.ts:10-20` */
export function artefactLabel(artefact: StoredArtefact): string {
    const address = parseArtefactUrl(artefact.file, "", []);
    const path = address.kind === "file" ? address.path : artefact.file;
    const lines = toLineRange(artefact.from, artefact.to);
    if (!lines) {
        return path;
    }
    return lines.from === lines.to ? `${path}:${lines.from}` : `${path}:${lines.from}-${lines.to}`;
}

async function showLines(uri: vscode.Uri, artefact: StoredArtefact): Promise<void> {
    const editor = await vscode.window.showTextDocument(uri);
    const lines = toLineRange(artefact.from, artefact.to);
    if (!lines) {
        return;
    }
    const { document } = editor;
    // another version of the file can be shorter
    const line = (number: number) => document.lineAt(Math.min(number, document.lineCount) - 1);
    const range = new vscode.Range(line(lines.from).range.start, line(lines.to).range.end);
    editor.selection = new vscode.Selection(range.start, range.end);
    editor.revealRange(range, vscode.TextEditorRevealType.InCenterIfOutsideViewport);
}
