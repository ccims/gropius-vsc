<template>
    <div v-if="comment" class="answered muted">
        <button type="button" class="plain" title="Go to this comment" @click="scrollToComment">
            <span class="codicon codicon-reply" aria-hidden="true"></span>
            <span class="ellipsis"> {{ comment.createdBy.displayName }}: {{ text }} </span>
        </button>
        <!-- for example a button not to answer it -->
        <slot></slot>
    </div>
</template>
<script setup lang="ts">
import { computed } from "vue";
import { renderMarkdown } from "../ui/renderMarkdown";
import { elementId, findComment } from "./answeredComment";
import { useIssue } from "./issueContext";

/** The comment another one answers, in one line */
const props = defineProps<{ commentId: string | undefined }>();
const { issue } = useIssue();

const comment = computed(() => findComment(issue.value, props.commentId));
const text = computed(() =>
    comment.value?.isDeleted ? "deleted comment" : renderMarkdown(comment.value?.text ?? "").textContent
);

function scrollToComment(): void {
    document.getElementById(elementId(props.commentId!))?.scrollIntoView({ block: "start", behavior: "smooth" });
}
</script>
<style scoped>
.answered {
    display: flex;
    align-items: center;
    padding-inline-start: 6px;
    border-inline-start: 3px solid var(--vscode-textBlockQuote-border);
}

button {
    flex: 1;
    justify-content: start;
    min-width: 0;
}
</style>
