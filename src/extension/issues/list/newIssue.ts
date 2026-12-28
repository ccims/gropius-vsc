import {
    AddLabelToNewIssueDocument,
    CreateIssueDocument,
    NewIssueOptionsDocument,
    SetVersionAffectedByNewIssueDocument
} from "../../../gql/graphql";
import type { NewIssue, NewIssueOptions } from "../../../shared/issueListApi";
import { errorMessage } from "../../../shared/rpc";
import { GropiusApiError } from "../../services";
import type { GropiusApi } from "../../services";

export async function newIssueOptions(api: GropiusApi, componentId: string): Promise<NewIssueOptions> {
    const { node, issueTemplates } = await api.query(NewIssueOptionsDocument, { component: componentId });
    if (node?.__typename !== "Component") {
        throw new GropiusApiError("The component does not exist any more, or you may not see it.");
    }
    const used = new Set(node.usedIssueTemplates.nodes.map(({ id }) => id));
    const { canCreate, canManage, canAffect, labels, versions } = node;
    return {
        canCreate,
        templates: issueTemplates.nodes.toSorted((a, b) => Number(used.has(b.id)) - Number(used.has(a.id))),
        labels: canManage ? labels.nodes : [],
        versions: canManage && canAffect ? versions.nodes : []
    };
}

export interface CreatedIssue {
    id: string;
    /** What could not be done after the issue was created */
    problem: string | undefined;
}

export async function createIssue(api: GropiusApi, issue: NewIssue): Promise<CreatedIssue> {
    const { createIssue } = await api.query(CreateIssueDocument, {
        input: {
            trackables: [issue.componentId],
            template: issue.templateId,
            type: issue.typeId,
            state: issue.stateId,
            title: issue.title,
            body: issue.body,
            templatedFields: issue.templatedFields
        }
    });
    const { id } = createIssue.issue;
    try {
        for (const label of issue.labelIds) {
            await api.query(AddLabelToNewIssueDocument, { issue: id, label });
        }
        if (issue.affectedVersionId !== undefined) {
            await api.query(SetVersionAffectedByNewIssueDocument, { issue: id, version: issue.affectedVersionId });
        }
        return { id, problem: undefined };
    } catch (error) {
        return { id, problem: errorMessage(error) };
    }
}
