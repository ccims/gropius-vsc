import {
    RecentIssuesOfTrackableDocument,
    SearchAffectedEntitiesDocument,
    SearchAssignableUsersDocument,
    SearchIssueArtefactsDocument,
    SearchIssueLabelsDocument,
    SearchRelatableIssuesDocument
} from "../../../gql/graphql";
import type { DetailsArtefactFragment, DetailsRelatedIssueFragment } from "../../../gql/graphql";
import type { AffectedEntity, Artefact, Label, RelatedIssue, User } from "../../../shared/issueApi";
import { searchQuery } from "../../mapping/searchQuery";
import type { Services } from "../../services";
import { mappedEntities, withVersions } from "./affectedEntity";
import { issueTrackables } from "./issueTrackables";
import { artefactDetails } from "./loadedIssue";

const COUNT = 30;

/** Finds what can be added to an issue. An empty text finds what is most likely wanted. */
export class IssueSearch {
    constructor(private readonly services: Services) {}

    async labels(issueId: string, text: string): Promise<Label[]> {
        const trackables = (await issueTrackables(this.services, issueId)).map(({ id }) => id);
        const { searchLabels } = await this.services.api.query(SearchIssueLabelsDocument, {
            query: queryFor(text),
            count: COUNT,
            trackables
        });
        return searchLabels;
    }

    async users(issueId: string, text: string): Promise<User[]> {
        const { searchGropiusUsers } = await this.services.api.query(SearchAssignableUsersDocument, {
            query: queryFor(text),
            count: COUNT,
            issue: issueId
        });
        return searchGropiusUsers;
    }

    async issues(issueId: string, text: string): Promise<RelatedIssue[]> {
        const found = await (text.trim() === "" ? this.recentIssues(issueId) : this.issuesByText(text));
        return found
            .filter(({ id }) => id !== issueId)
            .map((issue) => ({ ...issue, trackables: issue.trackables.nodes }));
    }

    async affectedEntities(issueId: string, text: string): Promise<AffectedEntity[]> {
        const { api, mapping } = this.services;
        const mapped = mapping.components.flatMap(mappedEntities);
        if (text.trim() === "" && mapped.length > 0) {
            return unique(mapped);
        }
        const trackables = (await issueTrackables(this.services, issueId)).map(({ id }) => id);
        const { searchAffectedByIssues } = await api.query(SearchAffectedEntitiesDocument, {
            // versions are not part of the index, they are found with their component
            query: queryFor(text.replace(/(^|\s)v?\d\S*/g, "")),
            count: COUNT,
            components: [...trackables, ...mapping.components.map(({ componentId }) => componentId)]
        });
        const words = text.toLowerCase().split(/\s+/);
        const hasAllWords = ({ name }: AffectedEntity) => words.every((word) => name.toLowerCase().includes(word));
        const found = searchAffectedByIssues.flatMap(withVersions);
        // the server also searches descriptions
        return unique([...mapped.filter(hasAllWords), ...found.filter(hasAllWords), ...found]);
    }

    async artefacts(issueId: string, text: string): Promise<Artefact[]> {
        const trackables = await issueTrackables(this.services, issueId);
        const found = await Promise.all(trackables.map(({ id }) => this.artefactsOf(id, text.trim())));
        return found.flat().map(artefactDetails);
    }

    private async issuesByText(text: string): Promise<DetailsRelatedIssueFragment[]> {
        const variables = { query: queryFor(text), count: COUNT };
        return (await this.services.api.query(SearchRelatableIssuesDocument, variables)).searchIssues;
    }

    /** Those of the component the user is working with */
    private async recentIssues(issueId: string): Promise<DetailsRelatedIssueFragment[]> {
        const [trackable] = await issueTrackables(this.services, issueId);
        if (!trackable) {
            return [];
        }
        const { node } = await this.services.api.query(RecentIssuesOfTrackableDocument, {
            trackable: trackable.id,
            count: COUNT
        });
        return node && "issues" in node ? node.issues.nodes : [];
    }

    private async artefactsOf(trackable: string, text: string): Promise<DetailsArtefactFragment[]> {
        const { node } = await this.services.api.query(SearchIssueArtefactsDocument, {
            trackable,
            file: `(?i:.*${text.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&")}.*)`,
            count: COUNT
        });
        return node && "artefacts" in node ? node.artefacts.nodes : [];
    }
}

/** Without a word, everything is found */
function queryFor(text: string): string {
    return searchQuery(text) ?? "*";
}

function unique<T extends { id: string }>(items: T[]): T[] {
    const ids = new Set<string>();
    return items.filter(({ id }) => !ids.has(id) && ids.add(id));
}
