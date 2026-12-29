<template>
    <button type="button" class="icon-button" :title="title" :aria-label="title" :disabled="disabled">
        <slot><span class="codicon" :class="`codicon-${icon}`" aria-hidden="true"></span></slot>
    </button>
</template>
<script setup lang="ts">
defineProps<{
    /** Name of a codicon, https://microsoft.github.io/vscode-codicons/dist/codicon.html. Not used with a slot. */
    icon?: string;
    title: string;
    disabled?: boolean;
}>();
</script>
<style scoped>
.icon-button {
    flex: none;
    width: 22px;
    height: 22px;
    min-height: 0;
    padding: 0;
    border: 1px solid transparent;
    border-radius: var(--radius-medium);
    background: none;
    color: var(--vscode-icon-foreground);
}

.icon-button:hover:not(:disabled) {
    background: var(--vscode-toolbar-hoverBackground);
}

.icon-button[aria-pressed="true"],
.icon-button[aria-expanded="true"] {
    /* the background alone is not visible in themes with high contrast */
    border-color: var(--vscode-inputOption-activeBorder, transparent);
    background: var(--vscode-inputOption-activeBackground);
    color: var(--vscode-inputOption-activeForeground);
}

.icon-button:focus-visible {
    outline-offset: -1px;
}
</style>
