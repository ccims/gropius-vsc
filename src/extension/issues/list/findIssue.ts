import * as vscode from "vscode";
import { FindIssuesDocument, RecentIssuesDocument } from "../../../gql/graphql";
import type { IssuePickItemFragment } from "../../../gql/graphql";
import { errorMessage } from "../../../shared/rpc";
import type { GropiusApi } from "../../services";
import { searchQuery } from "../../mapping/searchQuery";

const SEARCH_DELAY = 250;
const MAX_RESULTS = 50;

interface IssueQuickPickItem extends vscode.QuickPickItem {
    issueId: string;
}

/**
 * Searches in all issues of the server, starts with the last ones the user took part in
 * @returns undefined if the user cancelled it
 */
export function findIssue(api: GropiusApi): Promise<string | undefined> {
    const pick = vscode.window.createQuickPick<IssueQuickPickItem>();
    pick.title = "Open Issue";
    pick.placeholder = "Search in all issues";
    let latest = 0;
    let timer: NodeJS.Timeout | undefined;

    const search = async () => {
        const current = ++latest;
        pick.busy = true;
        try {
            const issues = await find(api, pick.value);
            if (current === latest) {
                pick.items = issues.map(toItem);
            }
        } catch (error) {
            if (current === latest) {
                pick.items = [];
                void vscode.window.showErrorMessage(errorMessage(error));
            }
        } finally {
            if (current === latest) {
                pick.busy = false;
            }
        }
    };

    return new Promise<string | undefined>((resolve) => {
        pick.onDidChangeValue(() => {
            clearTimeout(timer);
            // the results of a running search are outdated
            latest++;
            pick.busy = true;
            timer = setTimeout(() => void search(), SEARCH_DELAY);
        });
        pick.onDidAccept(() => {
            // while it is searching, the items still are the results of the text before
            if (!pick.busy && pick.selectedItems.length > 0) {
                resolve(pick.selectedItems[0].issueId);
            }
        });
        pick.onDidHide(() => resolve(undefined));
        pick.show();
        void search();
    }).finally(() => {
        clearTimeout(timer);
        latest++;
        pick.dispose();
    });
}

async function find(api: GropiusApi, text: string): Promise<IssuePickItemFragment[]> {
    const query = searchQuery(text);
    if (query === undefined) {
        const { currentUser } = await api.query(RecentIssuesDocument, { first: MAX_RESULTS });
        return currentUser?.participatedIssues.nodes ?? [];
    }
    return (await api.query(FindIssuesDocument, { query, first: MAX_RESULTS })).searchIssues;
}

function toItem({ id, title, type, state, trackables }: IssuePickItemFragment): IssueQuickPickItem {
    return {
        issueId: id,
        label: title,
        description: trackables.nodes.map(({ name }) => name).join(", "),
        detail: `${type.name}, ${state.name}`,
        iconPath: state.isOpen
            ? new vscode.ThemeIcon("issues", new vscode.ThemeColor("charts.green"))
            : new vscode.ThemeIcon("issue-closed", new vscode.ThemeColor("charts.red")),
        // the server already filtered them, also by texts that are not shown
        alwaysShow: true
    };
}
