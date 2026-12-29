<template>
    <DetailsSection id="discussion" title="Comments" :count="comments.length">
        <template #actions>
            <IconButton
                icon="history"
                :title="viewState.showHistory ? 'Hide the history' : 'Show the history'"
                :aria-pressed="viewState.showHistory"
                @click="viewState.showHistory = !viewState.showHistory"
            />
        </template>
        <ol>
            <li v-for="{ comment, event } in entries" :key="comment?.id ?? event?.id">
                <CommentItem v-if="comment" :id="elementId(comment.id)" :comment="comment" @reply="reply(comment)" />
                <HistoryEntry v-else-if="event" :item="event" />
            </li>
        </ol>
        <NewComment v-if="issue.canComment" ref="newComment" />
    </DetailsSection>
</template>
<script setup lang="ts">
import { computed, useTemplateRef } from "vue";
import type { Comment, HistoryItem } from "../../shared/issueApi";
import IconButton from "../ui/IconButton.vue";
import CommentItem from "./CommentItem.vue";
import DetailsSection from "./DetailsSection.vue";
import HistoryEntry from "./HistoryEntry.vue";
import NewComment from "./NewComment.vue";
import { elementId } from "./answeredComment";
import { useIssue } from "./issueContext";

/** The comments, and between them what else happened if the user wants to see it */
const props = defineProps<{ history: HistoryItem[] }>();
const { issue, viewState } = useIssue();
const newComment = useTemplateRef("newComment");

interface Entry {
    createdAt: string;
    comment?: Comment;
    event?: HistoryItem;
}

const comments = computed(() => issue.value.comments);
const entries = computed(() => {
    const all: Entry[] = comments.value.map((comment) => ({ createdAt: comment.createdAt, comment }));
    if (viewState.showHistory) {
        all.push(...props.history.map((event) => ({ createdAt: event.createdAt, event })));
    }
    return all.sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
});

function reply(comment: Comment): void {
    newComment.value?.answer(comment.id);
}
</script>
<style scoped>
ol {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin: 0 0 8px;
    padding: 0;
    list-style: none;
}

ol:empty {
    margin: 0;
}
</style>
