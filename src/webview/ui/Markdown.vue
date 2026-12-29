<template>
    <div ref="container" class="markdown" @click="openLink"></div>
</template>
<script setup lang="ts">
import { onMounted, useTemplateRef, watch } from "vue";
import { renderMarkdown } from "./renderMarkdown";
import type { ResolveImage } from "./types";

const props = defineProps<{ source: string; resolveImage?: ResolveImage }>();
const emit = defineEmits<{
    /** A link was clicked: `https:`, `http:`, `mailto:` or `gropius-attachment:` */
    open: [url: string];
}>();

const container = useTemplateRef("container");
const images = new Map<string, Promise<string | undefined>>();

onMounted(() => watch(() => props.source, render, { immediate: true }));

function render(source: string): void {
    const content = renderMarkdown(source);
    for (const image of content.querySelectorAll<HTMLImageElement>("img[data-attachment]")) {
        void showAttachment(image, image.dataset.attachment!);
    }
    container.value?.replaceChildren(content);
}

async function showAttachment(image: HTMLImageElement, id: string): Promise<void> {
    if (!images.has(id)) {
        images.set(id, props.resolveImage?.(id).catch(() => undefined) ?? Promise.resolve(undefined));
    }
    const url = await images.get(id);
    if (url) {
        image.src = url;
    } else {
        image.alt ||= "Image";
        image.title = "This image is not available";
    }
}

function openLink(event: MouseEvent): void {
    const link = (event.target as Element).closest("a");
    if (!link) {
        return;
    }
    // VS Code itself also listens for clicks on links
    event.preventDefault();
    event.stopPropagation();
    const url = link.getAttribute("href");
    if (url) {
        emit("open", url);
    }
}
</script>
<style scoped>
.markdown {
    line-height: 1.5;
    overflow-wrap: anywhere;
}

/* the content is not part of the template, so it does not have the scope */
.markdown :deep(> :first-child) {
    margin-top: 0;
}

.markdown :deep(> :last-child) {
    margin-bottom: 0;
}

.markdown :deep(:is(p, ul, ol, dl, pre, table, blockquote, details)) {
    margin: 0 0 8px;
}

.markdown :deep(:is(ul, ol)) {
    padding-inline-start: 22px;
}

.markdown :deep(li > :is(ul, ol, p)) {
    margin-bottom: 0;
}

.markdown :deep(:is(h1, h2, h3, h4, h5, h6)) {
    margin: 14px 0 6px;
    font-weight: 600;
    line-height: 1.25;
}

.markdown :deep(h1) {
    font-size: 1.5em;
}

.markdown :deep(h2) {
    font-size: 1.3em;
}

.markdown :deep(h3) {
    font-size: 1.15em;
}

.markdown :deep(:is(h4, h5, h6)) {
    font-size: 1em;
}

.markdown :deep(:is(code, pre, kbd, samp, tt)) {
    font-family: var(--vscode-editor-font-family);
    font-size: var(--vscode-editor-font-size);
}

.markdown :deep(:is(code, kbd)) {
    padding: 1px 3px;
    border-radius: var(--radius-small);
    background: var(--vscode-textCodeBlock-background);
    color: var(--vscode-textPreformat-foreground);
}

.markdown :deep(pre) {
    overflow-x: auto;
    padding: 8px;
    border-radius: var(--radius-medium);
    background: var(--vscode-textCodeBlock-background);
    overflow-wrap: normal;
}

.markdown :deep(pre code) {
    padding: 0;
    background: none;
    color: var(--vscode-editor-foreground);
}

.markdown :deep(blockquote) {
    padding: 2px 10px;
    border-inline-start: 3px solid var(--vscode-textBlockQuote-border);
    background: var(--vscode-textBlockQuote-background);
}

.markdown :deep(table) {
    display: block;
    overflow-x: auto;
    border-collapse: collapse;
    overflow-wrap: normal;
}

.markdown :deep(:is(th, td)) {
    padding: 3px 8px;
    border: 1px solid color-mix(in srgb, currentcolor 25%, transparent);
}

.markdown :deep(hr) {
    height: 1px;
    border: 0;
    background: color-mix(in srgb, currentcolor 25%, transparent);
}

.markdown :deep(img) {
    max-width: 100%;
    height: auto;
}

.markdown :deep(li:has(> input, > p:first-child > input)) {
    margin-inline-start: -20px;
    list-style: none;
}

.markdown :deep(li input) {
    margin-inline-end: 6px;
    opacity: 1;
    vertical-align: -2px;
}
</style>
