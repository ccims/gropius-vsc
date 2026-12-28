<template>
    <span class="option-select">
        <select
            v-if="editable"
            :value="(pending ? pending.value : modelValue) ?? ''"
            :title="title"
            :aria-label="label"
            :aria-busy="pending !== undefined"
            @change="save(($event.target as HTMLSelectElement).value || null)"
        >
            <option v-if="emptyText || modelValue === null" value="" :disabled="!emptyText">
                {{ emptyText ?? "Choose…" }}
            </option>
            <option v-for="option in options" :key="option.id" :value="option.id">{{ option.name }}</option>
        </select>
        <span v-else-if="current" class="value" :title="title">{{ current.name }}</span>
        <ErrorMessage :message="error" />
    </span>
</template>
<script setup lang="ts">
import { computed } from "vue";
import type { Option } from "../../shared/issueApi";
import ErrorMessage from "../ui/ErrorMessage.vue";
import { useSaving } from "./useSaving";

const props = defineProps<{
    modelValue: string | null;
    options: Option[];
    label: string;
    editable: boolean;
    /** Offers to choose nothing */
    emptyText?: string;
    change: (id: string | null) => Promise<unknown>;
}>();
const { save, pending, error } = useSaving((id: string | null) => props.change(id));

const current = computed(() => props.options.find(({ id }) => id === props.modelValue));
const title = computed(() => [props.label, current.value?.description].filter(Boolean).join(": "));
</script>
<style scoped>
.option-select {
    display: inline-block;
    max-width: 100%;
}

.option-select select {
    width: auto;
    max-width: 100%;
    min-height: 22px;
    padding-block: 1px;
    /* only as wide as the chosen option */
    field-sizing: content;
}

.value {
    padding: 0 6px;
    border: 1px solid var(--vscode-widget-border, var(--vscode-textSeparator-foreground));
    border-radius: 3px;
}
</style>
