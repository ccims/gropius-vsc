<template>
    <svg class="issue-icon" viewBox="-5 0 34 24" role="img" :aria-label="title">
        <title>{{ title }}</title>
        <path class="type" :class="issue.state.isOpen ? 'open' : 'closed'" :d="issue.type.iconPath" />
        <polygon v-if="issue.incomingRelations?.totalCount" class="incoming" points="-5 7.5 -5 16.5 0 12" />
        <polygon v-if="issue.outgoingRelations?.totalCount" class="outgoing" points="24 7.5 24 16.5 29 12" />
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
    width: 27px;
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
