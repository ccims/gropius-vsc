export interface MappedVersion {
    id: string;
    version: string;
}

/** Which issues are listed: those of a component, or only those that affect one of its versions */
export interface IssueScope {
    componentId: string;
    componentName: string;
    version?: MappedVersion;
}
