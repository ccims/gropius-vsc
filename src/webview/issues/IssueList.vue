<template>
    <div
        ref="list"
        class="issue-list"
        role="listbox"
        aria-label="Issues"
        tabindex="0"
        :aria-activedescendant="`issue-${active}`"
        @scroll.passive="loadMoreIfNeeded"
        @focus="activateCurrent"
        @keydown="onKeydown"
    >
        <IssueRow
            v-for="(issue, index) in issues"
            :id="`issue-${index}`"
            :key="issue.id"
            :issue="issue"
            role="option"
            :aria-selected="issue.id === currentIssueId"
            :class="{ active: index === active }"
            :data-vscode-context="menuContext(issue)"
            @click="open(index)"
            @contextmenu="active = index"
        />
    </div>
</template>
<script setup lang="ts">
import { nextTick, onMounted, ref, useTemplateRef, watch } from "vue";
import type { IssueListItem } from "../../shared/issueListApi";
import { client } from "./client";
import IssueRow from "./IssueRow.vue";

const props = defineProps<{ issues: IssueListItem[]; componentId: string; currentIssueId: string | undefined }>();
const emit = defineEmits<{ endReached: [] }>();

/** How far from the end the next issues are loaded */
const DISTANCE = 600;

const list = useTemplateRef("list");
/** The row the keys act on */
const active = ref(0);

defineExpose({
    scrollToTop() {
        active.value = 0;
        list.value?.scrollTo({ top: 0 });
    }
});

onMounted(loadMoreIfNeeded);
watch(() => props.issues, loadMoreIfNeeded, { flush: "post" });

function loadMoreIfNeeded(): void {
    const { scrollHeight, scrollTop, clientHeight } = list.value!;
    // without a height it is not visible
    if (clientHeight > 0 && scrollHeight - scrollTop - clientHeight < DISTANCE) {
        emit("endReached");
    }
}

/** Tells the extension on which issue the context menu was opened */
function menuContext({ id }: IssueListItem): string {
    return JSON.stringify({
        webviewSection: "issue",
        issueId: id,
        componentId: props.componentId,
        preventDefaultContextMenuItems: true
    });
}

function activateCurrent(): void {
    const current = props.issues.findIndex(({ id }) => id === props.currentIssueId);
    active.value = current >= 0 ? current : Math.min(active.value, props.issues.length - 1);
}

function open(index: number): void {
    active.value = index;
    void client.api.showIssue(props.issues[index].id);
}

async function onKeydown(event: KeyboardEvent): Promise<void> {
    const last = props.issues.length - 1;
    const page = Math.max(1, Math.floor(list.value!.clientHeight / list.value!.children[0].clientHeight) - 1);
    const targets: Record<string, number> = {
        ArrowDown: active.value + 1,
        ArrowUp: active.value - 1,
        PageDown: active.value + page,
        PageUp: active.value - page,
        Home: 0,
        End: last
    };
    if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        open(active.value);
    } else if (event.key in targets) {
        event.preventDefault();
        active.value = Math.max(0, Math.min(targets[event.key], last));
        await nextTick();
        list.value?.children[active.value].scrollIntoView({ block: "nearest" });
    }
}
</script>
<style scoped>
.issue-list {
    flex: 1;
    min-height: 0;
    padding-inline: 4px;
    overflow-y: auto;
    outline: none;
}

.issue-list:focus-visible .active {
    outline: 1px solid var(--vscode-list-focusOutline, var(--vscode-focusBorder));
    outline-offset: -1px;
}

.issue-list:focus [aria-selected="true"] {
    background: var(--vscode-list-activeSelectionBackground);
    color: var(--vscode-list-activeSelectionForeground);
}
</style>
