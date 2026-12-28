<template>
    <div v-if="message" class="error-message" role="alert">
        <span class="codicon codicon-error" aria-hidden="true"></span>
        <span class="text">{{ message }}</span>
        <!-- for example a button to try it again -->
        <slot></slot>
    </div>
</template>
<script setup lang="ts">
defineProps<{ message: string | undefined }>();
</script>
<style scoped>
.error-message {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 4px 6px;
    padding: 4px 8px;
    border: 1px solid var(--vscode-inputValidation-errorBorder);
    border-radius: var(--radius-small);
    background: var(--vscode-inputValidation-errorBackground);
    color: var(--vscode-inputValidation-errorForeground, var(--vscode-foreground));
}

.text {
    flex: 1;
    min-width: 0;
    overflow-wrap: anywhere;
}
</style>
