/** The data of the mock: a small web shop */

export const account = { username: "alice", password: "alice-password" };
export const clientId = "11111111-0000-4000-8000-000000000001";

/** Names the entities the scenarios refer to. The ids in `test/e2e/workspace` are those of the shop and its frontend. */
export function createFixtures() {
    /** @type {Map<string, import("./graphql.mjs").Entity>} */
    const entities = new Map();
    let created = 0;
    /** @type {import("./graphql.mjs").Entity | undefined} */
    let alice;

    /** Every entity gets an id and dates; both are the same in every run */
    const add = (__typename, fields) => {
        const number = String(++created).padStart(12, "0");
        const createdAt = new Date(Date.UTC(2026, 0, 1, 12, created)).toISOString();
        const entity = {
            __typename,
            id: `00000000-0000-4000-8000-${number}`,
            description: "",
            createdAt,
            lastModifiedAt: createdAt,
            createdBy: alice,
            lastModifiedBy: alice,
            provenance: { kind: "LOCAL" },
            ...fields
        };
        entities.set(entity.id, entity);
        return entity;
    };

    const user = (username, displayName) =>
        add("GropiusUser", { username, displayName, avatar: "https://example.org/", participatedIssues: [] });
    alice = user("alice", "Alice Archer");
    const bob = user("bob", "Bob Builder");

    const named = (type, names) => names.map((name) => add(type, { name }));
    const iconPath =
        "M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10 10-4.5 10-10S17.5 2 12 2M12 20c-4.4 0-8-3.6-8-8s3.6-8 8-8 8 3.6 8 8-3.6 8-8 8";
    const issueTypes = named("IssueType", ["Bug", "Feature"]).map((type) => Object.assign(type, { iconPath }));
    const [open, inProgress, closed] = ["Open", "In progress", "Closed"].map((name) =>
        add("IssueState", { name, isOpen: name !== "Closed" })
    );
    const [low, high] = ["Low", "High"].map((name, value) => add("IssuePriority", { name, value, iconPath }));
    const [assignee, reviewer] = named("AssignmentType", ["Assignee", "Reviewer"]);
    const dependsOn = add("IssueRelationType", { name: "Depends on", inverseName: "Required by" });
    const issueTemplate = add("IssueTemplate", {
        name: "Shop issue",
        isAbstract: false,
        isDeprecated: false,
        issueTypes,
        issueStates: [open, inProgress, closed],
        issuePriorities: [low, high],
        assignmentTypes: [assignee, reviewer],
        relationTypes: [dependsOn],
        templateFieldSpecifications: [{ name: "estimate", value: { type: "string", nullable: true } }]
    });
    const artefactTemplate = add("ArtefactTemplate", { name: "Source code", isAbstract: false, isDeprecated: false });
    const versionTemplate = add("ComponentVersionTemplate", { name: "Service version" });
    const componentTemplate = add("ComponentTemplate", {
        name: "Service",
        componentVersionTemplate: versionTemplate,
        fill: { color: "#4060c0" },
        shapeType: "RECT"
    });

    const usedBy = (issues, values) => [...new Set(issues.flatMap(values))];

    const component = (id, name, versions) => {
        const result = add("Component", {
            id,
            name,
            template: componentTemplate,
            labels: [],
            issues: [],
            artefacts: [],
            usedIssueTypes: () => usedBy(result.issues, ({ type }) => [type]),
            usedIssueStates: () => usedBy(result.issues, ({ state }) => [state]),
            usedIssuePriorities: () => usedBy(result.issues, ({ priority }) => (priority ? [priority] : [])),
            usedIssueTemplates: () => usedBy(result.issues, ({ template }) => [template]),
            usedLabels: () => usedBy(result.issues, ({ labels }) => labels)
        });
        result.versions = versions.map(([versionId, version]) =>
            add("ComponentVersion", {
                id: versionId,
                version,
                component: result,
                template: versionTemplate,
                affectingIssues: [],
                aggregatedIssues: [],
                includingProjects: [],
                incomingRelations: [],
                outgoingRelations: []
            })
        );
        return result;
    };
    const frontend = component("22222222-0000-4000-8000-000000000001", "Shop frontend", [
        ["33333333-0000-4000-8000-000000000001", "1.0"],
        ["33333333-0000-4000-8000-000000000002", "2.0"]
    ]);
    const backend = component("22222222-0000-4000-8000-000000000002", "Shop backend", [
        ["33333333-0000-4000-8000-000000000003", "1.0"]
    ]);
    const project = add("Project", {
        id: "44444444-0000-4000-8000-000000000001",
        name: "Shop",
        components: [frontend.versions[1], backend.versions[0]]
    });
    project.components.forEach((version) => version.includingProjects.push(project));
    const calls = add("Relation", {
        start: frontend.versions[1],
        end: backend.versions[0],
        template: add("RelationTemplate", { name: "Calls", markerType: "ARROW" })
    });
    frontend.versions[1].outgoingRelations.push(calls);
    backend.versions[0].incomingRelations.push(calls);

    const label = (trackable, name, color) => {
        const result = add("Label", { name, color, trackables: [trackable], issues: [] });
        trackable.labels.push(result);
        return result;
    };
    const urgent = label(frontend, "urgent", "#d73a4a");
    label(frontend, "design", "#4060c0");

    const createIssue = ({
        trackable,
        title,
        body = "",
        type = issueTypes[0],
        state = open,
        affects = [],
        ...fields
    }) => {
        const issue = add("Issue", {
            title,
            type,
            state,
            priority: null,
            template: issueTemplate,
            templatedFields: [{ name: "estimate", value: null }],
            trackables: [trackable],
            labels: [],
            affects,
            assignments: [],
            artefacts: [],
            incomingRelations: [],
            outgoingRelations: [],
            participants: [alice],
            ...fields
        });
        issue.lastUpdatedAt = issue.createdAt;
        issue.body = add("Body", { body, bodyLastEditedAt: issue.createdAt, bodyLastEditedBy: alice, issue });
        issue.timelineItems = [issue.body];
        issue.issueComments = [];
        alice.participatedIssues.push(issue);
        trackable.issues.push(issue);
        affects.forEach((version) => version.affectingIssues?.push(issue));
        return issue;
    };

    const checkout = createIssue({
        trackable: frontend,
        title: "Checkout button does nothing",
        body: "The button of the **cart** does not react.\n\n- [ ] Reproduce\n- [x] Report",
        priority: high,
        labels: [urgent],
        affects: [frontend.versions[1]],
        templatedFields: [{ name: "estimate", value: "2 h" }]
    });
    urgent.issues.push(checkout);
    const payment = createIssue({
        trackable: backend,
        title: "Payment service answers slowly",
        state: inProgress,
        affects: [backend.versions[0]]
    });
    createIssue({ trackable: frontend, title: "Dark theme", type: issueTypes[1], affects: [frontend.versions[0]] });
    createIssue({ trackable: frontend, title: "Typo on the start page", state: closed });

    const comment = add("IssueComment", {
        body: "It works after a reload.",
        createdBy: bob,
        issue: checkout,
        bodyLastEditedAt: checkout.createdAt,
        bodyLastEditedBy: bob,
        referencedArtefacts: []
    });
    checkout.issueComments.push(comment);
    const assignment = add("Assignment", { user: bob, type: assignee, initialType: assignee, issue: checkout });
    checkout.assignments.push(assignment);
    const relation = add("IssueRelation", {
        issue: checkout,
        relatedIssue: payment,
        type: dependsOn,
        initialType: dependsOn
    });
    checkout.outgoingRelations.push(relation);
    payment.incomingRelations.push(relation);
    checkout.timelineItems.push(comment, assignment, relation);
    const artefact = add("Artefact", {
        file: `gropius-file://${frontend.id}/src/cart.ts`,
        from: 3,
        to: 5,
        template: artefactTemplate,
        templatedFields: [],
        trackable: frontend,
        issues: [checkout],
        referencingComments: []
    });
    checkout.artefacts.push(artefact);
    frontend.artefacts.push(artefact);

    for (const version of [frontend.versions[1], backend.versions[0]]) {
        const issues = version.affectingIssues;
        const aggregated = add("AggregatedIssue", {
            type: issueTypes[0],
            count: issues.length,
            isOpen: true,
            issues,
            relationPartner: version,
            incomingRelations: [],
            outgoingRelations: []
        });
        version.aggregatedIssues.push(aggregated);
        issues.forEach((issue) => (issue.aggregatedBy = [aggregated]));
    }

    return { entities, add, createIssue, alice, bob, frontend, backend, project, checkout, payment, comment, artefact };
}
