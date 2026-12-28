<template>
    <svg class="issue-icon" viewBox="0 0 24 24" role="img" :aria-label="title">
        <title>{{ title }}</title>
        <path class="type" :class="issue.state.isOpen ? 'open' : 'closed'" :d="issue.type.iconPath" />
        <polygon v-if="issue.incomingRelations?.totalCount" class="incoming" points="0 7.5 0 16.5 6 12" />
        <polygon v-if="issue.outgoingRelations?.totalCount" class="outgoing" points="18 7.5 18 16.5 24 12" />
    </svg>
</template>
<script setup lang="ts">
import { computed } from "vue";
import type { IssueIconInfo } from "./types";

const props = defineProps<{ issue: IssueIconInfo }>();

const title = computed(() => {
    const { type, state, incomingRelations, outgoingRelations } = props.issue;
    return [
        [state.name ?? (state.isOpen ? "Open" : "Closed"), type.name].filter(Boolean).join(" "),
        incomingRelations?.totalCount ? `${incomingRelations.totalCount} incoming relations` : "",
        outgoingRelations?.totalCount ? `${outgoingRelations.totalCount} outgoing relations` : ""
    ]
        .filter(Boolean)
        .join(", ");
});
</script>
<style scoped>
.issue-icon {
    flex: none;
    width: 20px;
    height: 20px;
}

.open {
    fill: var(--vscode-charts-green);
}

.closed {
    fill: var(--vscode-charts-red);
}

.incoming {
    fill: var(--vscode-charts-blue);
}

.outgoing {
    fill: var(--vscode-charts-orange);
}
</style>
