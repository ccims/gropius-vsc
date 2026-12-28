import * as vscode from "vscode";
import type { MappingService } from "./mappingService";
import { pathWithin, uriKey } from "./uris";

interface FolderItem extends vscode.QuickPickItem {
    /** Undefined to open the dialog */
    uri?: vscode.Uri;
}

/** @returns the folder and the ones directly in it, without hidden ones */
async function candidates(folder: vscode.Uri): Promise<vscode.Uri[]> {
    const children = await vscode.workspace.fs.readDirectory(folder).then(undefined, () => []);
    return [
        folder,
        ...children
            .filter(([name, type]) => type & vscode.FileType.Directory && !/^\.|^node_modules$/.test(name))
            .map(([name]) => vscode.Uri.joinPath(folder, name))
    ];
}

/** Offers the folders that are mapped or likely to be, all others can be selected in a dialog */
export async function pickFolder(mapping: MappingService): Promise<vscode.Uri | undefined> {
    const workspaceFolders = vscode.workspace.workspaceFolders ?? [];
    const found = (await Promise.all(workspaceFolders.map(({ uri }) => candidates(uri)))).flat();
    const mapped = mapping.configs.entries.map(({ uri }) => uri);
    const folders = new Map([...mapped, ...found].map((uri) => [uriKey(uri), uri]));
    const items = [...folders.values()]
        .map((uri): FolderItem => ({
            uri,
            label: `$(folder) ${folderName(uri)}`,
            description: mapping.components.find((component) => uriKey(component.uri) === uriKey(uri))?.name
        }))
        .sort((a, b) => a.label.localeCompare(b.label));
    const other: FolderItem = { label: "$(folder-opened) Other Folder…" };
    const picked = await vscode.window.showQuickPick([...items, other], {
        title: "Map Folder to Component",
        placeHolder: "Which folder contains the component?"
    });
    if (!picked || picked.uri) return picked?.uri;
    const selected = await vscode.window.showOpenDialog({
        canSelectFiles: false,
        canSelectFolders: true,
        defaultUri: workspaceFolders[0]?.uri,
        openLabel: "Map Folder"
    });
    return selected?.[0];
}

/** @returns the path as the user knows it, starting with the name of the workspace folder */
export function folderName(uri: vscode.Uri): string {
    const folder = vscode.workspace.getWorkspaceFolder(uri);
    return folder ? (folder.name + pathWithin(uri, folder.uri)).replace(/\/$/, "") : uri.path;
}
