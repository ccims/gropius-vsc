<template>
    <div class="entry muted">
        <UserChip :user="item.createdBy" />
        {{ item.text }}
        <TimeText :date="item.createdAt" />
        <SyncMark :source="item.importedFrom" />
    </div>
</template>
<script setup lang="ts">
import type { HistoryItem } from "../../shared/issueApi";
import UserChip from "../ui/UserChip.vue";
import SyncMark from "./SyncMark.vue";
import TimeText from "./TimeText.vue";

defineProps<{ item: HistoryItem }>();
</script>
<style scoped>
.entry {
    padding-inline: 9px;
    font-size: var(--font-size-label);
}

.entry :deep(.sync-mark) {
    margin-inline-start: 4px;
}

.entry :deep(.user-chip) {
    vertical-align: bottom;
}
</style>
