import { describe, expect, it } from "vitest";
import { parseConfig, parseWorkspaceConfig, pathSegments } from "../../../src/extension/mapping/config";

const problems = (text: string) =>
    parseConfig(text).problems.map(({ range, message }) => `${range.start.line + 1}: ${message}`);

describe("parseConfig", () => {
    it("reads all kinds of mappings", () => {
        const { entries, problems } = parseConfig(`mappings:
    - path: "/"
      componentVersion: "v" # comment
    - path: ./frontend
      project: p
      component: c
    - { path: 'backend\\src', component: c }
`);
        expect(problems).toEqual([]);
        expect(entries.map(({ segments, target }) => ({ segments, target }))).toEqual([
            { segments: [], target: { componentVersion: "v" } },
            { segments: ["frontend"], target: { component: "c", project: "p" } },
            { segments: ["backend", "src"], target: { component: "c" } }
        ]);
        expect(entries[1].ranges.id).toMatchObject({
            start: { line: 5, character: 17 },
            end: { line: 5, character: 18 }
        });
    });

    it.each(["", "# only a comment\n", "mappings:\n", "mappings: [] # nothing\n"])("accepts %j as empty", (text) => {
        expect(parseConfig(text)).toEqual({ entries: [], problems: [] });
    });

    it("reports the line of every problem", () => {
        expect(problems("folders: []")).toEqual(['1: The list "mappings" is missing.']);
        expect(problems("mappings: x")).toEqual(['1: "mappings" must be a list.']);
        expect(problems("mappings:\n  - path: a\n    component: [\n")[0]).toMatch(/^4: /);
        const text = `mappings:
  - text
  - component: c
  - path: a
  - path: ../a
    component: c
  - path: b
    componentVersion: v
    project: p
  - path: 
    component: { a: b }`;
        expect(problems(text).map((problem) => problem.slice(0, 30))).toEqual([
            '2: Every entry of "mappings" m',
            '3: "path" is missing: the fold',
            '4: "component" or "componentVe',
            "5: The folder must be inside t",
            '9: Ignored, because "component',
            '11: "component" must be a text',
            '10: "path" is missing: the fol'
        ]);
    });
});

it("parseWorkspaceConfig reads the paths of the files", () => {
    const { references, problems } = parseWorkspaceConfig(
        'version: "1.0"\nrootFolders:\n  - name: a\n    configPath: ".\\\\a\\\\.gropius.yaml"\n  - name: b\n'
    );
    expect(references.map(({ configPath }) => configPath)).toEqual(["./a/.gropius.yaml"]);
    expect(problems).toHaveLength(1);
});

it("pathSegments understands all spellings of a folder", () => {
    for (const path of ["/a/b", "a/b", "./a/b/", "a\\b"]) expect(pathSegments(path)).toEqual(["a", "b"]);
    for (const path of ["/", ".", "./"]) expect(pathSegments(path)).toEqual([]);
    expect(pathSegments("a/../../b")).toBeUndefined();
});
