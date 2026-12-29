<template>
    <section class="section">
        <header>
            <button type="button" class="plain toggle" :aria-expanded="open" @click="open = !open">
                <span
                    class="codicon"
                    :class="open ? 'codicon-chevron-down' : 'codicon-chevron-right'"
                    aria-hidden="true"
                ></span>
                <span class="title ellipsis">{{ title }}</span>
                <span v-if="count !== undefined" class="count">{{ count }}</span>
            </button>
            <div class="actions"><slot name="actions"></slot></div>
        </header>
        <div v-if="open" class="content"><slot></slot></div>
    </section>
</template>
<script setup lang="ts">
defineProps<{ title: string; count?: number }>();
const open = defineModel<boolean>("open", { default: true });
</script>
<style scoped>
header {
    display: flex;
    align-items: center;
    gap: 4px;
    min-height: 24px;
    padding-inline-end: 8px;
}

.toggle {
    flex: 1;
    justify-content: start;
    min-width: 0;
    height: 24px;
    padding-inline-start: 4px;
    font-size: var(--font-size-label);
    font-weight: 600;
}

.count {
    color: var(--vscode-descriptionForeground);
    font-weight: normal;
}

.actions {
    display: flex;
    gap: 2px;
}

.content {
    padding: 2px 8px 8px 24px;
}
</style>
