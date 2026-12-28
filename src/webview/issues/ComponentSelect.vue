<template>
    <SearchSelect :search="search" placeholder="Component" @select="select">
        <template #trigger="{ open, isOpen }"><slot :open="open" :is-open="isOpen"></slot></template>
        <template #item="{ item }">
            <span class="ellipsis">{{ item.name }}</span>
            <span v-if="item.id === currentId" class="codicon codicon-check selected"></span>
        </template>
    </SearchSelect>
</template>
<script setup lang="ts">
import type { ComponentOption } from "../../shared/issueListApi";
import SearchSelect from "../ui/SearchSelect.vue";
import { client } from "./client";
import { byName } from "./filterSelection";

defineProps<{ currentId?: string }>();
defineSlots<{ default(props: { open: () => void; isOpen: boolean }): unknown }>();

async function search(query: string): Promise<ComponentOption[]> {
    return (await client.api.components()).filter(byName(query));
}

function select({ id, name }: ComponentOption): void {
    void client.api.setScope({ componentId: id, componentName: name });
}
</script>
<style scoped>
.selected {
    margin-inline-start: auto;
}
</style>
