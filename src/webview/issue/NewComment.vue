<template>
    <CommentEditor
        v-if="draft"
        ref="editor"
        v-model="draft"
        submit-text="Comment"
        placeholder="Write a comment"
        with-artefacts
        :submit="send"
        @cancel="draft = undefined"
    >
        <AnsweredComment :comment-id="draft.answersId">
            <IconButton icon="close" title="Not as an answer" @click="draft.answersId = undefined" />
        </AnsweredComment>
    </CommentEditor>
    <button v-else type="button" class="secondary" @click="write()">Write a comment</button>
</template>
<script setup lang="ts">
import { nextTick, useTemplateRef } from "vue";
import IconButton from "../ui/IconButton.vue";
import AnsweredComment from "./AnsweredComment.vue";
import CommentEditor from "./CommentEditor.vue";
import { useIssue } from "./issueContext";
import { draftKeys, useDraft } from "./viewState";

const { issue, api, change, viewState } = useIssue();
const editor = useTemplateRef("editor");
const draft = useDraft(viewState, () => draftKeys.newComment(issue.value.id));

defineExpose({ answer: write });

async function write(answersId?: string): Promise<void> {
    draft.value = { text: "", base: "", artefacts: [], ...draft.value, answersId };
    await nextTick();
    editor.value?.focus();
}

async function send(): Promise<void> {
    const { text, answersId, artefacts } = draft.value!;
    if (!text.trim()) {
        throw new Error("The comment is empty");
    }
    await change((issueId) => api.addComment(issueId, { text, answersId, artefactIds: artefacts.map(({ id }) => id) }));
    draft.value = undefined;
}
</script>
