<template>
    <div class="markdown-editor">
        <div class="toolbar">
            <template v-if="!preview">
                <IconButton
                    v-for="formatting in formattings"
                    :key="formatting.icon"
                    :icon="formatting.icon"
                    :title="formatting.title"
                    :disabled="readonly"
                    @mousedown.prevent
                    @click="apply(formatting)"
                />
            </template>
            <IconButton
                class="preview-toggle"
                icon="open-preview"
                :title="preview ? 'Edit' : 'Preview'"
                :aria-pressed="preview"
                @click="togglePreview"
            />
        </div>
        <div v-if="preview" class="preview">
            <Markdown v-if="text.trim()" :source="text" :resolve-image="resolveImage" @open="emit('open', $event)" />
            <span v-else class="muted">Nothing to preview</span>
        </div>
        <textarea
            v-else
            ref="textarea"
            v-model="text"
            :placeholder="placeholder"
            :aria-label="placeholder"
            :readonly="readonly"
            rows="5"
        ></textarea>
    </div>
</template>
<script setup lang="ts">
import { nextTick, ref, useTemplateRef } from "vue";
import IconButton from "./IconButton.vue";
import Markdown from "./Markdown.vue";
import { format, formattings } from "./markdownFormatting";
import type { Formatting } from "./markdownFormatting";
import type { ResolveImage } from "./types";

defineProps<{
    resolveImage?: ResolveImage;
    placeholder?: string;
    /** For example while the text is sent */
    readonly?: boolean;
}>();
const emit = defineEmits<{
    /** A link in the preview was clicked */
    open: [url: string];
}>();
const text = defineModel<string>({ required: true });

const textarea = useTemplateRef("textarea");
const preview = ref(false);

defineExpose({ focus: () => textarea.value?.focus() });

async function togglePreview(): Promise<void> {
    preview.value = !preview.value;
    await nextTick();
    textarea.value?.focus();
}

function apply(formatting: Formatting): void {
    const element = textarea.value!;
    const change = format(text.value, element.selectionStart, element.selectionEnd, formatting);
    element.focus();
    element.setSelectionRange(change.start, change.end);
    // deprecated, but the only way that keeps the undo history
    document.execCommand("insertText", false, change.replacement);
    element.setSelectionRange(...change.selection);
}
</script>
<style scoped>
.markdown-editor {
    border: 1px solid var(--vscode-input-border, var(--vscode-widget-border, transparent));
    border-radius: 2px;
    background: var(--vscode-input-background);
}

.markdown-editor:has(textarea:focus) {
    border-color: var(--vscode-focusBorder);
}

.toolbar {
    display: flex;
    flex-wrap: wrap;
    padding: 2px;
}

.preview-toggle {
    margin-inline-start: auto;
}

textarea {
    display: block;
    min-height: 90px;
    max-height: 60vh;
    border: 0;
    background: none;
    field-sizing: content;
    resize: vertical;
}

.preview {
    min-height: 90px;
    padding: 4px 6px;
}
</style>
