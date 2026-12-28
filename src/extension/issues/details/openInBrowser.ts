import type { Services } from "../../services";
import { issueUrl, openUrl } from "../../webAddresses";
import { byRelevance, loadTrackables } from "./issueTrackables";

/** Opens the shown issue in the web frontend */
export async function openIssueInBrowser(services: Services): Promise<void> {
    const issueId = services.issues.currentIssueId;
    if (!issueId) {
        return;
    }
    const [trackable] = byRelevance(services, await loadTrackables(services.api, issueId));
    if (!trackable) {
        throw new Error("The issue does not exist any more, or you may not see it.");
    }
    await openUrl(issueUrl(services.session, trackable, issueId));
}
