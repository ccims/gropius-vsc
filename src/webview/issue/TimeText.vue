<template>
    <time :datetime="date" :title="absoluteTime(date)">{{ relativeTime(date) }}</time>
</template>
<script setup lang="ts">
import { absoluteTime, relativeTime } from "../ui/relativeTime";

defineProps<{ date: string }>();
</script>
