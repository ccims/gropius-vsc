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
        const { protocol, host, pathname } = new URL(value);
        return new Uri(protocol.slice(0, -1), host, decodeURIComponent(pathname));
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
        readonly path: string
    ) {}
    get fsPath(): string {
        return this.path;
    }
    toString(): string {
        return `${this.scheme}://${this.authority}${encodeURI(this.path)}`;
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

// The tests put what they need into these
export const workspace: Record<string, unknown> = {};
export const window: Record<string, unknown> = {};
export const commands: Record<string, unknown> = {};
export const languages: Record<string, unknown> = {};
export const env: Record<string, unknown> = {};
