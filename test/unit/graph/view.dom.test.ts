// @vitest-environment jsdom
import type { Graph } from "@gropius/graph-editor";
import { describe, expect, it } from "vitest";
import { describeElements, readableOn } from "../../../src/webview/graph/elements";
import { defaultFilter, filterGraph, issueTypesOf } from "../../../src/webview/graph/filter";
import { arrange, fitViewport, isArranged, zoomViewport } from "../../../src/webview/graph/layout";

const style = { shape: "RECT" as const, fill: { color: "#eee" } };
const issueType = (id: string, name: string, isOpen: boolean) => ({ id, name, isOpen, iconPath: "", count: 2 });
const graph: Graph = {
    components: [
        {
            id: "a",
            name: "Shop",
            version: "1",
            style,
            contextMenu: null,
            issueTypes: [issueType("1", "Bug", true), issueType("2", "Bug", false)],
            interfaces: [
                { id: "api", name: "API", style, contextMenu: null, issueTypes: [issueType("3", "Task", true)] }
            ]
        },
        { id: "b", name: "Database", version: "2", style, contextMenu: null, issueTypes: [], interfaces: [] }
    ],
    relations: [{ id: "r", name: "calls", start: "b", end: "api", style: { marker: "ARROW" }, contextMenu: null }],
    issueRelations: [{ start: "1", end: "3", count: 1 }]
};
const canvas = { width: 1000, height: 500 };

const shownIssues = ({ components }: Graph) =>
    components
        .flatMap((component) => [component, ...component.interfaces])
        .flatMap((e) => e.issueTypes.map((i) => i.id));

describe("filter", () => {
    it("hides closed issues only in the graph of the workspace", () => {
        expect(shownIssues(filterGraph(graph, defaultFilter("workspace")))).toEqual(["1", "3"]);
        expect(shownIssues(filterGraph(graph, defaultFilter("id of an issue")))).toEqual(["1", "2", "3"]);
    });

    it("hides types and relations", () => {
        const filtered = filterGraph(graph, { open: true, closed: true, relations: false, hiddenTypes: ["Bug"] });
        expect(shownIssues(filtered)).toEqual(["3"]);
        expect(filtered.issueRelations).toEqual([]);
        expect(issueTypesOf(graph).map(({ name }) => name)).toEqual(["Bug", "Task"]);
    });
});

describe("layout", () => {
    it("arranges components and interfaces", async () => {
        const layout = await arrange(graph);
        expect(isArranged(graph, layout)).toBe(true);
        expect(isArranged(graph, { a: layout.a })).toBe(false);
        expect(await arrange({ components: [], relations: [], issueRelations: [] })).toEqual({});
    });

    it("fits the graph into the canvas, but does not enlarge it", () => {
        const layout = { a: { pos: { x: 0, y: 0 } }, api: { pos: { x: 0, y: 200 } }, b: { pos: { x: 1700, y: 0 } } };
        const { zoom, scroll } = fitViewport(graph, layout, canvas);
        expect(zoom).toBe(0.5);
        // the centre of the graph is the centre of the canvas
        expect(scroll).toEqual({ x: 850 - 1000, y: 100 - 500 });
        expect(fitViewport(graph, {}, canvas).zoom).toBe(1);
    });

    it("keeps the centre while zooming and has limits", () => {
        expect(zoomViewport({ zoom: 1, scroll: { x: 0, y: 0 } }, canvas, 2)).toEqual({
            zoom: 2,
            scroll: { x: 250, y: 125 }
        });
        expect(zoomViewport({ zoom: 4, scroll: { x: 7, y: 8 } }, canvas, 2)).toEqual({
            zoom: 4,
            scroll: { x: 7, y: 8 }
        });
    });
});

describe("elements", () => {
    it("describes versions and issues, but not interfaces", () => {
        const version = { id: "a", version: "1", componentId: "shop", componentName: "Shop", mapped: true };
        const elements = describeElements({ graph, versions: [version] });
        expect(elements.get("a")).toEqual({
            label: "Shop 1, mapped in this workspace",
            version,
            textColor: "#000000"
        });
        expect(elements.get("3")).toEqual({ label: "API: 2 × Task, open" });
        expect(elements.has("api")).toBe(false);
    });

    it("finds a readable colour", () => {
        expect(readableOn("#1a2b3c")).toBe("#ffffff");
        expect(readableOn("#FFE0B2")).toBe("#000000");
        expect(readableOn("transparent")).toBeUndefined();
        expect(readableOn(undefined)).toBeUndefined();
    });
});
