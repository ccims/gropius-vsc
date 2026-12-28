import { LayoutEngine } from "@gropius/graph-editor";
import type { Graph, GraphLayout } from "@gropius/graph-editor";
import type { GraphViewport } from "../../shared/graphApi";
import { affectedElements } from "./filter";

/** Space around the centres of the outermost elements */
const MARGIN = 150;
const ZOOM_LIMITS = { min: 0.05, max: 4 };

interface Size {
    width: number;
    height: number;
}

export async function arrange(graph: Graph): Promise<GraphLayout> {
    if (graph.components.length === 0) {
        return {};
    }
    const positions = await new LayoutEngine(graph).layout();
    return Object.fromEntries([...positions].map(([id, pos]) => [id, { pos }]));
}

/** Whether every element already has a position */
export function isArranged(graph: Graph, layout: GraphLayout): boolean {
    return affectedElements(graph).every(({ id }) => id in layout);
}

/** The viewport that shows the whole graph, without enlarging it */
export function fitViewport(graph: Graph, layout: GraphLayout, canvas: Size): GraphViewport {
    const points = graph.components.flatMap((component) => {
        const center = positionOf(component.id, layout);
        // positions of interfaces are relative to their component
        const interfaces = component.interfaces.map(({ id }) => positionOf(id, layout));
        return [center, ...interfaces.map(({ x, y }) => ({ x: center.x + x, y: center.y + y }))];
    });
    const [left, right] = range(points.map(({ x }) => x));
    const [top, bottom] = range(points.map(({ y }) => y));
    const zoom = limitZoom(Math.min(canvas.width / (right - left), canvas.height / (bottom - top), 1));
    return {
        zoom,
        scroll: {
            x: (left + right) / 2 - canvas.width / zoom / 2,
            y: (top + bottom) / 2 - canvas.height / zoom / 2
        }
    };
}

/** Keeps the centre of the canvas where it is */
export function zoomViewport({ scroll, zoom }: GraphViewport, canvas: Size, factor: number): GraphViewport {
    const newZoom = limitZoom(zoom * factor);
    const offset = (1 / zoom - 1 / newZoom) / 2;
    return { zoom: newZoom, scroll: { x: scroll.x + canvas.width * offset, y: scroll.y + canvas.height * offset } };
}

function positionOf(id: string, layout: GraphLayout): { x: number; y: number } {
    const element = layout[id];
    return element !== undefined && "pos" in element ? element.pos : { x: 0, y: 0 };
}

function range(values: number[]): [number, number] {
    return values.length === 0 ? [-MARGIN, MARGIN] : [Math.min(...values) - MARGIN, Math.max(...values) + MARGIN];
}

function limitZoom(zoom: number): number {
    return Math.min(Math.max(zoom, ZOOM_LIMITS.min), ZOOM_LIMITS.max);
}
