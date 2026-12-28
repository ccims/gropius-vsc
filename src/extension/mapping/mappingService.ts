import * as vscode from "vscode";
import { NotSignedInError } from "../services";
import type { ComponentMapping, Services } from "../services";
import { readConfigs } from "./configFiles";
import type { Configs, FileProblem } from "./configFiles";
import { ConfigWatcher } from "./configWatcher";
import { resolveEntries } from "./resolve";
import type { LoadedComponent } from "./resolve";
import { mostSpecific } from "./uris";

interface State {
    configs: Configs;
    components: LoadedComponent[];
    problems: FileProblem[];
    error?: string;
}

/** Keeps the mapped components up to date with the files, the workspace and the session */
export class MappingService implements ComponentMapping, vscode.Disposable {
    private state: State = {
        configs: { entries: [], problems: [], files: [], folderFiles: [] },
        components: [],
        problems: []
    };
    private readonly changed = new vscode.EventEmitter<void>();
    /** Other components, or other versions of them */
    readonly onDidChange = this.changed.event;
    private readonly loaded = new vscode.EventEmitter<void>();
    /** Also fired if only the numbers of issues are new */
    readonly onDidLoad = this.loaded.event;

    private readonly diagnostics = vscode.languages.createDiagnosticCollection("gropius");
    private readonly watcher = new ConfigWatcher(() => void this.refresh());
    private readonly subscriptions: vscode.Disposable[];
    private running: Promise<void> | undefined;
    private outdated = false;

    constructor(private readonly services: Pick<Services, "log" | "session" | "api">) {
        this.subscriptions = [
            this.changed,
            this.loaded,
            this.diagnostics,
            this.watcher,
            services.session.onDidChange(() => void this.refresh()),
            vscode.workspace.onDidChangeWorkspaceFolders(() => void this.refresh())
        ];
    }

    get components(): readonly LoadedComponent[] {
        return this.state.components;
    }

    get configs(): Configs {
        return this.state.configs;
    }

    /** What the user has to know about the last loading */
    get message(): string | undefined {
        if (!this.services.session.user) return undefined;
        if (this.state.error) return `The components could not be loaded: ${this.state.error}`;
        const invalid = this.state.problems.some(
            ({ diagnostic }) => diagnostic.severity === vscode.DiagnosticSeverity.Error
        );
        return invalid ? "Some mappings are not valid, see the Problems view." : undefined;
    }

    forUri(uri: vscode.Uri): LoadedComponent | undefined {
        return mostSpecific(this.state.components, uri);
    }

    /** Several calls at the same time share the requests, but every caller gets a state that is not older than its call */
    refresh(): Promise<void> {
        this.outdated = true;
        this.running ??= this.load().finally(() => (this.running = undefined));
        return this.running;
    }

    /** The user asked for it: the others load again even if the components are the same */
    async refreshAll(): Promise<void> {
        let told = false;
        const subscription = this.onDidChange(() => (told = true));
        await this.refresh().finally(() => subscription.dispose());
        if (!told) this.changed.fire();
    }

    dispose(): void {
        vscode.Disposable.from(...this.subscriptions).dispose();
    }

    private async load(): Promise<void> {
        while (this.outdated) {
            this.outdated = false;
            const state = await this.read();
            if (!this.outdated) this.publish(state);
        }
    }

    private async read(): Promise<State> {
        const { session, api, log } = this.services;
        const configs = await readConfigs(vscode.workspace.workspaceFolders ?? []);
        const nothing: State = { configs, components: [], problems: configs.problems };
        if (!session.user) return nothing;
        // the view must not say that nothing is mapped while the components are loaded
        if (configs.entries.length) setMapped(true);
        try {
            const { components, problems } = await resolveEntries(api, configs.entries);
            return { configs, components, problems: [...configs.problems, ...problems] };
        } catch (error) {
            if (error instanceof NotSignedInError) return nothing;
            log.error("Loading the mapped components failed", error);
            const message = error instanceof Error ? error.message : String(error);
            return { ...nothing, components: this.state.components, error: message };
        }
    }

    private publish(state: State): void {
        const before = identity(this.state.components);
        this.state = state;
        this.watcher.watch(state.configs.files);
        this.showProblems(state.problems);
        setMapped(state.components.length > 0);
        this.loaded.fire();
        if (identity(state.components) !== before) this.changed.fire();
    }

    private showProblems(problems: FileProblem[]): void {
        this.diagnostics.clear();
        this.diagnostics.set(problems.map(({ file, diagnostic }) => [file, [diagnostic]]));
    }
}

function setMapped(mapped: boolean): void {
    void vscode.commands.executeCommand("setContext", "gropius.mapped", mapped);
}

/** Differs if something changed that the other parts of the extension can see */
function identity(components: readonly LoadedComponent[]): string {
    return JSON.stringify(
        components.map(({ uri, workspaceFolder, componentId, name, description, projectId, versions }) => [
            uri.toString(),
            workspaceFolder?.uri.toString(),
            componentId,
            name,
            description,
            projectId,
            versions.map(({ id, version }) => [id, version])
        ])
    );
}
