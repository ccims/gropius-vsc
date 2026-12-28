import { expect, it } from "vitest";
import { editConfig } from "../../../src/extension/mapping/configEdit";
import type { MappingEdit } from "../../../src/extension/mapping/configEdit";

const map = (
    path: string,
    target: NonNullable<MappingEdit["mapping"]>["target"],
    targetName?: string
): MappingEdit => ({
    isFolder: (segments) => `/${segments.join("/")}` === path,
    mapping: { path, target, componentName: "Web Shop", targetName }
});
const remove = (path: string): MappingEdit => ({ ...map(path, { component: "" }), mapping: undefined });

const FILE = `# Our components
mappings:
    # the old one
    - path: "./v1" # do not move
      componentVersion: "a" # Web Shop 1
    - path: "/v2"
      project: "p" # Online Shop
      component: "b" # Web Shop
`;

it("creates a file", () => {
    expect(editConfig("", map("/", { component: "c" }))).toBe("mappings:\n  - path: /\n    component: c # Web Shop\n");
});

it("replaces the entry of the same folder and keeps comments, order and indentation", () => {
    expect(editConfig(FILE, map("/v1", { component: "c", project: "p" }, "Online\nShop"))).toBe(
        FILE.replace(
            `      componentVersion: "a" # Web Shop 1\n`,
            "      project: p # Online Shop\n      component: c # Web Shop\n"
        )
    );
});

it("adds an entry", () => {
    const added = "    - path: /v3\n      componentVersion: v # Web Shop 3.0\n";
    expect(editConfig(FILE, map("/v3", { componentVersion: "v" }, "3.0"))).toBe(FILE + added);
    expect(editConfig("mappings: []\n", map("/", { component: "c" }))).toBe(
        "mappings:\n  - path: /\n    component: c # Web Shop\n"
    );
    expect(editConfig("mappings:\n- path: a\n  component: b\n", map("/v", { component: "c" }))).toBe(
        "mappings:\n- path: a\n  component: b\n- path: /v\n  component: c # Web Shop\n"
    );
});

it("removes an entry", () => {
    expect(editConfig(FILE, remove("/v2"))).toBe(FILE.slice(0, FILE.indexOf('    - path: "/v2"')));
    expect(editConfig("mappings:\n  - path: /\n    component: c\n", remove("/"))).toBe("mappings: []\n");
});

it("keeps the line ends of Windows", () => {
    const text = FILE.replaceAll("\n", "\r\n");
    expect(editConfig(text, remove("/v3"))).toBe(text);
});

it("does not touch an invalid file", () => {
    expect(() => editConfig("mappings: [", map("/", { component: "c" }))).toThrow();
    expect(() => editConfig("mappings: text", map("/", { component: "c" }))).toThrow('"mappings" must be a list.');
});
