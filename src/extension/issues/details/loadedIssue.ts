import type { DetailsArtefactFragment, DetailsCommentFragment, IssueDetailsQuery } from "../../../gql/graphql";
import type { Artefact, Comment, ImportSource, IssueDetails, Relation } from "../../../shared/issueApi";
import { artefactLabel } from "../../artefacts/openArtefact";
import { affectedEntity } from "./affectedEntity";

export type LoadedIssue = Extract<IssueDetailsQuery["node"], { __typename: "Issue" }>;

/** The answer of the server in the form the webview shows it */
export function issueDetails(issue: LoadedIssue, userId: string | undefined): IssueDetails {
    const { template } = issue;
    const values = new Map(issue.templatedFields.map(({ name, value }) => [name, value as unknown]));
    const mayEdit = ({ createdBy }: DetailsCommentFragment) => issue.moderator || createdBy.id === userId;
    return {
        id: issue.id,
        title: issue.title,
        createdAt: issue.createdAt,
        createdBy: issue.createdBy,
        lastUpdatedAt: issue.lastUpdatedAt,
        importedFrom: importSource(issue),
        canManage: issue.manageIssues,
        canComment: issue.comment,
        canCreateLabelsOn: issue.trackables.nodes.filter(({ manageLabels }) => manageLabels),
        type: issue.type,
        state: issue.state,
        incomingRelations: { totalCount: issue.incomingRelations.nodes.length },
        outgoingRelations: { totalCount: issue.outgoingRelations.nodes.length },
        typeId: issue.type.id,
        stateId: issue.state.id,
        priorityId: issue.priority?.id ?? null,
        options: {
            types: template.issueTypes.nodes,
            states: template.issueStates.nodes,
            priorities: template.issuePriorities.nodes,
            assignmentTypes: template.assignmentTypes.nodes,
            relationTypes: template.relationTypes.nodes
        },
        trackables: issue.trackables.nodes,
        labels: issue.labels.nodes,
        assignments: issue.assignments.nodes.map(({ id, user, type }) => ({ id, user, typeId: type?.id ?? null })),
        assignedToMe: issue.assignments.nodes.some(({ user }) => user.id === userId),
        fields: template.templateFieldSpecifications.map(({ name, value }) => ({
            name,
            schema: value as unknown,
            value: values.get(name) ?? null
        })),
        affects: issue.affects.nodes
            .map(affectedEntity)
            .sort((a, b) => a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name)),
        outgoing: outgoingRelations(issue),
        incoming: incomingRelations(issue),
        artefacts: issue.artefacts.nodes.map(artefactDetails),
        description: { ...comment(issue.body), canEdit: mayEdit(issue.body) },
        comments: issue.issueComments.nodes.map((item) => ({
            ...comment(item),
            isDeleted: item.isDeleted,
            canEdit: !item.isDeleted && mayEdit(item),
            answersId: item.answers?.id,
            artefacts: item.referencedArtefacts.nodes.map(artefactDetails)
        }))
    };
}

export function artefactDetails(artefact: DetailsArtefactFragment): Artefact {
    const { id, file, from, to, trackable } = artefact;
    return { id, file, from, to, trackableId: trackable.id, label: artefactLabel(artefact) };
}

export function importSource(item: {
    provenance: { kind: string };
    importedFrom: { name: string; ims: { name: string } | null } | null;
}): ImportSource | undefined {
    return item.provenance.kind === "IMPORTED"
        ? { project: item.importedFrom?.name, ims: item.importedFrom?.ims?.name }
        : undefined;
}

function comment(item: DetailsCommentFragment): Omit<Comment, "canEdit"> {
    const { id, body, createdAt, createdBy, bodyLastEditedAt, bodyLastEditedBy } = item;
    return {
        id,
        text: body,
        createdAt,
        createdBy,
        edited: bodyLastEditedAt === createdAt ? undefined : { at: bodyLastEditedAt, by: bodyLastEditedBy.displayName },
        importedFrom: importSource(item),
        isDeleted: false,
        artefacts: []
    };
}

function outgoingRelations({ outgoingRelations, template, manageIssues }: LoadedIssue): Relation[] {
    return outgoingRelations.nodes.map(({ id, type, relatedIssue }) => ({
        id,
        type,
        issue: relatedIssue && { ...relatedIssue, trackables: relatedIssue.trackables.nodes },
        canManage: manageIssues,
        types: template.relationTypes.nodes
    }));
}

/** They belong to the other issue: its permissions and its template count */
function incomingRelations({ incomingRelations }: LoadedIssue): Relation[] {
    return incomingRelations.nodes.map(({ id, type, issue }) => ({
        id,
        type: type && { id: type.id, name: type.inverseName },
        issue: issue && { ...issue, trackables: issue.trackables.nodes },
        canManage: issue?.manageIssues ?? false,
        types: issue?.template.relationTypes.nodes.map(({ id, inverseName }) => ({ id, name: inverseName })) ?? []
    }));
}
