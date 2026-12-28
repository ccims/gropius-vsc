import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { readdir, readFile, stat, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { vi } from "vitest";
import * as vscode from "../vscode";

interface Folder {
    uri: vscode.Uri;
    name: string;
    index: number;
}

const notFound = () => {
    throw new vscode.FileSystemError("FileNotFound");
};

/** Lets the stub of VS Code work on folders of the disk */
export function openWorkspace(...folders: string[]) {
    const workspaceFolders: Folder[] = folders.map((folder, index) => ({
        uri: vscode.Uri.file(folder),
        name: path.basename(folder),
        index
    }));
    const foldersChanged = new vscode.EventEmitter<void>();
    const diagnostics: [vscode.Uri, vscode.Diagnostic[]][] = [];
    const executeCommand = vi.fn();
    Object.assign(vscode.workspace, {
        workspaceFolders,
        textDocuments: [],
        onDidChangeWorkspaceFolders: foldersChanged.event,
        getWorkspaceFolder: (uri: vscode.Uri) =>
            workspaceFolders
                .filter((folder) => `${uri.path}/`.startsWith(`${folder.uri.path}/`))
                .sort((a, b) => b.uri.path.length - a.uri.path.length)[0],
        fs: {
            readFile: (uri: vscode.Uri) => readFile(uri.path).catch(notFound),
            writeFile: (uri: vscode.Uri, content: Uint8Array) => writeFile(uri.path, content),
            stat: (uri: vscode.Uri) => stat(uri.path).catch(notFound),
            readDirectory: async (uri: vscode.Uri) =>
                (await readdir(uri.path, { withFileTypes: true })).map((entry) => [
                    entry.name,
                    entry.isDirectory() ? vscode.FileType.Directory : vscode.FileType.File
                ])
        },
        createFileSystemWatcher: () => ({
            onDidCreate: vi.fn(),
            onDidChange: vi.fn(),
            onDidDelete: vi.fn(),
            dispose: vi.fn()
        })
    });
    Object.assign(vscode.commands, { executeCommand });
    Object.assign(vscode.languages, {
        createDiagnosticCollection: () => ({
            clear: () => diagnostics.splice(0),
            set: (entries: typeof diagnostics) => diagnostics.push(...entries),
            dispose: vi.fn()
        })
    });
    return {
        executeCommand,
        /** File name, line (from 1) and message of all problems */
        problems: () =>
            diagnostics.flatMap(([uri, inFile]) =>
                inFile.map(({ range, message }) => `${path.basename(uri.path)}:${range.start.line + 1} ${message}`)
            )
    };
}

/** @returns a new folder with these files */
export function createFolder(files: Record<string, string>): { root: string; remove(): void } {
    const root = mkdtempSync(path.join(os.tmpdir(), "gropius-vsc-"));
    for (const [name, content] of Object.entries(files)) {
        mkdirSync(path.join(root, path.dirname(name)), { recursive: true });
        writeFileSync(path.join(root, name), content);
    }
    return { root, remove: () => rmSync(root, { recursive: true }) };
}
