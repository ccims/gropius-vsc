import type { IssueListItemFragment, NewIssueOptionsQuery } from "../gql/graphql";
import type { IssueScope, MappedVersion } from "./issueScope";

/** What the webview with the list of issues can call */
export interface IssueListApi {
    /** What the view shows when it is loaded, later it gets events */
    shown(): Promise<Shown>;
    /** The components of the workspace */
    components(): Promise<ComponentOption[]>;
    versions(componentId: string): Promise<MappedVersion[]>;
    setScope(scope: IssueScope): Promise<void>;
    mapFolder(): Promise<void>;

    issues(request: IssueRequest): Promise<IssuePage>;
    /** Everything the issues of the component can be filtered by */
    filterOptions(componentId: string): Promise<FilterOption[]>;
    showIssue(issueId: string): Promise<void>;

    newIssueOptions(componentId: string): Promise<NewIssueOptions>;
    /** Creates the issue and shows it */
    createIssue(issue: NewIssue): Promise<void>;
    openUrl(url: string): Promise<void>;
}

export interface IssueListEvents {
    shown: Shown;
    /** The user asked for the issues of a component, so they are shown instead of an open form */
    showList: null;
    /** The user wants to create an issue */
    newIssue: IssueScope;
}

export interface Shown {
    scope: IssueScope | undefined;
    currentIssueId: string | undefined;
}

export interface ComponentOption {
    id: string;
    name: string;
}

export type FilterKind = "status" | "state" | "person" | "type" | "priority" | "label";

export interface FilterOption {
    kind: FilterKind;
    /** Of the state, type, priority or label; otherwise one of {@link generalFilters} */
    id: string;
    name: string;
    /** Only of types */
    iconPath?: string;
    /** Only of labels */
    color?: string;
}

export const openIssues: FilterOption = { kind: "status", id: "open", name: "Open issues" };

/** The options every component has */
export const generalFilters: FilterOption[] = [
    openIssues,
    { kind: "status", id: "closed", name: "Closed issues" },
    { kind: "person", id: "assigned", name: "Assigned to me" },
    { kind: "person", id: "created", name: "Created by me" }
];

export type SortField = "updated" | "created" | "title" | "priority";

export interface IssueSort {
    field: SortField;
    descending: boolean;
}

export interface IssueRequest {
    scope: IssueScope;
    /** What the user typed. The results are sorted by relevance if it contains a word. */
    search: string;
    /** Options of the same kind are alternatives */
    filter: FilterOption[];
    sort: IssueSort;
    skip: number;
    first: number;
}

export type IssueListItem = IssueListItemFragment;

export interface IssuePage {
    issues: IssueListItem[];
    hasMore: boolean;
    /** Unknown for a search */
    total: number | undefined;
}

type ComponentOptions = Extract<NewIssueOptionsQuery["node"], { __typename: "Component" }>;

export type IssueTemplateOption = NewIssueOptionsQuery["issueTemplates"]["nodes"][number];
export type LabelOption = ComponentOptions["labels"]["nodes"][number];

export interface NewIssueOptions {
    canCreate: boolean;
    /** The templates the component already uses come first */
    templates: IssueTemplateOption[];
    /** Empty if the user may not add labels to issues of the component */
    labels: LabelOption[];
    /** Empty if the user may not say which versions are affected */
    versions: MappedVersion[];
}

export interface NewIssue {
    componentId: string;
    templateId: string;
    typeId: string;
    stateId: string;
    title: string;
    body: string;
    templatedFields: { name: string; value: unknown }[];
    labelIds: string[];
    affectedVersionId: string | undefined;
}
