<template>
    <form class="comment-editor" @submit.prevent="send" @keydown="onKeydown">
        <slot></slot>
        <MarkdownEditor
            ref="editor"
            v-model="draft.text"
            :placeholder="placeholder"
            :resolve-image="resolveImage"
            :readonly="running"
            @open="openUrl"
        />
        <ArtefactLink v-for="artefact in draft.artefacts" :key="artefact.id" :artefact="artefact">
            <IconButton
                icon="close"
                :title="`Remove ${artefact.label}`"
                :disabled="running"
                @click="removeArtefact(artefact.id)"
            />
        </ArtefactLink>
        <ErrorMessage :message="error" />
        <div class="buttons">
            <button type="submit" :disabled="running" title="Ctrl+Enter">{{ submitText }}</button>
            <button type="button" class="secondary" :disabled="running" @click="emit('cancel')">Cancel</button>
            <AddArtefactButton
                v-if="withArtefacts"
                :existing="draft.artefacts"
                :disabled="running"
                @add="draft.artefacts.push($event)"
            />
        </div>
    </form>
</template>
<script setup lang="ts">
import { useTemplateRef } from "vue";
import ErrorMessage from "../ui/ErrorMessage.vue";
import IconButton from "../ui/IconButton.vue";
import MarkdownEditor from "../ui/MarkdownEditor.vue";
import { useAction } from "../ui/useAction";
import AddArtefactButton from "./AddArtefactButton.vue";
import ArtefactLink from "./ArtefactLink.vue";
import { useIssue } from "./issueContext";
import type { Draft } from "./viewState";

const props = defineProps<{
    submitText: string;
    placeholder: string;
    withArtefacts: boolean;
    submit: () => Promise<void>;
}>();
const emit = defineEmits<{ cancel: [] }>();
const draft = defineModel<Draft>({ required: true });

const { resolveImage, openUrl } = useIssue();
const { run, running, error } = useAction();
const editor = useTemplateRef("editor");

defineExpose({ focus: () => editor.value?.focus() });

async function send(): Promise<void> {
    if (!running.value) {
        await run(props.submit);
    }
}

function onKeydown(event: KeyboardEvent): void {
    if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
        event.preventDefault();
        void send();
    }
}

function removeArtefact(id: string): void {
    draft.value.artefacts = draft.value.artefacts.filter((artefact) => artefact.id !== id);
}
</script>
<style scoped>
.comment-editor {
    display: flex;
    flex-direction: column;
    gap: 4px;
}

.buttons {
    display: flex;
    align-items: center;
    gap: 4px;
}
</style>
