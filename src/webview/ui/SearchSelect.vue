<template>
    <span ref="anchor" class="search-select">
        <slot name="trigger" :open="open" :is-open="isOpen">
            <button type="button" class="secondary" :aria-expanded="isOpen" @click="open">{{ placeholder }}</button>
        </slot>
    </span>
    <Teleport to="body">
        <div
            v-if="isOpen"
            ref="popover"
            class="popover"
            :style="position"
            @keydown="onKeydown"
            @focusout="onFocusout"
            @mousedown="keepFocus"
        >
            <input
                ref="input"
                v-model="query"
                type="text"
                role="combobox"
                aria-autocomplete="list"
                aria-expanded="true"
                :aria-controls="listId"
                :aria-activedescendant="active < items.length ? `${listId}-${active}` : undefined"
                :aria-label="placeholder"
                :placeholder="placeholder"
            />
            <ErrorMessage :message="error" />
            <ul :id="listId" ref="list" role="listbox" :aria-label="placeholder">
                <li
                    v-for="(item, index) in items"
                    :id="`${listId}-${index}`"
                    :key="item.id"
                    role="option"
                    :aria-selected="index === active"
                    :class="{ active: index === active }"
                    @mousemove="active = index"
                    @click="select(item)"
                >
                    <slot name="item" :item="item" :active="index === active">{{ item.name }}</slot>
                </li>
            </ul>
            <div v-if="items.length === 0 && !error" class="muted hint">
                {{ running || !loaded ? "Loading…" : "Nothing found" }}
            </div>
        </div>
    </Teleport>
</template>
<script setup lang="ts" generic="T extends { id: string; name?: string }">
import { nextTick, onScopeDispose, ref, shallowRef, useId, useTemplateRef, watch } from "vue";
import ErrorMessage from "./ErrorMessage.vue";
import { useLoading } from "./useAction";

const props = defineProps<{
    /** Called with an empty query when the popover is opened, then whenever the text changes */
    search: (query: string) => Promise<T[]>;
    placeholder: string;
    /** To pick several items after each other: selecting does not close it, but searches again */
    keepOpen?: boolean;
}>();
const emit = defineEmits<{
    select: [item: T];
    /** Before the first search */
    open: [];
}>();
defineSlots<{
    trigger?(props: { open: () => void; isOpen: boolean }): unknown;
    item?(props: { item: T; active: boolean }): unknown;
}>();
defineExpose({ open });

const MARGIN = 6;
const SEARCH_DELAY = 200;

const anchor = useTemplateRef("anchor");
const popover = useTemplateRef("popover");
const input = useTemplateRef("input");
const list = useTemplateRef("list");
const listId = useId();

const isOpen = ref(false);
const query = ref("");
const items = shallowRef<T[]>([]);
const loaded = ref(false);
const active = ref(0);
const position = ref<Record<string, string>>({});
const { run, running, error } = useLoading();
let focusedBefore: Element | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
/** The text of the last search */
let searched = "";

watch(query, () => {
    clearTimeout(timer);
    if (isOpen.value) {
        timer = setTimeout(() => void load(), SEARCH_DELAY);
    }
});
watch(active, async () => {
    await nextTick();
    list.value?.children[active.value]?.scrollIntoView({ block: "nearest" });
});

window.addEventListener("resize", close);
onScopeDispose(() => {
    window.removeEventListener("resize", close);
    clearTimeout(timer);
});

function open(): void {
    if (isOpen.value) {
        close();
        return;
    }
    focusedBefore = document.activeElement;
    position.value = place();
    items.value = [];
    loaded.value = false;
    isOpen.value = true;
    emit("open");
    void load();
    void nextTick(() => input.value?.focus());
}

function close(): void {
    isOpen.value = false;
    query.value = "";
}

/** Below the trigger, or above it if there is more space */
function place(): Record<string, string> {
    // the wrapper itself has no box
    const { left, top, bottom } = anchor.value!.firstElementChild!.getBoundingClientRect();
    const width = Math.min(300, window.innerWidth - 2 * MARGIN);
    const above = window.innerHeight - bottom < 220 && top > window.innerHeight - bottom;
    return {
        width: `${width}px`,
        left: `${Math.max(MARGIN, Math.min(left, window.innerWidth - width - MARGIN))}px`,
        maxHeight: `${Math.min(320, (above ? top : window.innerHeight - bottom) - MARGIN - 2)}px`,
        ...(above ? { bottom: `${window.innerHeight - top + 2}px` } : { top: `${bottom + 2}px` })
    };
}

async function load(keepActive = false): Promise<void> {
    searched = query.value;
    const result = await run(() => props.search(searched.trim()));
    if (result || error.value) {
        items.value = result ?? [];
        loaded.value = true;
        active.value = keepActive ? Math.max(0, Math.min(active.value, items.value.length - 1)) : 0;
    }
}

function select(item: T): void {
    emit("select", item);
    if (props.keepOpen) {
        // the search of the parent may depend on what is selected
        void nextTick(() => load(true));
    } else {
        closeAndRestoreFocus();
    }
}

function closeAndRestoreFocus(): void {
    close();
    if (focusedBefore instanceof HTMLElement) {
        focusedBefore.focus();
    }
}

function onFocusout(event: FocusEvent): void {
    const target = event.relatedTarget as Node | null;
    // a click on the trigger closes it itself
    if (!popover.value?.contains(target) && !anchor.value?.contains(target)) {
        close();
    }
}

/** It stays in the search field, whatever is clicked in the popover */
function keepFocus(event: MouseEvent): void {
    if (event.target !== input.value) {
        event.preventDefault();
    }
}

function onKeydown(event: KeyboardEvent): void {
    switch (event.key) {
        case "ArrowDown":
            active.value = Math.min(active.value + 1, items.value.length - 1);
            break;
        case "ArrowUp":
            active.value = Math.max(active.value - 1, 0);
            break;
        case "Enter": {
            const item = items.value[active.value];
            // until the search is done, the items still belong to the text before
            if (item && searched === query.value && !running.value) {
                select(item);
            }
            break;
        }
        case "Escape":
            closeAndRestoreFocus();
            break;
        default:
            return;
    }
    event.preventDefault();
    event.stopPropagation();
}
</script>
<style scoped>
.search-select {
    display: contents;
}

.popover {
    position: fixed;
    z-index: 100;
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 4px;
    border: 1px solid var(--vscode-menu-border, var(--vscode-widget-border, transparent));
    border-radius: 5px;
    background: var(--vscode-menu-background);
    box-shadow: 0 2px 8px var(--vscode-widget-shadow);
    color: var(--vscode-menu-foreground);
}

ul {
    flex: 1;
    min-height: 0;
    margin: 0;
    padding: 0;
    overflow-y: auto;
    list-style: none;
}

li {
    display: flex;
    align-items: center;
    gap: 6px;
    min-height: 22px;
    padding: 2px 6px;
    border-radius: 3px;
    cursor: pointer;
}

li.active {
    background: var(--vscode-menu-selectionBackground);
    color: var(--vscode-menu-selectionForeground);
    /* themes with high contrast have no background for it */
    outline: 1px solid var(--vscode-menu-selectionBorder, transparent);
    outline-offset: -1px;
}

.hint {
    padding: 2px 6px 4px;
}
</style>
