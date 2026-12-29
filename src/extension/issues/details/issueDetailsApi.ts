import * as vscode from "vscode";
import * as gql from "../../../gql/graphql";
import type {
    AffectedEntity,
    Artefact,
    CommentChange,
    HistoryItem,
    IssueApi,
    IssueDetails,
    Label,
    NewComment,
    NewLabel,
    RelatedIssue,
    RelationRef,
    User
} from "../../../shared/issueApi";
import { openArtefact } from "../../artefacts/openArtefact";
import type { IssueChange, Services } from "../../services";
import { openLink } from "../../webAddresses";
import { attachmentImage } from "./attachmentImage";
import { historyItem } from "./history";
import { IssueSearch } from "./issueSearch";
import { issueDetails } from "./loadedIssue";

export class IssueDetailsApi implements IssueApi {
    private readonly search: IssueSearch;

    constructor(
        private readonly services: Services,
        /** Called with the title when the shown issue was loaded */
        private readonly onLoad: (title: string | undefined) => void
    ) {
        this.search = new IssueSearch(services);
    }

    /** To call before the webview loads the changed issue again */
    issueChanged(change: IssueChange): void {
        this.search.issueChanged(change);
    }

    async currentIssueId(): Promise<string | undefined> {
        return this.services.issues.currentIssueId;
    }

    async load(issueId: string): Promise<IssueDetails | undefined> {
        const { node } = await this.services.api.query(gql.IssueDetailsDocument, { id: issueId });
        const issue = node?.__typename === "Issue" ? node : undefined;
        if (issueId === this.services.issues.currentIssueId) {
            this.onLoad(issue?.title);
        }
        return issue && issueDetails(issue, this.services.session.user?.id);
    }

    async history(issueId: string): Promise<HistoryItem[]> {
        const { node } = await this.services.api.query(gql.IssueHistoryDocument, { id: issueId });
        return node?.__typename === "Issue" ? node.timelineItems.nodes.map(historyItem) : [];
    }

    image(attachmentId: string): Promise<string | undefined> {
        return attachmentImage(this.services.api, attachmentId);
    }

    openIssue(issueId: string): Promise<void> {
        return this.services.issues.showIssue(issueId);
    }

    openArtefact(artefact: Artefact): Promise<void> {
        return openArtefact(this.services, artefact);
    }

    openUrl(url: string): Promise<void> {
        return openLink(this.services.session, url);
    }

    async createArtefact(): Promise<void> {
        await vscode.commands.executeCommand("gropius.createArtefact");
    }

    searchLabels(issueId: string, query: string): Promise<Label[]> {
        return this.search.labels(issueId, query);
    }

    searchUsers(issueId: string, query: string): Promise<User[]> {
        return this.search.users(issueId, query);
    }

    searchIssues(issueId: string, query: string): Promise<RelatedIssue[]> {
        return this.search.issues(issueId, query);
    }

    searchAffectedEntities(issueId: string, query: string): Promise<AffectedEntity[]> {
        return this.search.affectedEntities(issueId, query);
    }

    searchArtefacts(issueId: string, query: string): Promise<Artefact[]> {
        return this.search.artefacts(issueId, query);
    }

    setTitle(issue: string, title: string): Promise<void> {
        return this.change(gql.ChangeIssueTitleDocument, { issue, title }, { issueId: issue });
    }

    setState(issue: string, state: string): Promise<void> {
        return this.change(gql.ChangeIssueStateDocument, { issue, state }, { issueId: issue });
    }

    setType(issue: string, type: string): Promise<void> {
        return this.change(gql.ChangeIssueTypeDocument, { issue, type }, { issueId: issue });
    }

    setPriority(issue: string, priority: string | null): Promise<void> {
        return this.change(gql.ChangeIssuePriorityDocument, { issue, priority }, { issueId: issue });
    }

    setField(issue: string, name: string, value: unknown): Promise<void> {
        return this.change(gql.ChangeIssueFieldDocument, { issue, name, value }, { issueId: issue });
    }

    addLabel(issue: string, label: string): Promise<void> {
        return this.change(gql.AttachLabelToIssueDocument, { issue, label }, { issueId: issue });
    }

    removeLabel(issue: string, label: string): Promise<void> {
        return this.change(gql.DetachLabelFromIssueDocument, { issue, label }, { issueId: issue });
    }

