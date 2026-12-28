import * as vscode from "vscode";
import { ArtefactRecentIssuesDocument, ArtefactSearchIssuesDocument } from "../../gql/graphql";
import type { GropiusApi } from "../services";
import { toArtefactIssue } from "./artefactLoader";
import type { ArtefactIssue } from "./model";
import { issueItem } from "./pickers";
import { toSearchQuery } from "./searchQuery";

const searchDelay = 250;

/** Lets the user search an issue of a component; those that were changed last are shown first */
export async function searchIssue(
    api: GropiusApi,
    componentId: string,
    showError: (error: unknown) => void
): Promise<ArtefactIssue | undefined> {
    const picker = vscode.window.createQuickPick<ReturnType<typeof issueItem>>();
    picker.title = "Attach to Which Issue?";
    picker.placeholder = "Search issues of the component";
    picker.matchOnDescription = true;
    let timer: NodeJS.Timeout | undefined;
    let lastSearch = 0;

    const search = async (text: string) => {
        const search = ++lastSearch;
        picker.busy = true;
        try {
            const issues = await findIssues(api, componentId, text);
            if (search === lastSearch) {
                // the server already filtered, and finds more than the filter of VS Code would
                picker.items = issues.map((issue) => ({ ...issueItem(issue), alwaysShow: true }));
            }
        } catch (error) {
            showError(error);
        } finally {
            if (search === lastSearch) {
                picker.busy = false;
            }
        }
    };
    try {
        return await new Promise((resolve) => {
            picker.onDidChangeValue((text) => {
                clearTimeout(timer);
                timer = setTimeout(() => void search(text), searchDelay);
            });
            picker.onDidAccept(() => {
                const [item] = picker.selectedItems;
                if (item) {
                    resolve(item.issue);
                }
            });
            picker.onDidHide(() => resolve(undefined));
            picker.show();
            void search("");
        });
    } finally {
        clearTimeout(timer);
        lastSearch++;
        picker.dispose();
    }
}

async function findIssues(api: GropiusApi, component: string, text: string): Promise<ArtefactIssue[]> {
    const query = toSearchQuery(text);
    if (query) {
        const { searchIssues } = await api.query(ArtefactSearchIssuesDocument, { component, query });
        return searchIssues.filter(({ hasPermission }) => hasPermission).map(toArtefactIssue);
    }
    const { node } = await api.query(ArtefactRecentIssuesDocument, { component });
    const issues = node?.__typename === "Component" ? node.issues.nodes : [];
    return issues.filter(({ hasPermission }) => hasPermission).map(toArtefactIssue);
}
