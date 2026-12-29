<template>
    <div class="filter-bar">
        <div class="line">
            <div class="search">
                <input
                    v-model="search"
                    type="text"
                    placeholder="Search issues"
                    aria-label="Search issues"
                    @keydown.esc="search = ''"
                />
                <IconButton v-if="search" class="clear" icon="close" title="Clear the search" @click="search = ''" />
            </div>
            <SearchSelect
                keep-open
                :search="options.search"
                placeholder="Filter by type, label, …"
                @open="options.reset"
                @select="saved.filter = toggleOption(saved.filter, $event)"
            >
                <template #trigger="{ open, isOpen }">
                    <IconButton icon="filter" title="Filter" :aria-expanded="isOpen" @click="open" />
                </template>
                <template #item="{ item }">
                    <span class="codicon codicon-check" :class="{ unselected: !isSelected(saved.filter, item) }"></span>
                    <FilterName :option="item" />
                    <span v-if="kindNames[item.kind]" class="kind">{{ kindNames[item.kind] }}</span>
                </template>
            </SearchSelect>
            <label class="sort" :title="`Sort by ${sortNames[saved.sort.field].toLowerCase()}`">
                <span class="codicon codicon-sort-precedence" aria-hidden="true"></span>
                <select v-model="saved.sort.field" aria-label="Sort by" :disabled="isSearching">
                    <option v-for="(name, field) in sortNames" :key="field" :value="field">{{ name }}</option>
                </select>
            </label>
            <IconButton
                :icon="saved.sort.descending ? 'arrow-down' : 'arrow-up'"
                :title="direction"
                :disabled="isSearching"
                @click="saved.sort.descending = !saved.sort.descending"
            />
        </div>
        <div v-if="saved.filter.length > 0" class="chips">
            <span v-for="option in saved.filter" :key="option.kind + option.id" class="chip">
                <FilterName :option="option" />
                <button
                    type="button"
                    class="plain remove"
                    :title="`Remove the filter ${option.name}`"
                    :aria-label="`Remove the filter ${option.name}`"
                    @click="saved.filter = toggleOption(saved.filter, option)"
                >
                    <span class="codicon codicon-close" aria-hidden="true"></span>
                </button>
            </span>
        </div>
    </div>
</template>
<script setup lang="ts">
import { computed } from "vue";
import { generalFilters } from "../../shared/issueListApi";
import type { FilterKind, FilterOption, SortField } from "../../shared/issueListApi";
import IconButton from "../ui/IconButton.vue";
import { localSearch } from "../ui/localSearch";
import SearchSelect from "../ui/SearchSelect.vue";
import { client } from "./client";
import FilterName from "./FilterName.vue";
import { isSelected, toggleOption } from "./filterSelection";
import { saved } from "./savedState";

const props = defineProps<{ componentId: string }>();
const search = defineModel<string>("search", { required: true });

const kindNames: Partial<Record<FilterKind, string>> = {
    state: "State",
    type: "Type",
    priority: "Priority",
    label: "Label"
};
const sortNames: Record<SortField, string> = {
    updated: "Last update",
    created: "Creation",
    title: "Title",
    priority: "Priority"
};

const isSearching = computed(() => search.value.trim() !== "");
const direction = computed(() => {
    if (isSearching.value) {
        return "The best matches are first";
    }
    return saved.sort.descending ? "Descending" : "Ascending";
});

const options = localSearch(
    async () => [...generalFilters, ...(await client.api.filterOptions(props.componentId))],
    (query) => {
        const words = query.toLowerCase().split(/\s+/);
        return ({ kind, name }: FilterOption) =>
            words.every((word) => name.toLowerCase().includes(word) || kindNames[kind]?.toLowerCase().startsWith(word));
    }
);
</script>
<style scoped>
.filter-bar {
    display: flex;
    flex: none;
    flex-direction: column;
    gap: 6px;
    padding: 4px 8px;
}

.line {
    display: flex;
    align-items: center;
    gap: 2px;
}

.search {
    position: relative;
    flex: 1;
    min-width: 0;
    margin-inline-end: 2px;
}

.clear {
    position: absolute;
    top: 2px;
    right: 2px;
}

.search:has(.clear) input {
    padding-inline-end: 26px;
}

/* the select of the system behind an icon */
.sort {
    position: relative;
    display: inline-flex;
    flex: none;
    align-items: center;
    justify-content: center;
    width: 22px;
    height: 22px;
    border-radius: var(--radius-medium);
    color: var(--vscode-icon-foreground);
}

.sort:hover {
    background: var(--vscode-toolbar-hoverBackground);
}

.sort:focus-within {
    outline: 1px solid var(--vscode-focusBorder);
    outline-offset: -1px;
}

.sort:has(:disabled) {
    opacity: 0.5;
}

.sort select {
    position: absolute;
    inset: 0;
    min-height: 0;
    padding: 0;
    cursor: pointer;
    opacity: 0;
}

.unselected {
    visibility: hidden;
}

.kind {
    flex: none;
    margin-inline-start: auto;
    font-size: var(--font-size-label);
    opacity: 0.7;
}

.chips {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
}

.chip {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    max-width: 100%;
    padding: 0 2px 0 6px;
    border: 1px solid var(--vscode-inputOption-activeBorder);
    border-radius: var(--radius-small);
    background: var(--vscode-inputOption-activeBackground);
    color: var(--vscode-inputOption-activeForeground);
    font-size: var(--font-size-label);
    line-height: 18px;
}

.remove .codicon {
    font-size: 12px;
}
</style>
