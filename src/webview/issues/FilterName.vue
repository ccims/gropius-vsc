<template>
    <svg v-if="option.iconPath" class="type" viewBox="0 0 24 24" aria-hidden="true">
        <path :d="option.iconPath" />
    </svg>
    <span v-else-if="option.color" class="color" :style="{ background: option.color }"></span>
    <span class="ellipsis" :title="option.name">{{ option.name }}</span>
</template>
<script setup lang="ts">
import type { FilterOption } from "../../shared/issueListApi";

defineProps<{ option: FilterOption }>();
</script>
<style scoped>
.type {
    flex: none;
    width: 14px;
    height: 14px;
    fill: currentcolor;
}

.color {
    flex: none;
    width: 10px;
    height: 10px;
    margin: 0 2px;
    border-radius: 50%;
}
</style>
