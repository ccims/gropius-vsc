import { expect, test } from "vitest";
import { historyItem } from "../../../src/extension/issues/details/history";
import { issueDetails } from "../../../src/extension/issues/details/loadedIssue";
import type { LoadedIssue } from "../../../src/extension/issues/details/loadedIssue";

const at = "2026-01-01T00:00:00Z";
const user = (id: string) => ({ id, username: id, displayName: id.toUpperCase(), avatar: "" });
const own = { provenance: { kind: "NATIVE" }, importedFrom: null };
const comment = (id: string, createdBy: string) => ({
    ...own,
    id,
    body: `Text of ${id}`,
    createdAt: at,
    createdBy: user(createdBy),
    bodyLastEditedAt: at,
    bodyLastEditedBy: user(createdBy)
});
const nodes = <T>(...items: T[]) => ({ nodes: items });
const other = (manageIssues: boolean) => ({
    id: "other",
    title: "Other",
    manageIssues,
    trackables: nodes({ id: "shop", name: "Shop" }),
    template: { relationTypes: nodes({ id: "blocks", name: "blocks", inverseName: "blocked by" }) }
});

function issue(changes: object = {}): LoadedIssue {
    return {
        ...own,
        __typename: "Issue",
        id: "issue",
        title: "Title",
        createdAt: at,
        createdBy: user("bob"),
        lastUpdatedAt: at,
        manageIssues: false,
        comment: true,
        moderator: false,
        type: { id: "bug", name: "Bug", iconPath: "" },
        state: { id: "open", name: "Open", isOpen: true },
        priority: null,
        template: {
            issueTypes: nodes(),
            issueStates: nodes(),
            issuePriorities: nodes(),
            assignmentTypes: nodes(),
            relationTypes: nodes({ id: "needs", name: "needs", inverseName: "needed by" }),
            templateFieldSpecifications: [
                { name: "estimate", value: { type: "float64" } },
                { name: "new", value: { type: "string" } }
            ]
        },
        templatedFields: [
            { name: "estimate", value: 3 },
            { name: "removed from the template", value: 1 }
        ],
        trackables: nodes(
            { id: "shop", name: "Shop", manageLabels: true },
            { id: "cart", name: "Cart", manageLabels: false }
        ),
        labels: nodes(),
        assignments: nodes({ id: "a1", user: user("alice"), type: null }),
        affects: nodes(),
        outgoingRelations: nodes({ id: "r1", type: null, relatedIssue: null }),
        incomingRelations: nodes(),
        artefacts: nodes({
            id: "f1",
            file: "gropius-file://shop/src/a%20b.ts",
            from: 3,
            to: 5,
            trackable: { id: "shop" }
        }),
        body: comment("body", "bob"),
        issueComments: nodes(),
        ...changes
    } as unknown as LoadedIssue;
}

test("shows the fields of the template, the readable artefacts and where labels can be created", () => {
    const details = issueDetails(issue(), "alice");
    expect(details.fields).toEqual([
        { name: "estimate", schema: { type: "float64" }, value: 3 },
        { name: "new", schema: { type: "string" }, value: null }
    ]);
    expect(details.artefacts[0]).toMatchObject({ label: "src/a b.ts:3-5", trackableId: "shop" });
    expect(details.canCreateLabelsOn.map(({ id }) => id)).toEqual(["shop"]);
    expect(details.assignedToMe).toBe(true);
    expect(issueDetails(issue(), "bob").assignedToMe).toBe(false);
});

test("a text can be edited by its author and by moderators, but not once it is deleted", () => {
    const issueComments = nodes(
        { ...comment("mine", "alice"), isDeleted: false, answers: { id: "body" }, referencedArtefacts: nodes() },
        { ...comment("theirs", "bob"), isDeleted: false, answers: null, referencedArtefacts: nodes() },
        { ...comment("deleted", "alice"), isDeleted: true, answers: null, referencedArtefacts: nodes() }
    );
    const editable = (moderator: boolean) => {
        const { description, comments } = issueDetails(issue({ issueComments, moderator }), "alice");
        return [description, ...comments].filter(({ canEdit }) => canEdit).map(({ id }) => id);
    };
    expect(editable(false)).toEqual(["mine"]);
    expect(editable(true)).toEqual(["body", "mine", "theirs"]);
    expect(issueDetails(issue({ issueComments }), "alice").comments[0].answersId).toBe("body");
});

test("an incoming relation has the permission and the types of the other issue", () => {
    const relation = (manageIssues: boolean) => ({
        id: "r2",
        type: { id: "blocks", name: "blocks", inverseName: "blocked by" },
        issue: other(manageIssues)
    });
    const incoming = (manageIssues: boolean) =>
        issueDetails(issue({ manageIssues: true, incomingRelations: nodes(relation(manageIssues)) }), "alice")
            .incoming[0];
    expect(incoming(true)).toMatchObject({
        type: { id: "blocks", name: "blocked by" },
        canManage: true,
        types: [{ id: "blocks", name: "blocked by" }],
        issue: { title: "Other", trackables: [{ name: "Shop" }] }
    });
    expect(incoming(false).canManage).toBe(false);
});

test("a relation to an issue the user may not see stays visible", () => {
    const { outgoing, outgoingRelations } = issueDetails(issue({ manageIssues: true }), "alice");
    expect(outgoing[0]).toMatchObject({ issue: null, type: null, canManage: true });
    expect(outgoingRelations.totalCount).toBe(1);
});

test("says who edited a text and where it was imported from", () => {
    const body = {
        ...comment("body", "bob"),
        bodyLastEditedAt: "2026-01-02T00:00:00Z",
        bodyLastEditedBy: user("carol"),
        provenance: { kind: "IMPORTED" },
        importedFrom: { name: "shop", ims: { name: "GitHub" } }
    };
    const { description, importedFrom } = issueDetails(issue({ body }), "alice");
    expect(description.edited).toEqual({ at: "2026-01-02T00:00:00Z", by: "CAROL" });
    expect(description.importedFrom).toEqual({ project: "shop", ims: "GitHub" });
    expect(importedFrom).toBeUndefined();
});

test("describes the history, also with things the user may not see any more", () => {
    const text = (item: object) =>
        historyItem({ ...own, id: "1", createdAt: at, createdBy: user("bob"), ...item } as never).text;
    expect(text({ __typename: "StateChangedEvent", oldState: { name: "Open" }, newState: { name: "Done" } })).toBe(
        "changed the state from Open to Done"
    );
    expect(text({ __typename: "PriorityChangedEvent", oldPriority: null, newPriority: { name: "High" } })).toBe(
        "changed the priority from none to High"
    );
    expect(
        text({ __typename: "TemplatedFieldChangedEvent", fieldName: "env", oldValue: null, newValue: { os: "Linux" } })
    ).toBe('changed env from nothing to {"os":"Linux"}');
    expect(text({ __typename: "AddedLabelEvent", addedLabel: null })).toBe("added the label ?");
    expect(text({ __typename: "RemovedOutgoingRelationEvent", removedRelation: null })).toBe(
        "removed the relation to an issue you may not see"
    );
    expect(text({ __typename: "EventOfALaterVersion" })).toBe("changed the issue");
});
