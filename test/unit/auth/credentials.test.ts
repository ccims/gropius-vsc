import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { expect, it } from "vitest";
import manifest from "../../../package.json";

const source = path.join(import.meta.dirname, "..", "..", "..", "src");
const files = readdirSync(source, { recursive: true, encoding: "utf8" })
    .filter((file) => /\.(ts|vue)$/.test(file) && !file.startsWith("gql"))
    .map((file) => ({ file, text: readFileSync(path.join(source, file), "utf8") }));

it("has no input for credentials, which are only entered on the pages of the Gropius server", () => {
    const forbidden = /type=["']password["']|password:\s*true|personal.?access.?token/i;
    expect(files.filter(({ text }) => forbidden.test(text)).map(({ file }) => file)).toEqual([]);
});

it("does not embed web pages", () => {
    const forbidden = /<iframe|<webview|createElement\(["']iframe|simpleBrowser|frame-src|child-src/i;
    expect(files.filter(({ text }) => forbidden.test(text)).map(({ file }) => file)).toEqual([]);
});

it("does not let a workspace choose the server", () => {
    expect(manifest.contributes.configuration.properties["gropius.url"].scope).toBe("machine");
});
