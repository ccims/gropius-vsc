import { expect, it } from "vitest";
import { searchQuery } from "../../../src/extension/mapping/searchQuery";
import { targetItems } from "../../../src/extension/mapping/targetPick";

const version = (id: string, name: string, ...projects: string[]) => ({
    __typename: "ComponentVersion" as const,
    id,
    version: name,
    tags: [],
    includingProjects: {
        __typename: "ProjectConnection" as const,
        nodes: projects.map((project) => ({ __typename: "Project" as const, id: project, name: `Project ${project}` }))
    }
});

it("offers all versions, one version and the projects", () => {
    const items = targetItems("c", [version("1", "1.9.0", "x"), version("2", "1.10.0", "y", "x")]);
    expect(items.filter(({ target }) => target).map(({ label, target }) => [label, target])).toEqual([
        ["All versions", { component: "c" }],
        ["1.10.0", { componentVersion: "2" }],
        ["1.9.0", { componentVersion: "1" }],
        ["Project x", { component: "c", project: "x" }],
        ["Project y", { component: "c", project: "y" }]
    ]);
    expect(items.find(({ label }) => label === "Project x")?.description).toBe("1.10.0, 1.9.0");
});

it("searchQuery finds the beginnings of all words and escapes the query language", () => {
    expect(searchQuery("Web-Shop AND (x")).toBe("web* AND shop* AND and* AND x*");
    expect(searchQuery(' "*: ')).toBeUndefined();
});
