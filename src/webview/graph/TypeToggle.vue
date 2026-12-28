<template>
    <button type="button" class="type-toggle" :aria-pressed="shown" :title="title" :aria-label="title">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path :d="type.iconPath" /></svg>
    </button>
</template>
<script setup lang="ts">
import { computed } from "vue";
import type { IssueTypeIcon } from "./filter";

const props = defineProps<{ type: IssueTypeIcon; shown: boolean }>();

const title = computed(() => `Show issues of type ${props.type.name}`);
</script>
<style scoped>
/* like an IconButton */
.type-toggle {
    flex: none;
    width: 22px;
    height: 22px;
    min-height: 0;
    padding: 0;
    border: 1px solid transparent;
    border-radius: 5px;
    background: none;
    color: var(--vscode-icon-foreground);
}

.type-toggle:hover {
    background: var(--vscode-toolbar-hoverBackground);
}

.type-toggle[aria-pressed="true"] {
    border-color: var(--vscode-inputOption-activeBorder, transparent);
    background: var(--vscode-inputOption-activeBackground);
    color: var(--vscode-inputOption-activeForeground);
}

svg {
    width: 16px;
    height: 16px;
    fill: currentColor;
}
</style>
