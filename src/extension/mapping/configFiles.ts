import * as vscode from "vscode";
import { CONFIG_NAME, parseConfig, parseWorkspaceConfig, problem, WORKSPACE_CONFIG_NAME } from "./config";
import type { ConfigEntry } from "./config";
import { nameOf, parentOf, uriKey } from "./uris";

/** A problem of one of the files */
export interface FileProblem {
    file: vscode.Uri;
    diagnostic: vscode.Diagnostic;
}

export interface MappingEntry extends ConfigEntry {
    /** The mapped folder */
    uri: vscode.Uri;
    file: vscode.Uri;
}

export interface Configs {
    entries: MappingEntry[];
    problems: FileProblem[];
    /** All places where a file is or could be */
    files: vscode.Uri[];
    /** The files that exist and contain mappings of folders */
    folderFiles: vscode.Uri[];
}

const NOWHERE = new vscode.Range(0, 0, 0, 0);

/** @returns the content of a file, undefined if it does not exist */
export async function readText(file: vscode.Uri): Promise<string | undefined> {
    try {
        return new TextDecoder().decode(await vscode.workspace.fs.readFile(file));
    } catch (error) {
        if (error instanceof vscode.FileSystemError && error.code === "FileNotFound") return undefined;
        throw error;
    }
}

/** Reads the files of all folders of the workspace, and those a workspace file refers to */
export async function readConfigs(workspaceFolders: readonly vscode.WorkspaceFolder[]): Promise<Configs> {
    const configs: Configs = { entries: [], problems: [], files: [], folderFiles: [] };
    const read = async (file: vscode.Uri): Promise<string | undefined> => {
        configs.files.push(file);
        try {
            return await readText(file);
        } catch (error) {
            const message = `The file cannot be read: ${error instanceof Error ? error.message : String(error)}`;
            configs.problems.push({ file, diagnostic: problem(message, NOWHERE) });
            return undefined;
        }
    };

    const folderFiles = new Map<string, vscode.Uri>();
    const missingAt = new Map<string, FileProblem>();
    for (const { uri } of workspaceFolders) {
        const file = vscode.Uri.joinPath(uri, CONFIG_NAME);
        folderFiles.set(uriKey(file), file);
    }
    await Promise.all(
        workspaceFolders.map(async ({ uri }) => {
            const file = vscode.Uri.joinPath(uri, WORKSPACE_CONFIG_NAME);
            const text = await read(file);
            if (text === undefined) return;
            const { references, problems } = parseWorkspaceConfig(text);
            configs.problems.push(...problems.map((diagnostic) => ({ file, diagnostic })));
            for (const { configPath, range } of references) {
                const target = vscode.Uri.joinPath(uri, configPath);
                const diagnostic = problem("The file does not exist.", range, vscode.DiagnosticSeverity.Warning);
                missingAt.set(uriKey(target), { file, diagnostic });
                folderFiles.set(uriKey(target), target);
            }
        })
    );

    const entries = await Promise.all(
        [...folderFiles].map(async ([key, file]) => {
            const text = await read(file);
            if (text === undefined) {
                const missing = missingAt.get(key);
                if (missing) configs.problems.push(missing);
                return [];
            }
            configs.folderFiles.push(file);
            const { entries, problems } = parseConfig(text);
            configs.problems.push(...problems.map((diagnostic) => ({ file, diagnostic })));
            return entries.map((entry) => ({
                ...entry,
                file,
                uri: vscode.Uri.joinPath(parentOf(file), ...entry.segments)
            }));
        })
    );
    configs.entries = withoutDuplicates(entries.flat(), configs.problems);
    configs.problems.push(...(await missingFolders(configs.entries)));
    return configs;
}

/** The file next to the folder knows it better than one further up */
function withoutDuplicates(entries: MappingEntry[], problems: FileProblem[]): MappingEntry[] {
    const byFolder = new Map<string, MappingEntry>();
    for (const entry of entries.toSorted((a, b) => a.segments.length - b.segments.length)) {
        const key = uriKey(entry.uri);
        const other = byFolder.get(key);
        if (other) {
            const place = uriKey(other.file) === uriKey(entry.file) ? "above" : `in ${other.file.path}`;
            const message = `Ignored, the folder is already mapped ${place}.`;
            const diagnostic = problem(message, entry.ranges.path, vscode.DiagnosticSeverity.Warning);
            problems.push({ file: entry.file, diagnostic });
        } else {
            byFolder.set(key, entry);
        }
    }
    return [...byFolder.values()];
}

async function missingFolders(entries: MappingEntry[]): Promise<FileProblem[]> {
    const problems = await Promise.all(
        entries.map(async ({ uri, file, ranges }): Promise<FileProblem[]> => {
            try {
                await vscode.workspace.fs.stat(uri);
                return [];
            } catch {
                const message = `The folder "${nameOf(uri)}" does not exist.`;
                return [{ file, diagnostic: problem(message, ranges.path, vscode.DiagnosticSeverity.Warning) }];
            }
        })
    );
    return problems.flat();
}
