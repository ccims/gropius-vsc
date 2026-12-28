<template>
    <div class="add-with-type">
        <select v-if="types.length > 0" v-model="typeId" :aria-label="typeLabel" :title="typeLabel">
            <option :value="null">No type</option>
            <option v-for="type in types" :key="type.id" :value="type.id">{{ type.name }}</option>
        </select>
        <SearchSelect :search="search" :placeholder="placeholder" @select="emit('add', $event, typeId)">
            <template #item="{ item }"><slot name="item" :item="item"></slot></template>
        </SearchSelect>
    </div>
</template>
<script setup lang="ts" generic="T extends { id: string; name?: string }">
import { ref } from "vue";
import type { Option } from "../../shared/issueApi";
import SearchSelect from "../ui/SearchSelect.vue";

defineProps<{
    types: Option[];
    typeLabel: string;
    placeholder: string;
    search: (query: string) => Promise<T[]>;
}>();
const emit = defineEmits<{ add: [item: T, typeId: string | null] }>();
defineSlots<{ item(props: { item: T }): unknown }>();

const typeId = ref<string | null>(null);
</script>
<style scoped>
.add-with-type {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    margin-bottom: 6px;
}

select {
    width: auto;
    max-width: 100%;
}
</style>
