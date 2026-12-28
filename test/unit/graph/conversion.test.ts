import { describe, expect, it } from "vitest";
import { aggregatedIssueRelations, toGraph, toGraphVersion } from "../../../src/extension/graph/conversion";
import { aggregatedIssue, componentVersion, interfaceDefinition, relation } from "./data";

const all = ({ count }: { count: number }) => count;

describe("toGraph", () => {
    it("contains components with their visible interfaces and the style of the templates", () => {
        const version = componentVersion("a", { interfaces: [interfaceDefinition("api"), interfaceDefinition(null)] });
        const [component] = toGraph([version], all, []).components;
        expect(component).toMatchObject({ id: "a", name: "Component of a", version: "1.0" });
        expect(component.style).toEqual({
            shape: "RECT",
            radius: undefined,
            fill: expect.objectContaining({ color: "#bbdefb" }),
            stroke: { color: undefined, dash: undefined }
        });
        expect(component.interfaces).toMatchObject([
            { id: "api", name: "API", version: "1", style: { shape: "CIRCLE" } }
        ]);
    });

    it("only contains relations between shown elements, those of interfaces included", () => {
        const { relations } = toGraph(
            [
                componentVersion("a", {
                    relations: [relation("1", "api"), relation("2", "other"), relation("3", null)]
                }),
                componentVersion("b", { interfaces: [interfaceDefinition("api", [], [relation("4", "a")])] })
            ],
            all,
            []
        );
        expect(relations.map(({ id, start, end }) => [id, start, end])).toEqual([
            ["1", "a", "api"],
            ["4", "api", "a"]
        ]);
        expect(relations[0].style).toEqual({ marker: "ARROW", stroke: { color: "#1565c0", dash: [6, 4] } });
    });

    it("sorts the issues by state and type and leaves out those without a count", () => {
        const type = (name: string) => ({ __typename: "IssueType" as const, name, iconPath: "" });
        const issues = [
            aggregatedIssue("closed", { isOpen: false }),
            aggregatedIssue("task", { type: type("Task") }),
            aggregatedIssue("bug", { count: 3 }),
            aggregatedIssue("empty", { count: 0 })
        ];
        const [component] = toGraph([componentVersion("a", { issues })], all, []).components;
        expect(component.issueTypes.map(({ id, count }) => [id, count])).toEqual([
            ["bug", 3],
            ["task", 1],
            ["closed", 1]
        ]);
    });
});

it("merges the issue relations of all types", () => {
    const versions = [
        componentVersion("a", { issues: [aggregatedIssue("x", {}, ["y", "y"])] }),
        componentVersion("b", { interfaces: [interfaceDefinition("api", [aggregatedIssue("y", {}, ["x"])])] })
    ];
    expect(aggregatedIssueRelations(versions)).toEqual([
        { start: "x", end: "y", count: 2 },
        { start: "y", end: "x", count: 1 }
    ]);
});

it("knows whether a version is mapped", () => {
    expect(toGraphVersion(componentVersion("a"), new Set(["a"])).mapped).toBe(true);
    expect(toGraphVersion(componentVersion("a"), new Set(["b"])).mapped).toBe(false);
});
