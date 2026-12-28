<template>
    <div class="toolbar" role="toolbar" aria-label="Graph">
        <IconButton
            icon="issues"
            title="Show open issues"
            :aria-pressed="filter.open"
            @click="filter.open = !filter.open"
        />
        <IconButton
            icon="issue-closed"
            title="Show closed issues"
            :aria-pressed="filter.closed"
            @click="filter.closed = !filter.closed"
        />
        <IconButton
            icon="link"
            title="Show relations between issues"
            :aria-pressed="filter.relations"
            @click="filter.relations = !filter.relations"
        />
        <span class="separator"></span>
        <template v-if="types.length > 1">
            <TypeToggle
                v-for="type in types"
                :key="type.name"
                :type="type"
                :shown="!filter.hiddenTypes.includes(type.name)"
                @click="toggleType(type.name)"
            />
            <span class="separator"></span>
        </template>
        <IconButton icon="zoom-in" title="Zoom in" @click="$emit('zoom', 1.25)" />
        <IconButton icon="zoom-out" title="Zoom out" @click="$emit('zoom', 0.8)" />
        <IconButton icon="screen-full" title="Show the whole graph" @click="$emit('fit')" />
        <IconButton icon="refresh" title="Load and arrange again" :disabled="loading" @click="$emit('reload')" />
    </div>
</template>
<script setup lang="ts">
import type { GraphFilter } from "../../shared/graphApi";
import IconButton from "../ui/IconButton.vue";
import TypeToggle from "./TypeToggle.vue";
import type { IssueTypeIcon } from "./filter";

defineProps<{
    /** The issue types of the graph */
    types: IssueTypeIcon[];
    loading: boolean;
}>();
defineEmits<{ zoom: [factor: number]; fit: []; reload: [] }>();
const filter = defineModel<GraphFilter>("filter", { required: true });

function toggleType(name: string) {
    const { hiddenTypes } = filter.value;
    filter.value.hiddenTypes = hiddenTypes.includes(name)
        ? hiddenTypes.filter((hidden) => hidden !== name)
        : [...hiddenTypes, name];
}
</script>
<style scoped>
.toolbar {
    display: flex;
    flex-wrap: wrap;
    gap: 2px;
    padding: 3px;
    border: 1px solid var(--vscode-widget-border, var(--vscode-contrastBorder, transparent));
    border-radius: 5px;
    background: var(--vscode-editorWidget-background);
}

/* the background alone is not visible in themes with high contrast */
.toolbar > [aria-pressed="true"] {
    box-shadow: inset 0 0 0 1px var(--vscode-inputOption-activeBorder, transparent);
}

.separator {
    margin: 3px 2px;
    border-left: 1px solid var(--vscode-editorWidget-border, var(--vscode-widget-border, currentColor));
}
</style>
