/**
 * The mutations of the scenarios, only as far as the extension can see their results
 *
 * @param {ReturnType<import("./fixtures.mjs").createFixtures>} fixtures
 * @returns {Record<string, (input: any) => object>}
 */
export function createMutations({ entities, add, createIssue, alice }) {
    const get = (id) => {
        const entity = entities.get(id);
        if (!entity) {
            throw new Error(`Node ${id} does not exist`);
        }
        return entity;
    };
    /** Adds an event to the timeline of an issue */
    const event = (type, issue, fields) => {
        const item = add(type, { issue, createdBy: alice, ...fields });
        issue.timelineItems.push(item);
        return item;
    };

    return {
        changeIssueTitle({ issue: id, title }) {
            const issue = get(id);
            const titleChangedEvent = event("TitleChangedEvent", issue, { oldTitle: issue.title, newTitle: title });
            issue.title = title;
            return { titleChangedEvent };
        },
        changeIssueState({ issue: id, state }) {
            const issue = get(id);
            const stateChangedEvent = event("StateChangedEvent", issue, {
                oldState: issue.state,
                newState: get(state)
            });
            issue.state = get(state);
            return { stateChangedEvent };
        },
        createIssue({ title, body, type, state, template, templatedFields, trackables: [trackable] }) {
            return {
                issue: createIssue({
                    trackable: get(trackable),
                    title,
                    body,
                    type: get(type),
                    state: get(state),
                    template: get(template),
                    templatedFields
                })
            };
        },
        addLabelToIssue({ issue: id, label: labelId }) {
            const issue = get(id);
            const label = get(labelId);
            issue.labels.push(label);
            label.issues.push(issue);
            return { addedLabelEvent: event("AddedLabelEvent", issue, { addedLabel: label }) };
        },
        addAffectedEntityToIssue({ issue: id, affectedEntity: entityId }) {
            const issue = get(id);
            const addedAffectedEntity = get(entityId);
            issue.affects.push(addedAffectedEntity);
            return { addedAffectedEntityEvent: event("AddedAffectedEntityEvent", issue, { addedAffectedEntity }) };
        },
        createIssueComment({ issue: id, body, answers, referencedArtefacts }) {
            const issue = get(id);
            const issueComment = event("IssueComment", issue, {
                body,
                answers: answers ? get(answers) : null,
                bodyLastEditedBy: alice,
                referencedArtefacts: (referencedArtefacts ?? []).map(get)
            });
            issueComment.bodyLastEditedAt = issueComment.createdAt;
            issue.issueComments.push(issueComment);
            return { issueComment };
        },
        createArtefact({ trackable: id, template, ...fields }) {
            const trackable = get(id);
            const artefact = add("Artefact", {
                ...fields,
                trackable,
                template: get(template),
                issues: [],
                referencingComments: []
            });
            trackable.artefacts.push(artefact);
            return { artefact };
        },
        updateArtefact({ id, ...fields }) {
            return { artefact: Object.assign(get(id), fields) };
        },
        addArtefactToIssue({ issue: issueId, artefact: id }) {
            const [issue, artefact] = [get(issueId), get(id)];
            issue.artefacts.push(artefact);
            artefact.issues.push(issue);
            return { addedArtefactEvent: event("AddedArtefactEvent", issue, { addedArtefact: artefact }) };
        },
        deleteArtefact({ id }) {
            const artefact = get(id);
            for (const owner of [artefact.trackable, ...artefact.issues]) {
                owner.artefacts.splice(owner.artefacts.indexOf(artefact), 1);
            }
            entities.delete(id);
            return { id };
        },
        deleteIssueComment({ id }) {
            return { issueComment: Object.assign(get(id), { body: "", isDeleted: true }) };
        },
        updateBody({ id, body: text }) {
            const body = get(id);
            return { body: Object.assign(body, { body: text, bodyLastEditedAt: "2026-02-01T12:00:00Z" }) };
        },
        removeLabelFromIssue({ issue: id, label: labelId }) {
            const issue = get(id);
            const removedLabel = get(labelId);
            issue.labels = issue.labels.filter((label) => label !== removedLabel);
            removedLabel.issues = removedLabel.issues.filter((other) => other !== issue);
            return { removedLabelEvent: event("RemovedLabelEvent", issue, { removedLabel }) };
        },
        createAssignment({ issue: id, user, assignmentType }) {
            const issue = get(id);
            const type = assignmentType ? get(assignmentType) : null;
            const assignment = event("Assignment", issue, { user: get(user), type, initialType: type });
            issue.assignments.push(assignment);
            return { assignment };
        },
        changeIssueTemplatedField({ issue: id, name, value }) {
            const issue = get(id);
            const field = issue.templatedFields.find((field) => field.name === name);
            const templatedFieldChangedEvent = event("TemplatedFieldChangedEvent", issue, {
                fieldName: name,
                oldValue: field.value,
                newValue: value
            });
            field.value = value;
            return { templatedFieldChangedEvent };
        }
    };
}
