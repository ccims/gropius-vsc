<template>
    <main class="graph" :aria-busy="running">
        <div
            ref="canvas"
            class="canvas"
            :class="{ empty: isEmpty }"
            @pointerdown="pressedAt = { x: $event.clientX, y: $event.clientY }"
            @click="onClick"
            @keydown="onKeydown"
            @focusin="onFocus"
        >
            <!-- replaced by the editor -->
            <div :id="CONTAINER_ID"></div>
        </div>
        <p v-if="view === undefined && running" class="message muted">Loading…</p>
        <p v-else-if="view !== undefined && isEmpty" class="message muted">{{ view.emptyMessage }}</p>
        <div class="overlay">
            <GraphToolbar
                v-if="view !== undefined && !isEmpty"
                v-model:filter="filter"
                :types="types"
                :loading="running"
                @zoom="zoom"
                @fit="fit(true)"
                @reload="reload(true)"
            />
            <ErrorMessage :message="error">
                <button type="button" class="secondary" @click="reload(false)">Try Again</button>
            </ErrorMessage>
            <ErrorMessage :message="openError" />
        </div>
    </main>
</template>
<script setup lang="ts">
import type { GraphLayout } from "@gropius/graph-editor";
import { computed, onMounted, ref, shallowRef, useTemplateRef, watch } from "vue";
import type { GraphApi, GraphEvents, GraphFilter, GraphState, GraphView, GraphViewport } from "../../shared/graphApi";
import { connect } from "../extensionClient";
import ErrorMessage from "../ui/ErrorMessage.vue";
import { useAction } from "../ui/useAction";
import GraphToolbar from "./GraphToolbar.vue";
import { describeElements } from "./elements";
import { defaultFilter, filterGraph, issueTypesOf } from "./filter";
import { ELEMENT_ATTRIBUTE, createGraphEditor } from "./graphEditor";
import type { GraphEditor } from "./graphEditor";
import { arrange, fitViewport, isArranged, zoomViewport } from "./layout";

const CONTAINER_ID = "graph";
/** Whoever moves the pointer further drags an element instead of clicking on it */
const CLICK_TOLERANCE = 4;
/** Pixels the graph moves with an arrow key */
const SCROLL_STEP = 60;

const { api, on, ready, state } = connect<GraphApi, GraphEvents>();
const { run, running, error } = useAction();
// on its own, as it takes until the user has chosen an issue
const { run: runOpen, error: openError } = useAction();
const canvas = useTemplateRef("canvas");
const saved = state.get<GraphState>();

const view = shallowRef<GraphView>();
const filter = ref<GraphFilter>(saved?.filter ?? defaultFilter(""));
const isEmpty = computed(() => view.value?.graph.components.length === 0);
const types = computed(() => (view.value === undefined ? [] : issueTypesOf(view.value.graph)));
const elements = computed(() => (view.value === undefined ? new Map() : describeElements(view.value)));

let editor: GraphEditor;
let layout: GraphLayout = saved?.layout ?? {};
/** To use once the graph is shown */
let savedViewport: GraphViewport | undefined = saved?.viewport;
let pressedAt = { x: 0, y: 0 };

/** Set while the graph is loaded if it has to be loaded again afterwards */
let next: { rearrange: boolean } | undefined;

async function reload(rearrange: boolean) {
    next = { rearrange: rearrange || (next?.rearrange ?? false) };
    if (running.value) {
        return;
    }
    while (next !== undefined) {
        const { rearrange } = next;
        next = undefined;
        await run(() => load(rearrange));
    }
}

async function load(rearrange: boolean) {
    const loaded = await api.load();
    const previousKey = view.value?.key ?? saved?.key;
    if (previousKey === undefined) {
        filter.value = defaultFilter(loaded.key);
    }
    const keepLayout = !rearrange && previousKey === loaded.key && isArranged(loaded.graph, layout);
    if (!keepLayout) {
        layout = await arrange(loaded.graph);
    }
    view.value = loaded;
    await show();
    if (!keepLayout) {
        await fit(false);
    } else if (savedViewport !== undefined) {
        await editor.setViewport(savedViewport, false);
    }
    savedViewport = undefined;
    save();
}

