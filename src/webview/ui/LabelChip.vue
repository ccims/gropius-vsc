<template>
    <span class="label-chip" :style="{ '--label-color': label.color }" :title="title">
        <span class="ellipsis">{{ label.name }}</span>
        <!-- for example a button to remove it -->
        <slot></slot>
    </span>
</template>
<script setup lang="ts">
import { computed } from "vue";
import type { Label } from "./types";

const props = defineProps<{ label: Label }>();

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
    border-radius: 9px;
    background: color-mix(in srgb, var(--label-color) 22%, transparent);
    font-size: 0.85em;
    line-height: 16px;
}
</style>
