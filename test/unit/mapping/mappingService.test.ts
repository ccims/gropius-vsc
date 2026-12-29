import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { workspace } from "vscode";
import type * as vscode from "vscode";
import { MappingService } from "../../../src/extension/mapping/mappingService";
import { NotSignedInError } from "../../../src/extension/services";
import { Uri } from "../vscode";
import { answer, createServices } from "./server";
import { createFolder, openWorkspace } from "./workspace";

let folder: ReturnType<typeof createFolder>;
afterEach(() => {
    vi.useRealTimers();
    folder.remove();
});

const file = (name: string) => Uri.file(path.join(folder.root, name)) as unknown as vscode.Uri;

const FILES = {
    "b/.gropius.yaml":
        "mappings:\n  - path: /\n    component: payment\n  - path: old\n    project: office\n    component: payment\n",
    "b/old/x": "",
    "a/.gropius.yaml": "mappings:\n  - path: /web\n    componentVersion: shop-3\n",
    "a/web/x": ""
};

function open(files: Record<string, string>, ...folders: string[]) {
    folder = createFolder(files);
    return openWorkspace(...folders.map((name) => path.join(folder.root, name)));
}

describe("MappingService", () => {
    it("loads all folders with one request and finds the component of a file", async () => {
        const { problems, executeCommand } = open(FILES, "b", "a");
        const { services, query } = createServices();
        const mapping = new MappingService(services);
        await mapping.refresh();

        expect(query).toHaveBeenCalledTimes(1);
        expect(problems()).toEqual([]);
        expect(mapping.message).toBeUndefined();
        expect(executeCommand).toHaveBeenLastCalledWith("setContext", "gropius.mapped", true);
        expect(mapping.components.map((c) => [c.name, c.projectId, c.versions.map((v) => v.version)])).toEqual([
            ["Payment Service", undefined, ["1.10.0", "1.9.0"]],
            ["Payment Service", "office", ["1.9.0"]],
            ["Web Shop", undefined, ["3.2.0"]]
        ]);
        expect(mapping.forUri(file("b/src/x"))).toBe(mapping.components[0]);
        expect(mapping.forUri(file("b/old/x"))).toBe(mapping.components[1]);
        expect(mapping.forUri(file("a/x"))).toBeUndefined();
    });

    it("reads the files a workspace file refers to", async () => {
        const references = ["a", "b", "c"].map((name) => `  - configPath: ./${name}/.gropius.yaml\n`).join("");
        const { problems } = open({ ...FILES, ".gropius-workspace.yaml": `rootFolders:\n${references}` }, "");
        const mapping = new MappingService(createServices().services);
        await mapping.refresh();
        expect(mapping.components).toHaveLength(3);
        expect(problems()).toEqual([".gropius-workspace.yaml:4 The file does not exist."]);
    });

    it("reports what the server does not know, missing folders and duplicates", async () => {
        const { problems } = open(
            {
                ".gropius.yaml": `mappings:
  - path: gone
    component: shop
  - path: a
    component: unknown
  - path: b
    project: unknown
    component: shop
  - path: c
    project: office
    component: shop
  - path: d
    component: shop
  - path: /d/
    component: payment
`,
                "a/x": "",
                "b/x": "",
                "c/x": "",
                "d/.gropius.yaml": "mappings:\n  - path: /\n    component: payment\n"
            },
            "",
            "d"
        );
        const mapping = new MappingService(createServices().services);
        await mapping.refresh();
        expect(problems().sort()).toEqual([
            expect.stringMatching(/^.gropius.yaml:11 No version of Web Shop is part/),
            expect.stringMatching(/^.gropius.yaml:12 Ignored, the folder is already mapped in/),
            expect.stringMatching(/^.gropius.yaml:14 Ignored, the folder is already mapped in/),
            '.gropius.yaml:2 The folder "gone" does not exist.',
            expect.stringMatching(/^.gropius.yaml:5 There is no component with this id/),
            expect.stringMatching(/^.gropius.yaml:7 There is no project with this id/)
        ]);
        expect(mapping.message).toMatch("Problems");
        expect(mapping.forUri(file("d/x"))?.name).toBe("Payment Service");
    });

    it("is empty without a session and follows it", async () => {
        const { executeCommand } = open(FILES, "a");
        const { services, query, session, sessionChanged } = createServices();
        session.user = undefined;
        const mapping = new MappingService(services);
        await mapping.refresh();
        expect(query).not.toHaveBeenCalled();
        expect(mapping.components).toEqual([]);
        expect(executeCommand).toHaveBeenLastCalledWith("setContext", "gropius.mapped", false);

        session.user = { id: "u" };
        const changed = vi.fn();
        mapping.onDidChange(changed);
        sessionChanged.fire();
        await vi.waitFor(() => expect(changed).toHaveBeenCalledTimes(1));
        expect(mapping.components).toHaveLength(1);
    });

    it("keeps the components if the server cannot be reached", async () => {
        open(FILES, "a");
        let error: Error | undefined;
        const { services } = createServices((variables) => {
            if (error) throw error;
            return answer(variables);
        });
        const mapping = new MappingService(services);
        await mapping.refresh();
        error = new Error("offline");
        await mapping.refresh();
        expect(mapping.components).toHaveLength(1);
        expect(mapping.message).toBe("The components could not be loaded: offline");
        error = new NotSignedInError();
        await mapping.refresh();
        expect(mapping.components).toEqual([]);
    });

    it("does not keep the components of another account if the server cannot be reached", async () => {
        open(FILES, "a");
        let offline = false;
        const { services, session, sessionChanged } = createServices((variables) => {
            if (offline) throw new Error("offline");
            return answer(variables);
        });
        const mapping = new MappingService(services);
        await mapping.refresh();
        offline = true;
        session.url = "https://other.example";
        sessionChanged.fire();
        await vi.waitFor(() => expect(mapping.message).toMatch("offline"));
        expect(mapping.components).toEqual([]);
    });

    it("asks once for several changed issues, without reading the files again", async () => {
        open(FILES, "a");
        const { services, query, issueChanged } = createServices();
        const mapping = new MappingService(services);
        await mapping.refresh();
        const readFile = vi.spyOn(workspace.fs, "readFile");
        const loaded = vi.fn();
        mapping.onDidLoad(loaded);
        vi.useFakeTimers();
        issueChanged.fire({ issueId: "a" });
        issueChanged.fire({ issueId: "b" });
        issueChanged.fire({ issueId: "a", part: "comments" });
        await vi.advanceTimersByTimeAsync(1000);
        expect(query).toHaveBeenCalledTimes(2);
        expect(loaded).toHaveBeenCalledTimes(1);
        issueChanged.fire({ issueId: "a", part: "comments" });
        await vi.advanceTimersByTimeAsync(1000);
        expect(query).toHaveBeenCalledTimes(2);
        expect(readFile).not.toHaveBeenCalled();
        expect(mapping.components).toHaveLength(1);
    });

    it("only tells about changes, unless the user refreshes", async () => {
        open(FILES, "a");
        const mapping = new MappingService(createServices().services);
        const changed = vi.fn();
        mapping.onDidChange(changed);
        await Promise.all([mapping.refresh(), mapping.refresh()]);
        await mapping.refresh();
        expect(changed).toHaveBeenCalledTimes(1);
        await mapping.refreshAll();
        expect(changed).toHaveBeenCalledTimes(2);
    });
});
