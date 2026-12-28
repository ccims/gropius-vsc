<template>
    <span v-if="source" class="codicon codicon-sync sync-mark" role="img" :title="title" :aria-label="title"></span>
</template>
<script setup lang="ts">
import { computed } from "vue";
import type { ImportSource } from "../../shared/issueApi";

/** Marks what was not entered in Gropius, but came from another issue management system */
const props = defineProps<{ source: ImportSource | undefined }>();

const title = computed(() => {
    const { project = "an IMS project", ims } = props.source ?? {};
    return `Imported by the sync from ${project}${ims ? ` (${ims})` : ""}`;
});
</script>
<style scoped>
.codicon.sync-mark {
    color: var(--vscode-descriptionForeground);
    font-size: 12px;
    vertical-align: -2px;
}
</style>
