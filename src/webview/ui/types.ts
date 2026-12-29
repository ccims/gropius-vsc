export interface User {
    displayName: string;
    username?: string | null;
    avatar: string;
}

export interface Label {
    name: string;
    description?: string;
    color: string;
}

export interface IssueIconInfo {
    type: { name?: string; iconPath: string };
    state: { name?: string; isOpen: boolean };
    incomingRelations?: { totalCount: number };
    outgoingRelations?: { totalCount: number };
}

/** Loads the image of a `gropius-attachment:` address as `data:` or `blob:` URL, undefined if there is none */
export type ResolveImage = (id: string) => Promise<string | undefined>;
