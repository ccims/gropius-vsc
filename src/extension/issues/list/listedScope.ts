import * as vscode from "vscode";
import type { ComponentOption } from "../../../shared/issueListApi";
import type { IssueScope, MappedComponent, Services } from "../../services";

/** The components of the workspace; one can be mapped to several folders */
export function mappedComponents(components: readonly MappedComponent[]): ComponentOption[] {
    const names = new Map(components.map(({ componentId, name }) => [componentId, name]));
    return Array.from(names, ([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
}

/** What the list shows: what the user selected, before that the component of the file in the editor */
export class ListedScope implements vscode.Disposable {
    private readonly emitter = new vscode.EventEmitter<void>();
    private readonly subscriptions: vscode.Disposable[];
    private ofEditor: IssueScope | undefined;
    readonly onDidChange = this.emitter.event;

    constructor(private readonly services: Pick<Services, "issues" | "mapping">) {
        const { issues, mapping } = services;
        this.ofEditor = this.findOfEditor();
        this.subscriptions = [
            this.emitter,
            issues.onDidChangeScope(() => this.emitter.fire()),
            mapping.onDidChange(() => {
                const isMapped = mapping.components.some(
                    ({ componentId }) => componentId === this.ofEditor?.componentId
                );
                this.follow(this.findOfEditor() ?? (isMapped ? this.ofEditor : undefined));
            }),
            // a file without a component does not change anything
            vscode.window.onDidChangeActiveTextEditor(() => this.follow(this.findOfEditor() ?? this.ofEditor))
        ];
    }

    get current(): IssueScope | undefined {
        return this.services.issues.scope ?? this.ofEditor;
    }

    dispose(): void {
        vscode.Disposable.from(...this.subscriptions).dispose();
    }

    private follow(scope: IssueScope | undefined): void {
        const changed = scope?.componentId !== this.ofEditor?.componentId;
        this.ofEditor = scope;
        if (changed && !this.services.issues.scope) {
            this.emitter.fire();
        }
    }

    private findOfEditor(): IssueScope | undefined {
        const { mapping } = this.services;
        const uri = vscode.window.activeTextEditor?.document.uri;
        const component = uri && mapping.forUri(uri);
        if (component) {
            return { componentId: component.componentId, componentName: component.name };
        }
        const components = mappedComponents(mapping.components);
        return components.length === 1
            ? { componentId: components[0].id, componentName: components[0].name }
            : undefined;
    }
}
