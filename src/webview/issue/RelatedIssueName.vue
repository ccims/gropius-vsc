<template>
    <span class="related-issue" :title="title">
        <IssueIcon :issue="issue" />
        <span class="ellipsis">{{ issue.title }}</span>
    </span>
</template>
<script setup lang="ts">
import { computed } from "vue";
import type { RelatedIssue } from "../../shared/issueApi";
import IssueIcon from "../ui/IssueIcon.vue";

const props = defineProps<{ issue: RelatedIssue }>();

const title = computed(() => `${props.issue.title}\n${props.issue.trackables.map(({ name }) => name).join(", ")}`);
</script>
<style scoped>
.related-issue {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    max-width: 100%;
}
</style>
