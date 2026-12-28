import * as vscode from "vscode";
import type { Services } from "../../services";
import { issueTrackables } from "./issueTrackables";

/** Opens the shown issue in the web frontend */
export async function openIssueInBrowser(services: Services): Promise<void> {
    const issueId = services.issues.currentIssueId;
    if (!issueId) {
        return;
    }
    const [trackable] = await issueTrackables(services, issueId);
    if (!trackable) {
        throw new Error("The issue does not exist any more, or you may not see it.");
    }
    const kind = trackable.__typename === "Project" ? "projects" : "components";
    const url = `${services.session.url}/${kind}/${trackable.id}/issues/${issueId}`;
    await vscode.env.openExternal(vscode.Uri.parse(url, true));
}
