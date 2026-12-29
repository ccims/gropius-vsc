<template>
    <SearchSelect :search="searchNew" :placeholder="placeholder" keep-open @open="added.clear()" @select="select">
        <template #trigger="{ open, isOpen }">
            <IconButton icon="add" :title="title" :disabled="disabled" :aria-expanded="isOpen" @click="open" />
        </template>
        <template #item="{ item }"><slot name="item" :item="item"></slot></template>
    </SearchSelect>
</template>
<script setup lang="ts" generic="T extends { id: string; name?: string }">
import IconButton from "../ui/IconButton.vue";
import SearchSelect from "../ui/SearchSelect.vue";

/** Adds one or several items that are not there yet */
const props = defineProps<{
    title: string;
    placeholder: string;
    search: (query: string) => Promise<T[]>;
    existing: { id: string }[];
    disabled?: boolean;
}>();
const emit = defineEmits<{ add: [item: T] }>();
defineSlots<{ item(props: { item: T }): unknown }>();

/** Those that are not among the existing ones yet, because they are still being added */
const added = new Set<string>();

function select(item: T): void {
    // it is still in the list until that is loaded again
    if (!added.has(item.id)) {
        added.add(item.id);
        emit("add", item);
    }
}

async function searchNew(query: string): Promise<T[]> {
    const found = await props.search(query);
    return found.filter(({ id }) => !added.has(id) && !props.existing.some((item) => item.id === id));
}
</script>
