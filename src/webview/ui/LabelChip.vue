<template>
    <span class="label-chip" :style="{ '--label-color': label.color }" :title="title">
        <span class="ellipsis">{{ label.name }}</span>
        <button
            v-if="removeTitle"
            type="button"
            class="plain remove codicon codicon-close"
            :title="removeTitle"
            :aria-label="removeTitle"
            :disabled="disabled"
            @click="emit('remove')"
        ></button>
    </span>
</template>
<script setup lang="ts">
import { computed } from "vue";
import type { Label } from "./types";

const props = defineProps<{
    label: Label;
    /** Without it, the label has no button to remove it */
    removeTitle?: string;
    disabled?: boolean;
}>();
const emit = defineEmits<{ remove: [] }>();

const title = computed(() => [props.label.name, props.label.description].filter(Boolean).join(": "));
</script>
<style scoped>
/* only a tint of the color, so the text is readable on every color and in every theme */
.label-chip {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    max-width: 100%;
    padding: 0 6px;
    border: 1px solid color-mix(in srgb, var(--label-color) 65%, transparent);
    border-radius: var(--radius-circle);
    background: color-mix(in srgb, var(--label-color) 22%, transparent);
    font-size: var(--font-size-small);
    line-height: 16px;
}

.remove.codicon {
    font-size: 12px;
}
</style>
