import type { IssueTemplateOption, NewIssue } from "../../shared/issueListApi";
import { initialValue } from "../ui/templatedField";
import type { Draft } from "./savedState";

/**
 * Keeps what the user already entered if it fits to the template
 *
 * @param initialState the state the last issue with this template got
 */
export function applyTemplate(draft: Draft, template: IssueTemplateOption, initialState: string | undefined): void {
    draft.typeId = existing(template.issueTypes.nodes, draft.typeId) ?? onlyOne(template.issueTypes.nodes);
    const states = template.issueStates.nodes;
    draft.stateId =
        existing(states, draft.stateId) ??
        existing(states, initialState) ??
        onlyOne(states.filter(({ isOpen }) => isOpen));
    draft.fields = Object.fromEntries(
        template.templateFieldSpecifications.map(({ name, value }) => [
            name,
            // undefined: not valid when it was saved
            draft.fields[name] === undefined ? initialValue(value) : draft.fields[name]
        ])
    );
}

function existing(options: { id: string }[], id: string | undefined): string | undefined {
    return options.find((option) => option.id === id)?.id;
}

function onlyOne(options: { id: string }[]): string {
    return options.length === 1 ? options[0].id : "";
}

export function toNewIssue(draft: Draft): NewIssue {
    return {
        componentId: draft.scope.componentId,
        templateId: draft.templateId,
        typeId: draft.typeId,
        stateId: draft.stateId,
        title: draft.title.trim(),
        body: draft.body,
        templatedFields: Object.entries(draft.fields).map(([name, value]) => ({ name, value })),
        labelIds: draft.labels.map(({ id }) => id),
        affectedVersionId: draft.versionId || undefined
    };
}
