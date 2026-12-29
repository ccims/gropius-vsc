import * as vscode from "vscode";
import type { GropiusApi } from "../services";
import { ComponentNode } from "./componentTree";
import { CONFIG_NAME } from "./config";
import { editConfig } from "./configEdit";
import type { MappingEdit } from "./configEdit";
import { readText } from "./configFiles";
import { folderName, pickFolder } from "./folderPick";
import type { MappingService } from "./mappingService";
import { pickTarget } from "./targetPick";
import { isWithin, mostSpecific, parentOf, pathWithin, uriKey } from "./uris";

/** Maps a folder, or changes or removes its mapping */
export async function mapFolder(mapping: MappingService, api: GropiusApi, argument: unknown): Promise<void> {
    const uri = argumentUri(argument) ?? (await pickFolder(mapping));
    if (!uri) return;
    const existing = mapping.configs.entries.find((entry) => uriKey(entry.uri) === uriKey(uri));
    const file = existing?.file ?? fileFor(mapping, uri);
    if (!file) {
        throw new Error("Only folders of the workspace can be mapped.");
    }
    checkSaved(file);

    const component = mapping.components.find((c) => uriKey(c.uri) === uriKey(uri));
    const picked = await pickTarget(api, folderName(uri), existing && (component?.name ?? "an unknown component"));
    if (!picked) return;
    const folder = parentOf(file);
    checkSaved(file);
    await write(file, {
        isFolder: (segments) => uriKey(vscode.Uri.joinPath(folder, ...segments)) === uriKey(uri),
        mapping: picked === "remove" ? undefined : { path: pathWithin(uri, folder), ...picked }
    });
    await mapping.refresh();
}

function argumentUri(argument: unknown): vscode.Uri | undefined {
    if (argument instanceof ComponentNode) return argument.component.uri;
    return argument instanceof vscode.Uri ? argument : undefined;
}

/** The nearest file above the folder, but not one of another workspace folder */
function fileFor(mapping: MappingService, uri: vscode.Uri): vscode.Uri | undefined {
    const root = vscode.workspace.getWorkspaceFolder(uri)?.uri;
    if (!root) return undefined;
    const existing = mapping.configs.folderFiles
        .map((file) => ({ file, uri: parentOf(file) }))
        .filter((folder) => isWithin(folder.uri, root));
    return mostSpecific(existing, uri)?.file ?? vscode.Uri.joinPath(root, CONFIG_NAME);
}

function checkSaved(file: vscode.Uri): void {
    const isOpen = ({ uri, isDirty }: vscode.TextDocument) => isDirty && uriKey(uri) === uriKey(file);
    if (vscode.workspace.textDocuments.some(isOpen)) {
        throw new Error(`${folderName(file)} has unsaved changes, save it first.`);
    }
}

async function write(file: vscode.Uri, edit: MappingEdit): Promise<void> {
    const text = (await readText(file)) ?? "";
    let edited: string;
    try {
        edited = editConfig(text, edit);
    } catch (error) {
        throw new Error(`${folderName(file)} is not valid, correct it first: ${(error as Error).message}`, {
            cause: error
        });
    }
    await vscode.workspace.fs.writeFile(file, new TextEncoder().encode(edited));
}
