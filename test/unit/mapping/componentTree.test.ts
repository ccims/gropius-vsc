import path from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type * as vscode from "vscode";
import type { ComponentNode } from "../../../src/extension/mapping/componentTree";
import { registerComponentTree } from "../../../src/extension/mapping/componentTree";
import { componentUrl } from "../../../src/extension/mapping/mapping";
import { MappingService } from "../../../src/extension/mapping/mappingService";
import * as stub from "../vscode";
import { createServices } from "./server";
import { createFolder, openWorkspace } from "./workspace";

let folder: ReturnType<typeof createFolder>;
let tree: vscode.TreeDataProvider<ComponentNode>;
const view = { visible: true, selection: [] as ComponentNode[], reveal: vi.fn(), message: undefined, dispose: vi.fn() };
const visibilityChanged = new stub.EventEmitter<void>();
const editorChanged = new stub.EventEmitter<void>();

beforeEach(() => {
    folder = createFolder({
        "a/.gropius.yaml": "mappings:\n  - path: /\n    component: payment\n",
        "b/.gropius.yaml": "mappings:\n  - path: /\n    componentVersion: shop-3\n"
    });
    Object.assign(stub.window, {
        activeTextEditor: undefined,
        onDidChangeActiveTextEditor: editorChanged.event,
        createTreeView: (_id: string, options: { treeDataProvider: typeof tree }) => {
            tree = options.treeDataProvider;
            return { ...view, onDidChangeVisibility: visibilityChanged.event };
        }
    });
});
afterEach(() => folder.remove());

async function show(...folders: string[]) {
    openWorkspace(...folders.map((name) => path.join(folder.root, name)));
    const mapping = new MappingService(createServices().services);
    registerComponentTree(mapping);
    await mapping.refresh();
    return (await tree.getChildren()) as ComponentNode[];
}

const text = async (node: ComponentNode) => {
    const { label, description, contextValue } = await tree.getTreeItem(node);
    return [label, description, contextValue];
};

it("shows the versions below a component", async () => {
    const [payment] = await show("a");
    expect(await text(payment)).toEqual(["Payment Service", "2 open", "component"]);
    expect(payment.scope).toEqual({ componentId: "payment", componentName: "Payment Service" });
    expect(await Promise.all(payment.children.map(text))).toEqual([
        ["1.10.0", "2 open", "version"],
        ["1.9.0", "1 open", "version"]
    ]);
    expect(payment.children[0].scope.version).toEqual({ id: "payment-10", version: "1.10.0" });
    const { command } = await tree.getTreeItem(payment.children[0]);
    expect(command).toMatchObject({ command: "gropius.showIssues", arguments: [payment.children[0].scope] });
});

it("shows a single version next to the name", async () => {
    const [shop] = await show("b");
    expect(await text(shop)).toEqual(["Web Shop", "3.2.0 · 5 open", "component"]);
    expect(shop.children).toEqual([]);
    expect(shop.scope.version).toEqual({ id: "shop-3", version: "3.2.0" });
    expect(componentUrl({ url: "https://g" }, shop)).toBe("https://g/components/shop/versions/shop-3");
});

it("groups by workspace folder", async () => {
    const folders = await show("b", "a");
    expect(await Promise.all(folders.map(text))).toEqual([
        ["b", undefined, "folder"],
        ["a", undefined, "folder"]
    ]);
    expect(folders[0].children[0].component.name).toBe("Web Shop");
});

it("selects the component of the active editor", async () => {
    const [, second] = await show("a", "b");
    Object.assign(stub.window, {
        activeTextEditor: { document: { uri: stub.Uri.file(path.join(folder.root, "b/src/x")) } }
    });
    editorChanged.fire();
    expect(view.reveal).toHaveBeenLastCalledWith(second.children[0], { select: true, focus: false });
});
