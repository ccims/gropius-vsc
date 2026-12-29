import { ArtefactRecentIssuesDocument, ArtefactSearchIssuesDocument } from "../../gql/graphql";
import { searchPick } from "../searchPick";
import { searchQuery } from "../searchQuery";
import type { GropiusApi } from "../services";
import { toArtefactIssue } from "./artefactLoader";
import type { ArtefactIssue } from "./model";
import { issueItem } from "./pickers";

/** Lets the user search an issue of a component; those that were changed last are shown first */
export async function searchIssue(api: GropiusApi, componentId: string): Promise<ArtefactIssue | undefined> {
    const picked = await searchPick({
        title: "Attach to Which Issue?",
        placeholder: "Search issues of the component",
        search: async (text) => (await findIssues(api, componentId, text)).map(issueItem)
    });
    return picked?.issue;
}

async function findIssues(api: GropiusApi, component: string, text: string): Promise<ArtefactIssue[]> {
    const query = searchQuery(text);
    if (query) {
        const { searchIssues } = await api.query(ArtefactSearchIssuesDocument, { component, query });
        return searchIssues.filter(({ hasPermission }) => hasPermission).map(toArtefactIssue);
    }
    const { node } = await api.query(ArtefactRecentIssuesDocument, { component });
    const issues = node?.__typename === "Component" ? node.issues.nodes : [];
    return issues.filter(({ hasPermission }) => hasPermission).map(toArtefactIssue);
}
