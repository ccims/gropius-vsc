<template>
    <li class="item-row">
        <div class="content"><slot></slot></div>
        <IconButton
            v-if="removeTitle"
            class="remove"
            icon="close"
            :title="removeTitle"
            :disabled="disabled"
            @click="emit('remove')"
        />
    </li>
</template>
<script setup lang="ts">
import IconButton from "../ui/IconButton.vue";

/** One thing in a list of a section */
defineProps<{
    /** Without it, the thing cannot be removed */
    removeTitle?: string;
    disabled?: boolean;
}>();
const emit = defineEmits<{ remove: [] }>();
</script>
<style scoped>
.item-row {
    display: flex;
    align-items: start;
    gap: 4px;
    min-height: 24px;
    list-style: none;
}

.item-row + .item-row {
    margin-top: 4px;
}

.content {
    display: flex;
    flex: 1;
    align-items: center;
    flex-wrap: wrap;
    gap: 2px 6px;
    min-width: 0;
    min-height: 24px;
}

/* always there for the keyboard and for touch, but quiet */
.remove {
    opacity: 0.6;
}

.item-row:is(:hover, :focus-within) .remove {
    opacity: 1;
}
</style>
