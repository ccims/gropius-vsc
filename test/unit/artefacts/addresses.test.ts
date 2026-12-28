import { describe, expect, it } from "vitest";
import { Uri } from "vscode";
import { parseArtefactUrl, resolveArtefact, toArtefactUrl } from "../../../src/extension/artefacts/addresses";

const id = "5b6dd485-afa6-43d7-841c-52b994197719";

function uri(path: string, scheme = "file", authority = ""): Uri {
    return Uri.file(path).with({ scheme, authority });
}

/** Without encoding */
function show({ scheme, authority, path }: Uri): string {
    return `${scheme}://${authority}${path}`;
}

function mapped(path: string, scheme?: string, authority?: string) {
    return { uri: uri(path, scheme, authority), componentId: id, projectId: "project" };
}

function candidates(url: string, components = [mapped("/work/shop")], trackableId = id): string[] | undefined {
    const address = parseArtefactUrl(url, trackableId, components);
    return address.kind === "file" ? address.candidates.map(show) : undefined;
}

describe("toArtefactUrl", () => {
    it("is relative to the folder of the component", () => {
        expect(toArtefactUrl(uri("/work/shop/src/main.ts"), mapped("/work/shop"))).toBe(
            `gropius-file://${id}/src/main.ts`
        );
        expect(toArtefactUrl(uri("/work/shop/a.ts"), mapped("/work/shop/"))).toBe(`gropius-file://${id}/a.ts`);
    });

    it("refuses files outside of the component", () => {
        expect(toArtefactUrl(uri("/work/shop2/a.ts"), mapped("/work/shop"))).toBeUndefined();
        expect(toArtefactUrl(uri("/work/shop/a.ts", "git"), mapped("/work/shop"))).toBeUndefined();
        expect(toArtefactUrl(uri("/work/shop/a.ts"), mapped("/work/shop", "file", "server"))).toBeUndefined();
    });

    it("accepts Windows drives in both cases", () => {
        expect(toArtefactUrl(uri("/c:/Work/shop/a.ts"), mapped("/C:/Work/shop"))).toBe(`gropius-file://${id}/a.ts`);
    });

    it("names the file if the component is a single file", () => {
        expect(toArtefactUrl(uri("/work/tool.sh"), mapped("/work/tool.sh"))).toBe(`gropius-file://${id}/tool.sh`);
    });
});

describe("parseArtefactUrl", () => {
    it.each(["src/main.ts", "mit Leerzeichen/Größe.ts", "a#b?c%20d&e+f.ts", "emoji 😀/[id].vue", "it's (1)!*~.ts"])(
        "finds %s again",
        (path) => {
            const url = toArtefactUrl(uri(`/work/shop/${path}`), mapped("/work/shop"))!;
            expect(url).toMatch(/^[!-~]+$/);
            expect(candidates(url, [mapped("/c:/other place")])).toEqual([`file:///c:/other place/${path}`]);
        }
    );

    it("keeps the scheme and host of the workspace", () => {
        const url = `gropius-file://${id}/src/a.ts`;
        expect(candidates(url, [mapped("/work", "vscode-vfs", "github")])).toEqual([
            "vscode-vfs://github/work/src/a.ts"
        ]);
    });

    it("finds the file in every folder of the component, whatever the artefact belongs to", () => {
        const other = { ...mapped("/other"), componentId: "other" };
        expect(
            candidates(`gropius-file://${id}/a.ts`, [mapped("/one"), other, mapped("/two")], "another project")
        ).toEqual(["file:///one/a.ts", "file:///two/a.ts"]);
    });

    it("finds a component that is a single file", () => {
        expect(candidates(`gropius-file://${id}/tool.sh`, [mapped("/work/tool.sh")])).toContain("file:///work/tool.sh");
    });

    it.each(["..%2F..%2Fetc/passwd", "a/..%5C..%5Csecret", "%2E%2E%2Fsecret", "a%00b", "%E0%A4%A", ""])(
        "does not leave the folder with %s",
        (path) => {
            expect(parseArtefactUrl(`gropius-file://${id}/${path}`, id, [mapped("/work/shop")]).kind).toBe("unknown");
        }
    );

    it("cannot leave the folder with plain dots", () => {
        for (const path of ["../../etc/passwd", "%2e%2e/%2e%2e/etc/passwd"]) {
            expect(candidates(`gropius-file://${id}/${path}`)).toEqual(["file:///work/shop/etc/passwd"]);
        }
    });

    it("tries the ends of old absolute paths, the longest first", () => {
        expect(candidates("file:///home/a/shop/src/x%20y.ts")).toEqual([
            "file:///home/a/shop/src/x y.ts",
            "file:///work/shop/home/a/shop/src/x y.ts",
            "file:///work/shop/a/shop/src/x y.ts",
            "file:///work/shop/shop/src/x y.ts",
            "file:///work/shop/src/x y.ts",
            "file:///work/shop/x y.ts"
        ]);
        expect(candidates("file:///c%3A/shop/a.ts")?.[0]).toBe("file:///c:/shop/a.ts");
    });

    it("only looks for old paths in components of the artefact", () => {
        expect(candidates("file:///a/b.ts", undefined, "project")).toHaveLength(3);
        expect(candidates("file:///a/b.ts", undefined, "other")).toEqual([]);
    });

    it("does not access other hosts", () => {
        expect(candidates("file://evil/share/a.ts")).toEqual([
            "file:///work/shop/share/a.ts",
            "file:///work/shop/a.ts"
        ]);
    });

    it("leaves addresses of the web to the browser", () => {
        const url = "https://git.example.org/shop/a.kt";
        expect(parseArtefactUrl(url, id, [])).toEqual({ kind: "web", url });
    });

    it.each(["javascript:alert(1)", "command:x", "nonsense", "ssh://host/a"])("does not know %s", (url) => {
        expect(parseArtefactUrl(url, id, []).kind).toBe("unknown");
    });
});

describe("resolveArtefact", () => {
    it("returns the first file that exists", async () => {
        const address = parseArtefactUrl("file:///home/a/shop/src/x.ts", id, [mapped("/work/shop")]);
        const existing = ["file:///work/shop/x.ts", "file:///work/shop/src/x.ts"];
        const file = await resolveArtefact(address, async (candidate) => existing.includes(show(candidate)));
        expect(file && show(file)).toBe("file:///work/shop/src/x.ts");
        expect(await resolveArtefact(address, async () => false)).toBeUndefined();
    });
});