    async createLabel(issue: string, trackable: string, label: NewLabel): Promise<void> {
        const input = { ...label, trackables: [trackable] };
        const { createLabel } = await this.services.api.query(gql.CreateLabelForIssueDocument, { input });
        await this.addLabel(issue, createLabel.label.id);
    }

    assign(issue: string, user: string, type: string | null): Promise<void> {
        return this.change(gql.AssignUserToIssueDocument, { issue, user, type }, { issueId: issue });
    }

    async assignMe(issue: string, type: string | null): Promise<void> {
        const user = this.services.session.user;
        if (!user) {
            throw new Error("You are not signed in");
        }
        await this.assign(issue, user.id, type);
    }

    setAssignmentType(issue: string, assignment: string, type: string | null): Promise<void> {
        return this.change(gql.ChangeIssueAssignmentTypeDocument, { assignment, type }, { issueId: issue });
    }

    removeAssignment(issue: string, assignment: string): Promise<void> {
        return this.change(gql.RemoveIssueAssignmentDocument, { assignment }, { issueId: issue });
    }

    addAffectedEntity(issue: string, entity: string): Promise<void> {
        return this.change(gql.AddAffectedEntityDocument, { issue, entity }, { issueId: issue });
    }

    removeAffectedEntity(issue: string, entity: string): Promise<void> {
        return this.change(gql.RemoveAffectedEntityDocument, { issue, entity }, { issueId: issue });
    }

    addRelation(issue: string, relatedIssue: string, type: string | null): Promise<void> {
        return this.change(
            gql.RelateIssuesDocument,
            { issue, relatedIssue, type },
            { issueId: issue },
            { issueId: relatedIssue }
        );
    }

    setRelationType(issue: string, { id, otherIssueId }: RelationRef, type: string | null): Promise<void> {
        return this.change(
            gql.ChangeRelationTypeDocument,
            { relation: id, type },
            { issueId: issue },
            ...related(otherIssueId)
        );
    }

    removeRelation(issue: string, { id, otherIssueId }: RelationRef): Promise<void> {
        return this.change(gql.RemoveRelationDocument, { relation: id }, { issueId: issue }, ...related(otherIssueId));
    }

    addArtefact(issue: string, artefact: string): Promise<void> {
        return this.change(gql.AttachArtefactToIssueDocument, { issue, artefact }, { issueId: issue });
    }

    removeArtefact(issue: string, artefact: string): Promise<void> {
        return this.change(gql.DetachArtefactFromIssueDocument, { issue, artefact }, { issueId: issue });
    }

    setDescription(issue: string, body: string, text: string): Promise<void> {
        return this.change(gql.UpdateIssueDescriptionDocument, { body, text }, { issueId: issue });
    }

    addComment(issue: string, { text, answersId, artefactIds }: NewComment): Promise<void> {
        const input = { issue, body: text, answers: answersId, referencedArtefacts: artefactIds };
        return this.change(gql.CreateCommentDocument, { input }, { issueId: issue, part: "comments" });
    }

    updateComment(issue: string, id: string, change: CommentChange): Promise<void> {
        const input = {
            id,
            body: change.text,
            addedReferencedArtefacts: change.addedArtefactIds,
            removedReferencedArtefacts: change.removedArtefactIds
        };
        return this.change(gql.UpdateCommentDocument, { input }, { issueId: issue, part: "comments" });
    }

    deleteComment(issue: string, comment: string): Promise<void> {
        return this.change(gql.DeleteCommentDocument, { comment }, { issueId: issue, part: "comments" });
    }

    private async change<TVariables extends object>(
        document: gql.TypedDocumentString<unknown, TVariables>,
        variables: TVariables,
        ...changes: IssueChange[]
    ): Promise<void> {
        // the condition of the parameters cannot be resolved for a generic type
        const query = this.services.api.query.bind(this.services.api) as (
            document: gql.TypedDocumentString<unknown, TVariables>,
            variables: TVariables
        ) => Promise<unknown>;
        await query(document, variables);
        changes.forEach((change) => this.services.issues.issueChanged(change));
    }
}

/** The other issue of a relation is unknown if the user may not see it */
function related(issueId: string | undefined): IssueChange[] {
    return issueId === undefined ? [] : [{ issueId }];
}
