/** What the webview with the details of an issue can call */
export interface IssueApi {
    /** The issue the view has to show. Asked by the webview whenever it is loaded, for example after it was hidden. */
    currentIssueId(): Promise<string | undefined>;
    /** @returns undefined if the issue was deleted or the user may not see it */
    load(issueId: string): Promise<IssueDetails | undefined>;
    /** Everything that happened, except of the comments; oldest first */
    history(issueId: string): Promise<HistoryItem[]>;
    /** @returns the image as `data:` URL, undefined if it cannot be shown */
    image(attachmentId: string): Promise<string | undefined>;

    openIssue(issueId: string): Promise<void>;
    openArtefact(artefact: Artefact): Promise<void>;
    openUrl(url: string): Promise<void>;
    /** Asks for the details in VS Code and uses the selection in the editor */
    createArtefact(): Promise<void>;

    // An empty query finds what is most likely wanted
    searchLabels(issueId: string, query: string): Promise<Label[]>;
    searchUsers(issueId: string, query: string): Promise<User[]>;
    searchIssues(issueId: string, query: string): Promise<RelatedIssue[]>;
    searchAffectedEntities(issueId: string, query: string): Promise<AffectedEntity[]>;
    searchArtefacts(issueId: string, query: string): Promise<Artefact[]>;

    // The webview gets `issueChanged` before one of these returns
    setTitle(issueId: string, title: string): Promise<void>;
    setState(issueId: string, stateId: string): Promise<void>;
    setType(issueId: string, typeId: string): Promise<void>;
    setPriority(issueId: string, priorityId: string | null): Promise<void>;
    setField(issueId: string, name: string, value: unknown): Promise<void>;
    addLabel(issueId: string, labelId: string): Promise<void>;
    removeLabel(issueId: string, labelId: string): Promise<void>;
    /** Creates it on the component or project and adds it to the issue */
    createLabel(issueId: string, trackableId: string, label: NewLabel): Promise<void>;
    assign(issueId: string, userId: string, typeId: string | null): Promise<void>;
    assignMe(issueId: string, typeId: string | null): Promise<void>;
    setAssignmentType(issueId: string, assignmentId: string, typeId: string | null): Promise<void>;
    removeAssignment(issueId: string, assignmentId: string): Promise<void>;
    addAffectedEntity(issueId: string, entityId: string): Promise<void>;
    removeAffectedEntity(issueId: string, entityId: string): Promise<void>;
    addRelation(issueId: string, relatedIssueId: string, typeId: string | null): Promise<void>;
    setRelationType(issueId: string, relation: RelationRef, typeId: string | null): Promise<void>;
    removeRelation(issueId: string, relation: RelationRef): Promise<void>;
    addArtefact(issueId: string, artefactId: string): Promise<void>;
    removeArtefact(issueId: string, artefactId: string): Promise<void>;
    setDescription(issueId: string, bodyId: string, text: string): Promise<void>;
    addComment(issueId: string, comment: NewComment): Promise<void>;
    updateComment(issueId: string, commentId: string, change: CommentChange): Promise<void>;
    deleteComment(issueId: string, commentId: string): Promise<void>;
}

export interface IssueEvents {
    /** Another issue has to be shown, or none */
    issueSelected: { issueId: string | undefined };
}

export interface User {
    id: string;
    username: string | null;
    displayName: string;
    avatar: string;
}

export interface Named {
    id: string;
    name: string;
}

export interface NewLabel {
    name: string;
    description: string;
    color: string;
}

export interface Label extends NewLabel {
    id: string;
}

/** One of the values the template of the issue allows */
export interface Option extends Named {
    description?: string;
}

/** Where the sync got something from. The names are missing if the user may not see the project. */
export interface ImportSource {
    project?: string;
    ims?: string;
}

export interface IssueIconInfo {
    type: { name: string; iconPath: string };
    state: { name: string; isOpen: boolean };
    incomingRelations: { totalCount: number };
    outgoingRelations: { totalCount: number };
}

export interface IssueDetails extends IssueIconInfo {
    id: string;
    title: string;
    createdAt: string;
    createdBy: User;
    lastUpdatedAt: string;
    importedFrom?: ImportSource;
    canManage: boolean;
    canComment: boolean;
    /** The components and projects of the issue where the user may create labels */
    canCreateLabelsOn: Named[];
    typeId: string;
    stateId: string;
    priorityId: string | null;
    options: {
        types: Option[];
        states: Option[];
        priorities: Option[];
        assignmentTypes: Option[];
        relationTypes: Option[];
    };
    /** The components and projects the issue is on */
    trackables: Named[];
    labels: Label[];
    assignments: Assignment[];
    /** Whether the user is already assigned */
    assignedToMe: boolean;
    fields: TemplatedField[];
    affects: AffectedEntity[];
    outgoing: Relation[];
    incoming: Relation[];
    artefacts: Artefact[];
    description: Comment;
    comments: Comment[];
}

export interface Assignment {
    id: string;
    user: User;
    typeId: string | null;
}

export interface TemplatedField {
    name: string;
    /** JSON Type Definition, https://jsontypedef.com */
    schema: unknown;
    value: unknown;
}

export interface AffectedEntity extends Named {
    kind: AffectedEntityKind;
    description: string;
}

export type AffectedEntityKind =
    | "Project"
    | "Component"
    | "ComponentVersion"
    | "Interface"
    | "InterfacePart"
    | "InterfaceSpecification"
    | "InterfaceSpecificationVersion";

export interface RelatedIssue extends IssueIconInfo {
    id: string;
    title: string;
    trackables: Named[];
}

export interface Relation {
    id: string;
    type: Named | null;
    /** Null if the user may not see it */
    issue: RelatedIssue | null;
    /** The user may change and remove the relation, for an incoming one this depends on the other issue */
    canManage: boolean;
    /** The types the relation can have, named as seen from the shown issue */
    types: Named[];
}

export interface RelationRef {
    id: string;
    otherIssueId: string | undefined;
}

export interface Artefact {
    id: string;
    file: string;
    from: number | null;
    to: number | null;
    trackableId: string;
    /** For example `src/main.ts:10-20` */
    label: string;
}

export interface Comment {
    id: string;
    text: string;
    createdAt: string;
    createdBy: User;
    /** Undefined if the text was not changed since */
    edited?: { at: string; by: string };
    importedFrom?: ImportSource;
    isDeleted: boolean;
    canEdit: boolean;
    /** The comment (or description) this is an answer to */
    answersId?: string;
    artefacts: Artefact[];
}

export interface HistoryItem {
    id: string;
    createdAt: string;
    createdBy: User;
    importedFrom?: ImportSource;
    /** What the user did, for example `added the label bug` */
    text: string;
}

export interface NewComment {
    text: string;
    answersId?: string;
    artefactIds: string[];
}

export interface CommentChange {
    text: string;
    addedArtefactIds: string[];
    removedArtefactIds: string[];
}
