<template>
    <article class="comment" :class="{ framed: !isDescription }">
        <header v-if="!isDescription || comment.edited || comment.canEdit" class="muted">
            <span class="author">
                <template v-if="!isDescription">
                    <UserChip :user="comment.createdBy" />
                    <TimeText :date="comment.createdAt" />
                </template>
                <span v-if="comment.edited" :title="`${comment.edited.by}, ${absoluteTime(comment.edited.at)}`">
                    edited
                </span>
                <SyncMark v-if="!isDescription" :source="comment.importedFrom" />
            </span>
            <template v-if="!draft && !comment.isDeleted">
                <IconButton
                    v-if="issue.canComment && !isDescription"
                    icon="reply"
                    title="Answer"
                    @click="emit('reply')"
                />
                <template v-if="comment.canEdit">
                    <IconButton icon="edit" title="Edit" @click="edit" />
                    <IconButton
                        v-if="!isDescription"
                        icon="trash"
                        title="Delete"
                        :aria-expanded="deleting"
                        @click="deleting = !deleting"
                    />
                </template>
            </template>
        </header>
        <AnsweredComment :comment-id="comment.answersId" />
        <div v-if="deleting" class="confirm">
            <span>Delete this comment?</span>
            <button type="button" :disabled="running" @click="remove">Delete</button>
            <button type="button" class="secondary" @click="deleting = false">Cancel</button>
        </div>
        <ErrorMessage :message="error" />
        <CommentEditor
            v-if="draft"
            ref="editor"
            v-model="draft"
            submit-text="Save"
            :placeholder="isDescription ? 'Description' : 'Comment'"
            :with-artefacts="!isDescription"
            :submit="save"
            @cancel="draft = undefined"
        >
            <p v-if="draft.base !== comment.text" class="changed" role="status">
                <span class="codicon codicon-warning" aria-hidden="true"></span>
                The text was changed in the meantime. Saving replaces it.
            </p>
        </CommentEditor>
        <template v-else>
            <span v-if="comment.isDeleted" class="muted">This comment was deleted.</span>
            <Markdown
                v-else-if="comment.text.trim()"
                :source="comment.text"
                :resolve-image="resolveImage"
                @open="openUrl"
            />
            <span v-else class="muted">No {{ isDescription ? "description" : "text" }}</span>
            <div v-if="comment.artefacts.length > 0" class="artefacts">
                <ArtefactLink v-for="artefact in comment.artefacts" :key="artefact.id" :artefact="artefact" />
            </div>
        </template>
    </article>
</template>
<script setup lang="ts">
import { nextTick, ref, useTemplateRef } from "vue";
import type { Comment } from "../../shared/issueApi";
import ErrorMessage from "../ui/ErrorMessage.vue";
import IconButton from "../ui/IconButton.vue";
import Markdown from "../ui/Markdown.vue";
import UserChip from "../ui/UserChip.vue";
import { absoluteTime } from "../ui/relativeTime";
import { useAction } from "../ui/useAction";
import AnsweredComment from "./AnsweredComment.vue";
import ArtefactLink from "./ArtefactLink.vue";
import CommentEditor from "./CommentEditor.vue";
import SyncMark from "./SyncMark.vue";
import TimeText from "./TimeText.vue";
import { useIssue } from "./issueContext";
import { draftKeys, useDraft } from "./viewState";

const props = defineProps<{ comment: Comment; isDescription?: boolean }>();
const emit = defineEmits<{ reply: [] }>();
const { issue, api, change, viewState, resolveImage, openUrl } = useIssue();
const { run, running, error } = useAction();

const editor = useTemplateRef("editor");
const deleting = ref(false);
const draft = useDraft(viewState, () => draftKeys.comment(props.comment.id));

async function edit(): Promise<void> {
    deleting.value = false;
    draft.value = { text: props.comment.text, base: props.comment.text, artefacts: [...props.comment.artefacts] };
    await nextTick();
    editor.value?.focus();
}

async function save(): Promise<void> {
    const { text, artefacts } = draft.value!;
    const { id, artefacts: before } = props.comment;
    const difference = (a: { id: string }[], b: { id: string }[]) =>
        a.filter(({ id }) => !b.some((other) => other.id === id)).map(({ id }) => id);
    await change((issueId) =>
        props.isDescription
            ? api.setDescription(issueId, id, text)
            : api.updateComment(issueId, id, {
                  text,
                  addedArtefactIds: difference(artefacts, before),
                  removedArtefactIds: difference(before, artefacts)
              })
    );
    draft.value = undefined;
}

async function remove(): Promise<void> {
    await run(() => change((issueId) => api.deleteComment(issueId, props.comment.id)));
    deleting.value = false;
}
</script>
<style scoped>
.comment {
    display: flex;
    flex-direction: column;
    gap: 4px;
}

.framed {
    padding: 4px 8px 8px;
    border: 1px solid var(--vscode-widget-border, var(--vscode-textSeparator-foreground));
    border-radius: 4px;
}

header {
    display: flex;
    align-items: start;
    min-height: 22px;
}

.author {
    display: flex;
    flex: 1;
    align-items: center;
    flex-wrap: wrap;
    gap: 0 6px;
    min-width: 0;
    min-height: 22px;
}

.confirm {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 4px;
}

.artefacts {
    display: flex;
    flex-direction: column;
    align-items: start;
}

.changed {
    margin: 0;
}

.changed .codicon {
    color: var(--vscode-editorWarning-foreground);
    vertical-align: -3px;
}
</style>
