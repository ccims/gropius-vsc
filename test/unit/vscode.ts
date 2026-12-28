/** The part of the module `vscode` the unit tests need; it only exists inside of VS Code. Tests replace functions with `vi.spyOn`. */

type Listener<T> = (event: T) => unknown;

export class EventEmitter<T> {
    private readonly listeners = new Set<Listener<T>>();
    readonly event = (listener: Listener<T>) => {
        this.listeners.add(listener);
        return { dispose: () => this.listeners.delete(listener) };
    };
    fire(event: T): void {
        [...this.listeners].forEach((listener) => listener(event));
    }
    dispose(): void {
        this.listeners.clear();
    }
}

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

export const Uri = {
    parse: (text: string) => ({ toString: () => text }),
    file: (path: string) => ({ scheme: "file", fsPath: path, path, toString: () => `file://${path}` })
};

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
        return { dispose: () => registeredCommands.delete(name) };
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
    showErrorMessage: async (..._args: unknown[]): Promise<string | undefined> => undefined
};

export const env = {
    remoteName: undefined as string | undefined,
    uiKind: UIKind.Desktop,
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
