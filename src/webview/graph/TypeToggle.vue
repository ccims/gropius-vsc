<template>
    <IconButton :title="`Show issues of type ${type.name}`" :aria-pressed="shown">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path :d="type.iconPath" /></svg>
    </IconButton>
</template>
<script setup lang="ts">
import IconButton from "../ui/IconButton.vue";
import type { IssueTypeIcon } from "./filter";

defineProps<{ type: IssueTypeIcon; shown: boolean }>();
</script>
<style scoped>
svg {
    width: 16px;
    height: 16px;
    fill: currentColor;
}
</style>
