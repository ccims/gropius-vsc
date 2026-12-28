/** The little of the module "vscode" that the tested code needs; it only exists inside of VS Code */
import path from "node:path";

export class Disposable {
    static from(...items: { dispose(): unknown }[]): Disposable {
        return new Disposable(() => items.forEach((item) => item.dispose()));
    }
    constructor(readonly dispose: () => void) {}
}

export class EventEmitter<T> {
    private readonly listeners = new Set<(event: T) => unknown>();
    readonly event = (listener: (event: T) => unknown): Disposable => {
        this.listeners.add(listener);
        return new Disposable(() => this.listeners.delete(listener));
    };
    fire(event: T): void {
        [...this.listeners].forEach((listener) => listener(event));
    }
    dispose(): void {
        this.listeners.clear();
    }
}

export class Uri {
    static parse(value: string): Uri {
        const { protocol, host, pathname, search } = new URL(value);
        return new Uri(protocol.slice(0, -1), host, decodeURIComponent(pathname), search);
    }
    static file(file: string): Uri {
        return new Uri("file", "", file.replaceAll("\\", "/").replace(/^(?!\/)/, "/"));
    }
    static joinPath(uri: Uri, ...segments: string[]): Uri {
        return new Uri(uri.scheme, uri.authority, path.posix.join(uri.path, ...segments));
    }
    constructor(
        readonly scheme: string,
        readonly authority: string,
        readonly path: string,
        private readonly search = ""
    ) {}
    get query(): string {
        return this.search.slice(1);
    }
    get fsPath(): string {
        return this.path;
    }
    with({ scheme = this.scheme, authority = this.authority, path = this.path }: Partial<Uri>): Uri {
        return new Uri(scheme, authority, path, this.search);
    }
    toString(): string {
        return `${this.scheme}://${this.authority}${encodeURI(this.path)}${this.search}`;
    }
}

export class Position {
    constructor(
        readonly line: number,
        readonly character: number
    ) {}
}

export class Range {
    readonly start: Position;
    readonly end: Position;
    constructor(start: Position | number, end: Position | number, endLine?: number, endCharacter?: number) {
        this.start = typeof start === "number" ? new Position(start, end as number) : start;
        this.end = typeof end === "number" ? new Position(endLine!, endCharacter!) : end;
    }
    get isSingleLine(): boolean {
        return this.start.line === this.end.line;
    }
}

export class Selection extends Range {}

export enum TextEditorRevealType {
    Default = 0
}

export enum StatusBarAlignment {
    Right = 2
}

export enum DiagnosticSeverity {
    Error,
    Warning
}

export class Diagnostic {
    source?: string;
    constructor(
        readonly range: Range,
        readonly message: string,
        readonly severity: DiagnosticSeverity
    ) {}
}

export class FileSystemError extends Error {
    constructor(readonly code: string) {
        super(code);
    }
}

export class RelativePattern {
    constructor(
        readonly baseUri: Uri,
        readonly pattern: string
    ) {}
}

export enum TreeItemCollapsibleState {
    None,
    Collapsed,
    Expanded
}

export class TreeItem {
    constructor(
        readonly label: string,
        readonly collapsibleState: TreeItemCollapsibleState
    ) {}
}

export class ThemeIcon {
    static readonly Folder = new ThemeIcon("folder");
    constructor(readonly id: string) {}
}

export enum QuickPickItemKind {
    Separator = -1,
    Default = 0
}

export enum FileType {
    File = 1,
    Directory = 2
}

// Tests replace functions with `vi.spyOn` or add what else they need

export class CancellationTokenSource {
    private readonly cancelled = new EventEmitter<void>();
    readonly token = { isCancellationRequested: false, onCancellationRequested: this.cancelled.event };
    cancel(): void {
        if (!this.token.isCancellationRequested) {
            this.token.isCancellationRequested = true;
            this.cancelled.fire();
        }
    }
    dispose(): void {
        this.cancelled.dispose();
    }
}

export enum ProgressLocation {
    Notification = 15
}
export enum UIKind {
    Desktop = 1,
    Web = 2
}
export enum ConfigurationTarget {
    Global = 1,
    Workspace = 2
}
export enum InputBoxValidationSeverity {
    Info = 1,
    Warning = 2,
    Error = 3
}

const registeredCommands = new Map<string, (...args: unknown[]) => unknown>();
export const commands = {
    registerCommand(name: string, action: (...args: unknown[]) => unknown) {
        registeredCommands.set(name, action);
        return new Disposable(() => registeredCommands.delete(name));
    },
    executeCommand: async (name: string, ...args: unknown[]): Promise<unknown> =>
        registeredCommands.get(name)?.(...args)
};

export const window = {
    withProgress: async (_options: unknown, task: (progress: unknown, token: unknown) => Promise<unknown>) =>
        task({ report: () => undefined }, new CancellationTokenSource().token),
    showInputBox: async (_options?: unknown, _token?: unknown): Promise<string | undefined> => undefined,
    showInformationMessage: async (..._args: unknown[]): Promise<string | undefined> => undefined,
    showWarningMessage: async (..._args: unknown[]): Promise<string | undefined> => undefined,
    showErrorMessage: async (..._args: unknown[]): Promise<string | undefined> => undefined,
    registerUriHandler: (_handler: { handleUri(uri: Uri): unknown }) => new Disposable(() => undefined)
};

export const env = {
    remoteName: undefined as string | undefined,
    uiKind: UIKind.Desktop,
    uriScheme: "vscode",
    clipboard: { writeText: async (_text: string): Promise<void> => undefined },
    asExternalUri: async (uri: Uri): Promise<Uri> => uri,
    openExternal: async (_uri: { toString(): string }): Promise<boolean> => true
};

/** Settings by their full name; change them with `update` to fire the event */
export const settings: Record<string, unknown> = {};
const configurationChanged = new EventEmitter<{ affectsConfiguration(section: string): boolean }>();
export const workspace = {
    isTrusted: true,
    onDidChangeConfiguration: configurationChanged.event,
    getConfiguration: (section: string) => ({
        get: (key: string) => settings[`${section}.${key}`],
        inspect: () => undefined,
        async update(key: string, value: unknown) {
            settings[`${section}.${key}`] = value;
            configurationChanged.fire({ affectsConfiguration: (name) => `${section}.${key}`.startsWith(name) });
        }
    })
};

export const languages: Record<string, unknown> = {};
