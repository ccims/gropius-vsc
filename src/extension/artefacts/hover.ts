import * as vscode from "vscode";
import type { LineMark } from "./lineMarks";
import { isMoved } from "./lineMarks";
import { linesLabel } from "./model";
import type { ArtefactIssue } from "./model";

/** Commands of links, not offered to the user anywhere else */
export const showIssueCommand = "gropius.artefacts.showIssue";
export const storeLinesCommand = "gropius.artefacts.storeLines";

export function markHover(mark: LineMark): vscode.MarkdownString {
    const paragraphs = mark.issues.length > 0 ? mark.issues.map(issueLine) : ["Artefact without an issue"];
    for (const { lines, current } of mark.artefacts.filter(isMoved)) {
        if (lines && current) {
            paragraphs.push(`*Moved to ${linesLabel(current)}, Gropius has ${linesLabel(lines)}*`);
        }
    }
    const hover = new vscode.MarkdownString(paragraphs.join("\n\n"));
    // titles are written by other users: links to other commands stay without effect
    hover.isTrusted = { enabledCommands: [showIssueCommand] };
    return hover;
}

function issueLine({ id, title, type, state }: ArtefactIssue): string {
    const args = encodeURIComponent(JSON.stringify([id]));
    return `[${escapeMarkdown(title)}](command:${showIssueCommand}?${args}) · ${escapeMarkdown(type)} · ${escapeMarkdown(state)}`;
}

function escapeMarkdown(text: string): string {
    return text.replace(/\s+/g, " ").replace(/[\\`*_{}[\]()#+\-.!|<>~&:]/g, "\\$&");
}
