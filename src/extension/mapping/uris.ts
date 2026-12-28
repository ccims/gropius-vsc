import * as vscode from "vscode";

/** The file system of the workspace does not distinguish upper and lower case */
function ignoresCase(uri: vscode.Uri): boolean {
    return /^\/[a-z]:/i.test(uri.path) || (uri.scheme === "file" && process.platform !== "linux");
}

/** The same for all spellings of the address of a file or folder */
export function uriKey(uri: vscode.Uri): string {
    const path = uri.path.replace(/\/+$/, "");
    return `${uri.scheme}://${uri.authority.toLowerCase()}${ignoresCase(uri) ? path.toLowerCase() : path}`;
}

/** @returns whether the uri is the folder or something in it */
export function isWithin(uri: vscode.Uri, folder: vscode.Uri): boolean {
    return `${uriKey(uri)}/`.startsWith(`${uriKey(folder)}/`);
}

/** @returns the item with the deepest folder that contains the uri */
export function mostSpecific<T extends { uri: vscode.Uri }>(items: readonly T[], uri: vscode.Uri): T | undefined {
    return items
        .filter((item) => isWithin(uri, item.uri))
        .reduce<T | undefined>(
            (best, item) => (!best || uriKey(item.uri).length > uriKey(best.uri).length ? item : best),
            undefined
        );
}

/** @returns the path of a uri in a folder that contains it, "/" for the folder itself */
export function pathWithin(uri: vscode.Uri, folder: vscode.Uri): string {
    return uri.path.slice(folder.path.replace(/\/+$/, "").length).replace(/\/+$/, "") || "/";
}

export function parentOf(uri: vscode.Uri): vscode.Uri {
    return vscode.Uri.joinPath(uri, "..");
}

export function nameOf(uri: vscode.Uri): string {
    return uri.path.split("/").at(-1) ?? "";
}
