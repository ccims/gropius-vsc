import * as vscode from "vscode";
import type { IssueScope } from "../services";
import type { MappingService } from "./mappingService";
import type { LoadedComponent, LoadedVersion } from "./resolve";
import { pathWithin, uriKey } from "./uris";

class FolderNode {
    readonly parent = undefined;
    readonly children: ComponentNode[];

    constructor(
        readonly folder: vscode.WorkspaceFolder,
        components: LoadedComponent[]
    ) {
        this.children = components.map((component) => new ComponentNode(component, undefined, this));
    }
}

/** A component or one of its versions. The commands of the menu get it as argument. */
export class ComponentNode {
    readonly scope: IssueScope;
    readonly children: ComponentNode[];

    constructor(
        readonly component: LoadedComponent,
        /** Only set for the versions below a component */
        readonly version: LoadedVersion | undefined,
        readonly parent: ComponentNode | FolderNode | undefined
    ) {
        const selected = version ?? component.mappedVersion;
        this.scope = {
            componentId: component.componentId,
            componentName: component.name,
            ...(selected && { version: { id: selected.id, version: selected.version } })
        };
        const hasChildren = !version && component.versions.length > 1;
        this.children = hasChildren ? component.versions.map((v) => new ComponentNode(component, v, this)) : [];
    }
}

type TreeNode = FolderNode | ComponentNode;

function folderItem({ folder }: FolderNode): vscode.TreeItem {
    const item = new vscode.TreeItem(folder.name, vscode.TreeItemCollapsibleState.Expanded);
    item.id = uriKey(folder.uri);
    item.iconPath = vscode.ThemeIcon.Folder;
    item.contextValue = "folder";
    return item;
}

function componentItem({ component, version, scope, children }: ComponentNode): vscode.TreeItem {
    const { Collapsed, None } = vscode.TreeItemCollapsibleState;
    const item = new vscode.TreeItem(version?.version ?? component.name, children.length ? Collapsed : None);
    item.id = [uriKey(component.uri), component.componentId, version?.id].join("|");
    item.contextValue = version ? "version" : "component";
    item.iconPath = new vscode.ThemeIcon(version ? "tag" : "package");

    const onlyVersion = !version && component.versions.length === 1 ? component.versions[0].version : undefined;
    const openIssues = (version ?? component.mappedVersion ?? component).openIssues;
    item.description = [onlyVersion, openIssues && `${openIssues} open`].filter(Boolean).join(" · ");
    item.tooltip = version ? `${component.name} ${version.version}` : componentTooltip(component);
    item.command = { command: "gropius.showIssues", title: "Show Issues", arguments: [scope] };
    return item;
}

function componentTooltip({ name, description, projectName, uri, workspaceFolder }: LoadedComponent): string {
    const path = workspaceFolder ? workspaceFolder.name + pathWithin(uri, workspaceFolder.uri) : uri.path;
    return [name, description, projectName && `Project: ${projectName}`, `Folder: ${path.replace(/\/$/, "")}`]
        .filter(Boolean)
        .join("\n");
}

class ComponentTree implements vscode.TreeDataProvider<TreeNode> {
    private readonly changed = new vscode.EventEmitter<void>();
    readonly onDidChangeTreeData = this.changed.event;
    private roots: TreeNode[] = [];

    update(components: readonly LoadedComponent[]): void {
        const folders = vscode.workspace.workspaceFolders ?? [];
        if (folders.length > 1) {
            const inFolder = (folder: vscode.WorkspaceFolder | undefined) =>
                components.filter(({ workspaceFolder }) => workspaceFolder?.index === folder?.index);
            this.roots = [
                ...folders.map((folder) => new FolderNode(folder, inFolder(folder))).filter((n) => n.children.length),
                ...inFolder(undefined).map((component) => new ComponentNode(component, undefined, undefined))
            ];
        } else {
            this.roots = components.map((component) => new ComponentNode(component, undefined, undefined));
        }
        this.changed.fire();
    }

    getTreeItem(node: TreeNode): vscode.TreeItem {
        return node instanceof FolderNode ? folderItem(node) : componentItem(node);
    }

    getChildren(node?: TreeNode): TreeNode[] {
        return node ? node.children : this.roots;
    }

    getParent(node: TreeNode): TreeNode | undefined {
        return node.parent;
    }

    find(component: LoadedComponent): ComponentNode | undefined {
        return this.roots
            .flatMap((root) => (root instanceof FolderNode ? root.children : root))
            .find((node) => node.component === component);
    }

    dispose(): void {
        this.changed.dispose();
    }
}

/** Shows the components in the view, and selects the one the active editor belongs to */
export function registerComponentTree(mapping: MappingService): vscode.Disposable {
    const tree = new ComponentTree();
    const view = vscode.window.createTreeView("gropius.components", { treeDataProvider: tree });

    const selectActive = async () => {
        const active = vscode.window.activeTextEditor?.document.uri;
        const component = active && mapping.forUri(active);
        const node = component && tree.find(component);
        // does not open the view, and keeps a selected version of the component
        if (!node || !view.visible || view.selection.some((n) => n === node || n.parent === node)) return;
        await view.reveal(node, { select: true, focus: false });
    };
    const update = () => {
        tree.update(mapping.components);
        view.message = mapping.message;
        // a selection of the user stays when the components are loaded again
        if (!view.selection.length) void selectActive();
    };
    return vscode.Disposable.from(
        tree,
        view,
        mapping.onDidLoad(update),
        vscode.window.onDidChangeActiveTextEditor(selectActive),
        view.onDidChangeVisibility(selectActive)
    );
}