async function show() {
    if (view.value !== undefined) {
        await editor.show(filterGraph(view.value.graph, filter.value), layout);
    }
}

async function fit(animate: boolean) {
    if (view.value !== undefined) {
        await editor.setViewport(fitViewport(view.value.graph, layout, canvasSize()), animate);
    }
}

async function zoom(factor: number) {
    await editor.setViewport(zoomViewport(await editor.getViewport(), canvasSize(), factor), true);
}

function canvasSize() {
    const { clientWidth, clientHeight } = canvas.value!;
    return { width: clientWidth, height: clientHeight };
}

let saveTimer: number | undefined;

/** The state is also what brings the panel back after a restart of VS Code */
function save() {
    clearTimeout(saveTimer);
    saveTimer = window.setTimeout(async () => {
        if (view.value !== undefined) {
            const viewport = await editor.getViewport();
            state.set({ key: view.value.key, filter: filter.value, layout, viewport } satisfies GraphState);
        }
    }, 200);
}

function onClick(event: MouseEvent) {
    if (Math.hypot(event.clientX - pressedAt.x, event.clientY - pressedAt.y) <= CLICK_TOLERANCE) {
        open(event.target);
    }
}

async function onKeydown(event: KeyboardEvent) {
    const direction = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    if (direction !== undefined) {
        event.preventDefault();
        const { scroll, zoom } = await editor.getViewport();
        const [x, y] = direction.map((value) => (value * SCROLL_STEP) / zoom);
        await editor.setViewport({ zoom, scroll: { x: scroll.x + x, y: scroll.y + y } }, false);
    } else if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        open(event.target);
    }
}

/** The browser cannot scroll the graph to the element the keyboard has reached */
async function onFocus(event: FocusEvent) {
    const target = event.target as Element;
    if (!target.matches(`[${ELEMENT_ATTRIBUTE}]:focus-visible`)) {
        return;
    }
    const shape = target.querySelector("path")!.getBoundingClientRect();
    const { width, height } = canvasSize();
    if (shape.left < 0 || shape.top < 0 || shape.right > width || shape.bottom > height) {
        const { scroll, zoom } = await editor.getViewport();
        const x = scroll.x + ((shape.left + shape.right) / 2 - width / 2) / zoom;
        const y = scroll.y + ((shape.top + shape.bottom) / 2 - height / 2) / zoom;
        await editor.setViewport({ zoom, scroll: { x, y } }, false);
    }
}

function open(target: EventTarget | null) {
    const id = (target as Element).closest(`[${ELEMENT_ATTRIBUTE}]`)?.getAttribute(ELEMENT_ATTRIBUTE);
    if (id != null) {
        const version = elements.value.get(id)?.version;
        void runOpen(() => (version === undefined ? api.openAggregatedIssue(id) : api.showIssues(version)));
    }
}

watch(
    filter,
    async () => {
        await show();
        save();
    },
    { deep: true }
);

on("graphChanged", () => reload(false));

onMounted(() => {
    editor = createGraphEditor(CONTAINER_ID, {
        describe: (id) => elements.value.get(id),
        onLayout: (changed) => {
            layout = changed;
            save();
        },
        onViewport: save
    });
    void reload(false);
    ready();
});
</script>
<style scoped>
.graph {
    position: relative;
    height: 100%;
    /* unlike with hidden, the browser does not scroll it when an element outside gets the focus */
    overflow: clip;
}

.canvas {
    height: 100%;
}

.canvas.empty {
    visibility: hidden;
}

.message {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    margin: 0;
    padding: 16px;
    text-align: center;
    pointer-events: none;
}

.overlay {
    position: absolute;
    top: 8px;
    right: 8px;
    left: 8px;
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 8px;
    pointer-events: none;
}

.overlay > * {
    pointer-events: auto;
}
</style>
