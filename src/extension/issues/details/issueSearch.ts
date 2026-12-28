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
import type { Services } from "../../services";
import { mappedEntities, withVersions } from "./affectedEntity";
import { issueTrackables } from "./issueTrackables";
import { artefactDetails } from "./loadedIssue";
import { searchQuery } from "./searchQuery";

const COUNT = 30;

/** Finds what can be added to an issue. An empty text finds what is most likely wanted. */
export class IssueSearch {
    constructor(private readonly services: Services) {}

    async labels(issueId: string, text: string): Promise<Label[]> {
        const trackables = (await issueTrackables(this.services, issueId)).map(({ id }) => id);
        const { searchLabels } = await this.services.api.query(SearchIssueLabelsDocument, {
            query: searchQuery(text),
            count: COUNT,
            trackables
        });
        return searchLabels;
    }

    async users(issueId: string, text: string): Promise<User[]> {
        const { searchGropiusUsers } = await this.services.api.query(SearchAssignableUsersDocument, {
            query: searchQuery(text),
            count: COUNT,
            issue: issueId
        });
        return searchGropiusUsers;
    }

    async issues(issueId: string, text: string): Promise<RelatedIssue[]> {
        const trackables = await issueTrackables(this.services, issueId);
        const found = text.trim() === "" ? await this.recentIssues(trackables[0]?.id) : await this.issuesByText(text);
        const own = new Set(trackables.map(({ id }) => id));
        const isNear = (issue: RelatedIssue) => issue.trackables.some(({ id }) => own.has(id));
        const others = found
            .filter(({ id }) => id !== issueId)
            .map((issue) => ({ ...issue, trackables: issue.trackables.nodes }));
        return [...others.filter(isNear), ...others.filter((issue) => !isNear(issue))];
    }

    async affectedEntities(issueId: string, text: string): Promise<AffectedEntity[]> {
        const { api, mapping } = this.services;
        const mapped = mapping.components.flatMap(mappedEntities);
        if (text.trim() === "" && mapped.length > 0) {
            return unique(mapped);
        }
        const trackables = (await issueTrackables(this.services, issueId)).map(({ id }) => id);
        const { searchAffectedByIssues } = await api.query(SearchAffectedEntitiesDocument, {
            query: searchQuery(text),
            count: COUNT,
            components: [...trackables, ...mapping.components.map(({ componentId }) => componentId)]
        });
        const words = text.toLowerCase().split(/\s+/);
        return unique([
            ...mapped.filter(({ name }) => words.every((word) => name.toLowerCase().includes(word))),
            ...searchAffectedByIssues.flatMap(withVersions)
        ]);
    }

    async artefacts(issueId: string, text: string): Promise<Artefact[]> {
        const trackables = await issueTrackables(this.services, issueId);
        const found = await Promise.all(trackables.map(({ id }) => this.artefactsOf(id, text.trim())));
        return found.flat().map(artefactDetails);
    }

    private async issuesByText(text: string): Promise<DetailsRelatedIssueFragment[]> {
        const variables = { query: searchQuery(text), count: COUNT };
        return (await this.services.api.query(SearchRelatableIssuesDocument, variables)).searchIssues;
    }

    private async recentIssues(trackable: string | undefined): Promise<DetailsRelatedIssueFragment[]> {
        if (!trackable) {
            return [];
        }
        const { node } = await this.services.api.query(RecentIssuesOfTrackableDocument, { trackable, count: COUNT });
        return node && "issues" in node ? node.issues.nodes : [];
    }

    private async artefactsOf(trackable: string, text: string): Promise<DetailsArtefactFragment[]> {
        const { node } = await this.services.api.query(SearchIssueArtefactsDocument, {
            trackable,
            file: `(?i).*${text.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&")}.*`,
            count: COUNT
        });
        return node && "artefacts" in node ? node.artefacts.nodes : [];
    }
}

function unique<T extends { id: string }>(items: T[]): T[] {
    return [...new Map(items.toReversed().map((item) => [item.id, item])).values()].toReversed();
}
