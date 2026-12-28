import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type * as vscode from "vscode";
import { mapFolder } from "../../../src/extension/mapping/mapFolder";
import { MappingService } from "../../../src/extension/mapping/mappingService";
import { pickTarget } from "../../../src/extension/mapping/targetPick";
import * as stub from "../vscode";
import { createServices } from "./server";
import { createFolder, openWorkspace } from "./workspace";

vi.mock("../../../src/extension/mapping/targetPick", () => ({ pickTarget: vi.fn() }));

const CONFIG = 'mappings:\n    - path: "./web" # the shop\n      component: shop\n';
let folder: ReturnType<typeof createFolder>;
let mapping: MappingService;
const { services, api } = createServices();

const uri = (name: string) => stub.Uri.file(path.join(folder.root, name)) as unknown as vscode.Uri;
const content = (name: string) => readFileSync(path.join(folder.root, name), "utf8");

beforeEach(async () => {
    folder = createFolder({ "a/.gropius.yaml": CONFIG, "a/web/x": "", "a/lib/x": "", "a/nested/x": "", "b/src/x": "" });
    openWorkspace(...["a", "a/nested", "b"].map((name) => path.join(folder.root, name)));
    mapping = new MappingService(services);
    await mapping.refresh();
    vi.mocked(pickTarget).mockResolvedValue({ target: { component: "payment" }, componentName: "Payment Service" });
});
afterEach(() => folder.remove());

it("changes the entry of a folder", async () => {
    await mapFolder(mapping, api, uri("a/web"));
    expect(pickTarget).toHaveBeenLastCalledWith(api, "a/web", "Web Shop");
    expect(content("a/.gropius.yaml")).toBe(CONFIG.replace("component: shop", "component: payment # Payment Service"));
    expect(mapping.forUri(uri("a/web/x"))?.name).toBe("Payment Service");
});

it("adds to the file of the workspace folder or creates it", async () => {
    await mapFolder(mapping, api, uri("a/lib"));
    expect(content("a/.gropius.yaml")).toBe(`${CONFIG}    - path: /lib\n      component: payment # Payment Service\n`);
    await mapFolder(mapping, api, uri("b/src"));
    expect(content("b/.gropius.yaml")).toBe("mappings:\n  - path: /src\n    component: payment # Payment Service\n");
    await mapFolder(mapping, api, uri("a/nested"));
    expect(content("a/nested/.gropius.yaml")).toMatch("path: /\n");
});

it("removes a mapping", async () => {
    vi.mocked(pickTarget).mockResolvedValue("remove");
    await mapFolder(mapping, api, uri("a/web"));
    expect(content("a/.gropius.yaml")).toBe("mappings: []\n");
    expect(mapping.components).toEqual([]);
});

it("writes nothing if it is cancelled, the folder is elsewhere or the file has unsaved changes", async () => {
    vi.mocked(pickTarget).mockResolvedValue(undefined);
    await mapFolder(mapping, api, uri("a/web"));
    await expect(mapFolder(mapping, api, uri("c"))).rejects.toThrow("Only folders of the workspace");
    Object.assign(stub.workspace, { textDocuments: [{ uri: uri("a/.gropius.yaml"), isDirty: true }] });
    await expect(mapFolder(mapping, api, uri("a/web"))).rejects.toThrow("a/.gropius.yaml has unsaved changes");
    expect(content("a/.gropius.yaml")).toBe(CONFIG);
});
