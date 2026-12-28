import type { DetailsHistoryItemFragment } from "../../../gql/graphql";
import type { HistoryItem } from "../../../shared/issueApi";
import { artefactLabel } from "../../artefacts/openArtefact";
import { affectedEntity } from "./affectedEntity";
import { importSource } from "./loadedIssue";

export function historyItem(item: DetailsHistoryItemFragment): HistoryItem {
    return {
        id: item.id,
        createdAt: item.createdAt,
        createdBy: item.createdBy,
        importedFrom: importSource(item),
        text: describe(item)
    };
}

/** Things the user may not see any more are null */
function describe(item: DetailsHistoryItemFragment): string {
    switch (item.__typename) {
        case "AddedAffectedEntityEvent":
            return `added ${entityName(item.addedAffectedEntity)} to the affected entities`;
        case "RemovedAffectedEntityEvent":
            return `removed ${entityName(item.removedAffectedEntity)} from the affected entities`;
        case "AddedArtefactEvent":
            return `added the artefact ${item.addedArtefact ? artefactLabel(item.addedArtefact) : "?"}`;
        case "RemovedArtefactEvent":
            return `removed the artefact ${item.removedArtefact ? artefactLabel(item.removedArtefact) : "?"}`;
        case "AddedLabelEvent":
            return `added the label ${name(item.addedLabel)}`;
        case "RemovedLabelEvent":
            return `removed the label ${name(item.removedLabel)}`;
        case "AddedToPinnedIssuesEvent":
            return `pinned the issue on ${name(item.pinnedOn)}`;
        case "RemovedFromPinnedIssuesEvent":
            return `unpinned the issue on ${name(item.unpinnedOn)}`;
        case "AddedToTrackableEvent":
            return `added the issue to ${name(item.addedToTrackable)}`;
        case "RemovedFromTrackableEvent":
            return `removed the issue from ${name(item.removedFromTrackable)}`;
        case "Assignment":
            return `assigned ${item.user.displayName}${item.initialType ? ` as ${item.initialType.name}` : ""}`;
        case "AssignmentTypeChangedEvent":
            return `changed the assignment of ${item.assignment?.user.displayName ?? "?"} to ${name(item.newAssignmentType, "no type")}`;
        case "RemovedAssignmentEvent":
            return `removed the assignment of ${item.removedAssignment?.user.displayName ?? "?"}`;
        case "IssueRelation":
            return `added the relation ${name(item.initialRelationType, "to")} ${title(item.relatedIssue)}`;
        case "RelatedByIssueEvent":
            return `added the relation ${item.relation?.initialType?.inverseName ?? "from"} ${title(item.relation?.issue)}`;
        case "OutgoingRelationTypeChangedEvent":
            return `changed the relation to ${title(item.issueRelation?.relatedIssue)} to ${name(item.newRelationType, "no type")}`;
        case "IncomingRelationTypeChangedEvent":
            return `changed the relation from ${title(item.issueRelation?.issue)} to ${item.newInverseType?.inverseName ?? "no type"}`;
        case "RemovedOutgoingRelationEvent":
            return `removed the relation to ${title(item.removedRelation?.relatedIssue)}`;
        case "RemovedIncomingRelationEvent":
            return `removed the relation from ${title(item.removedRelation?.issue)}`;
        case "TitleChangedEvent":
            return `changed the title from “${item.oldTitle}” to “${item.newTitle}”`;
        case "StateChangedEvent":
            return `changed the state from ${name(item.oldState)} to ${name(item.newState)}`;
        case "TypeChangedEvent":
            return `changed the type from ${name(item.oldIssueType)} to ${name(item.newIssueType)}`;
        case "PriorityChangedEvent":
            return `changed the priority from ${name(item.oldPriority, "none")} to ${name(item.newPriority, "none")}`;
        case "TemplateChangedEvent":
            return `changed the template to ${name(item.newTemplate)}`;
        case "TemplatedFieldChangedEvent":
            return `changed ${item.fieldName} from ${fieldValue(item.oldValue)} to ${fieldValue(item.newValue)}`;
        case "RemovedTemplatedFieldEvent":
            return `removed the field ${item.fieldName}`;
        default:
            return "changed the issue";
    }
}

function name(named: { name: string } | null | undefined, missing = "?"): string {
    return named?.name ?? missing;
}

function title(issue: { title: string } | null | undefined): string {
    return issue ? `“${issue.title}”` : "an issue you may not see";
}

function entityName(entity: Parameters<typeof affectedEntity>[0] | null): string {
    return entity ? affectedEntity(entity).name : "?";
}

function fieldValue(value: unknown): string {
    if (value == null) {
        return "nothing";
    }
    return typeof value === "string" ? value : JSON.stringify(value);
}
