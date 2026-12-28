import * as vscode from "vscode";
import { nameOf, parentOf, uriKey } from "./uris";

/** Several files are often written at once, for example when a branch is checked out */
const DELAY = 200;

/** Tells when one of a changing set of files is created, changed or deleted */
export class ConfigWatcher implements vscode.Disposable {
    private readonly watchers = new Map<string, vscode.Disposable>();
    private timer: NodeJS.Timeout | undefined;

    constructor(private readonly onChange: () => void) {}

    watch(files: vscode.Uri[]): void {
        const wanted = new Map(files.map((file) => [uriKey(file), file]));
        for (const [key, watcher] of this.watchers) {
            if (wanted.has(key)) continue;
            watcher.dispose();
            this.watchers.delete(key);
        }
        for (const [key, file] of wanted) {
            if (!this.watchers.has(key)) this.watchers.set(key, this.create(file));
        }
    }

    dispose(): void {
        clearTimeout(this.timer);
        this.watch([]);
    }

    private create(file: vscode.Uri): vscode.Disposable {
        const watcher = vscode.workspace.createFileSystemWatcher(
            new vscode.RelativePattern(parentOf(file), nameOf(file))
        );
        const changed = () => {
            clearTimeout(this.timer);
            this.timer = setTimeout(this.onChange, DELAY);
        };
        watcher.onDidCreate(changed);
        watcher.onDidChange(changed);
        watcher.onDidDelete(changed);
        return watcher;
    }
}
