import "reflect-metadata";
import { GraphModelSource, createContainer } from "@gropius/graph-editor";
import type { Graph, GraphLayout } from "@gropius/graph-editor";
import { TYPES, mergeStyle, setAttr, setClass, svg } from "sprotty";
import type { ActionHandlerRegistry, IActionDispatcher, IVNodePostprocessor } from "sprotty";
import { SetViewportAction } from "sprotty-protocol";
import type { Action, SModelRoot } from "sprotty-protocol";
import type { GraphViewport } from "../../shared/graphApi";
import type { GraphElement } from "./elements";

export interface GraphEditorOptions {
    /** Undefined for the parts of the graph that cannot be clicked */
    describe(id: string): GraphElement | undefined;
    onLayout(layout: GraphLayout): void;
    onViewport(): void;
}

export interface GraphEditor {
    show(graph: Graph, layout: GraphLayout): Promise<void>;
    getViewport(): Promise<GraphViewport>;
    setViewport(viewport: GraphViewport, animate: boolean): Promise<void>;
}

/** Marks the elements that can be clicked, contains their id */
export const ELEMENT_ATTRIBUTE = "data-element";

/** The graph can be looked at and arranged, but not be changed */
class ReadonlyModelSource extends GraphModelSource {
    options!: GraphEditorOptions;
    updated: Promise<void> = Promise.resolve();

    override initialize(registry: ActionHandlerRegistry): void {
        super.initialize(registry);
        registry.register(SetViewportAction.KIND, this);
    }

    override handle(action: Action): void {
        if (action.kind === SetViewportAction.KIND) {
            this.options.onViewport();
        } else {
            super.handle(action);
        }
    }

    override updateModel(root?: SModelRoot): Promise<void> {
        this.updated = super.updateModel(root);
        return this.updated;
    }

    protected override layoutUpdated(_update: GraphLayout, layout: GraphLayout): void {
        this.options.onLayout(layout);
    }

    protected override handleSelectionChanged(): void {}
    protected override handleCreateRelation(): void {}
    protected override navigateToElement(): void {}
}

/** @param containerId id of an element that exists already */
export function createGraphEditor(containerId: string, options: GraphEditorOptions): GraphEditor {
    const container = createContainer(containerId);
    container.bind(ReadonlyModelSource).toSelf().inSingletonScope();
    container.bind(TYPES.ModelSource).toService(ReadonlyModelSource);
    container.bind(TYPES.IVNodePostprocessor).toConstantValue(elementMarker(options));
    const source = container.get(ReadonlyModelSource);
    source.options = options;
    const dispatcher = container.get<IActionDispatcher>(TYPES.IActionDispatcher);
    return {
        async show(graph, layout) {
            source.updateGraph({ graph, layout, fitToBounds: false });
            await source.updated;
        },
        async getViewport() {
            const { scroll, zoom } = await source.getViewport();
            return { scroll, zoom };
        },
        setViewport: (viewport, animate) => dispatcher.dispatch(SetViewportAction.create("root", viewport, { animate }))
    };
}

/** Makes the elements that can be clicked accessible with the keyboard and gives them a tooltip */
function elementMarker({ describe }: GraphEditorOptions): IVNodePostprocessor {
    return {
        decorate(vnode, { id }) {
            const element = describe(id);
            if (element !== undefined) {
                setAttr(vnode, ELEMENT_ATTRIBUTE, id);
                setAttr(vnode, "tabindex", 0);
                setAttr(vnode, "role", "button");
                setAttr(vnode, "aria-label", element.label);
                setClass(vnode, "mapped", element.version?.mapped ?? false);
                if (element.textColor !== undefined) {
                    mergeStyle(vnode, { "--label-color": element.textColor });
                }
                vnode.children?.unshift(svg("title", null, element.label));
            }
            return vnode;
        },
        postUpdate() {}
    };
}
