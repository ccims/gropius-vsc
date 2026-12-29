import * as vscode from "vscode";
import { linesLabel } from "./model";
import type { ArtefactIssue, PlacedArtefact } from "./model";

export function issueItem(issue: ArtefactIssue): vscode.QuickPickItem & { issue: ArtefactIssue } {
    return { label: issue.title, description: `${issue.type} · ${issue.state}`, issue };
}

/** Only asks if there is a choice */
export async function pickIssue(issues: ArtefactIssue[], title: string): Promise<ArtefactIssue | undefined> {
    if (issues.length <= 1) {
        return issues[0];
    }
    return (await vscode.window.showQuickPick(issues.map(issueItem), { title, matchOnDescription: true }))?.issue;
}

/** Only asks if there is a choice */
export async function pickArtefact(artefacts: PlacedArtefact[], title: string): Promise<PlacedArtefact | undefined> {
    if (artefacts.length <= 1) {
        return artefacts[0];
    }
    const items = artefacts.map((artefact) => ({
        label: artefact.current ? linesLabel(artefact.current) : "whole file",
        description: artefact.issues.map((issue) => issue.title).join(", ") || "no issue",
        artefact
    }));
    return (await vscode.window.showQuickPick(items, { title, matchOnDescription: true }))?.artefact;
}
