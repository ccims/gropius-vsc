import { describe, expect, it } from "vitest";
import { isWithin, mostSpecific, pathWithin, uriKey } from "../../../src/extension/mapping/uris";
import * as vscode from "vscode";

const uri = (value: string) => vscode.Uri.parse(value);

describe("uris", () => {
    it("finds the deepest folder", () => {
        const folders = ["file:///w", "file:///w/front", "file:///w/front/lib"].map((value) => ({ uri: uri(value) }));
        const find = (value: string) => mostSpecific(folders, uri(value))?.uri.path;
        expect(find("file:///w/front/lib/a.ts")).toBe("/w/front/lib");
        expect(find("file:///w/front/a.ts")).toBe("/w/front");
        expect(find("file:///w/front")).toBe("/w/front");
        expect(find("file:///w/frontend/a.ts")).toBe("/w");
        expect(find("file:///other/a.ts")).toBeUndefined();
    });

    it("compares paths of Windows without case", () => {
        expect(isWithin(uri("file:///C:/Work/Shop/a.ts"), uri("file:///c%3A/work/shop"))).toBe(true);
        expect(isWithin(uri("file:///d:/work/shop/a.ts"), uri("file:///c:/work/shop"))).toBe(false);
        expect(isWithin(uri("file:///c:/a.ts"), uri("file:///c:/"))).toBe(true);
    });

    it("distinguishes remote workspaces", () => {
        const folder = uri("vscode-remote://ssh-remote+host/home/shop");
        expect(isWithin(uri("vscode-remote://ssh-remote+host/home/shop/a.ts"), folder)).toBe(true);
        expect(isWithin(uri("vscode-remote://ssh-remote+other/home/shop/a.ts"), folder)).toBe(false);
        expect(isWithin(uri("file:///home/shop/a.ts"), folder)).toBe(false);
        expect(isWithin(uri("vscode-remote://ssh-remote+host/home/Shop/a.ts"), folder)).toBe(false);
    });

    it("knows the path in a folder", () => {
        expect(pathWithin(uri("file:///w/a/b"), uri("file:///w"))).toBe("/a/b");
        expect(pathWithin(uri("file:///w/"), uri("file:///w"))).toBe("/");
        expect(pathWithin(uri("file:///a"), uri("file:///"))).toBe("/a");
        expect(uriKey(uri("file:///w/"))).toBe(uriKey(uri("file:///w")));
    });
});
