import * as vscode from "vscode";
import type { Session } from "./services";

type Server = Pick<Session, "url">;

export function componentUrl({ url }: Server, componentId: string, versionId?: string): string {
    const component = `${url}/components/${componentId}`;
    return versionId === undefined ? component : `${component}/versions/${versionId}`;
}

export function issueUrl(
    { url }: Server,
    trackable: { __typename: "Component" | "Project"; id: string },
    issueId: string
): string {
    return `${url}/${trackable.__typename === "Project" ? "projects" : "components"}/${trackable.id}/issues/${issueId}`;
}

/** Opens a link of a text written in Gropius; attachments are shown by the web frontend */
export async function openLink({ url }: Server, link: string): Promise<void> {
    const attachment = /^gropius-attachment:([\da-f-]+)$/.exec(link)?.[1];
    await openUrl(attachment ? `${url}/attachments/${attachment}` : link);
}

/** Opens pages and mail addresses; everything else is ignored, as it could run commands or open files */
export async function openUrl(url: string): Promise<void> {
    if (/^(https?|mailto):/i.test(url)) {
        // a Uri would lose which characters were encoded, VS Code only keeps the address if it gets the text
        await vscode.env.openExternal(url as unknown as vscode.Uri);
    }
}
