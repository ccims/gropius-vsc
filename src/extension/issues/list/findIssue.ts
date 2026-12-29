import * as vscode from "vscode";
import { FindIssuesDocument, RecentIssuesDocument } from "../../../gql/graphql";
import type { IssuePickItemFragment } from "../../../gql/graphql";
import { searchPick } from "../../searchPick";
import { searchQuery } from "../../searchQuery";
import type { GropiusApi } from "../../services";

const MAX_RESULTS = 50;

interface IssueQuickPickItem extends vscode.QuickPickItem {
    issueId: string;
}

/**
 * Searches in all issues of the server, starts with the last ones the user took part in
 * @returns undefined if the user cancelled it
 */
export async function findIssue(api: GropiusApi): Promise<string | undefined> {
    const picked = await searchPick<IssueQuickPickItem>({
        title: "Open Issue",
        placeholder: "Search in all issues",
        search: async (text) => (await find(api, text)).map(toItem)
    });
    return picked?.issueId;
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
            : new vscode.ThemeIcon("issue-closed", new vscode.ThemeColor("charts.red"))
    };
}
