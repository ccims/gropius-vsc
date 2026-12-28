import * as vscode from "vscode";
import { registerApi } from "./api/api";
import { registerArtefacts } from "./artefacts/artefacts";
import { registerSession } from "./auth/session";
import { registerGraphs } from "./graph/graphs";
import { registerIssueList } from "./issues/issueList";
import { registerIssueDetails } from "./issues/issueDetails";
import { IssueNavigator } from "./issues/navigation";
import { registerMapping } from "./mapping/mapping";
import type { Services } from "./services";

/** Every part registers its own views and commands; the order follows what they need of each other */
export function activate(context: vscode.ExtensionContext): void {
    const log = vscode.window.createOutputChannel("Gropius", { log: true });
    context.subscriptions.push(log);
    const session = registerSession(context, log);
    const api = registerApi(session, log);
    const mapping = registerMapping(context, { log, session, api });
    const issues = new IssueNavigator();
    // the components show how many issues are open
    context.subscriptions.push(
        issues,
        issues.onDidChangeIssue(() => void mapping.refresh())
    );
    const services: Services = { context, log, session, api, mapping, issues };
    registerIssueList(services);
    registerIssueDetails(services);
    registerArtefacts(services);
    registerGraphs(services);
}
