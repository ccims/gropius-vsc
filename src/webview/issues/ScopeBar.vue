<template>
    <div class="scope-bar">
        <ComponentSelect v-slot="{ open, isOpen }" :current-id="scope.componentId">
            <button
                type="button"
                class="plain part component"
                title="Show another component"
                :aria-expanded="isOpen"
                @click="open"
            >
                <span class="ellipsis">{{ scope.componentName }}</span>
                <span class="codicon codicon-chevron-down" aria-hidden="true"></span>
            </button>
        </ComponentSelect>
        <SearchSelect :search="versions.search" placeholder="Version" @open="versions.reset" @select="selectVersion">
            <template #trigger="{ open, isOpen }">
                <button
                    type="button"
                    class="plain part version"
                    :class="{ muted: !scope.version }"
                    title="Only show issues that affect a version"
                    :aria-expanded="isOpen"
                    @click="open"
                >
                    <span class="ellipsis">{{ scope.version?.version ?? allVersions.name }}</span>
                    <span class="codicon codicon-chevron-down" aria-hidden="true"></span>
                </button>
            </template>
            <template #item="{ item }">
                <span class="ellipsis">{{ item.name }}</span>
                <span
                    v-if="item.id === (scope.version?.id ?? allVersions.id)"
                    class="codicon codicon-check selected"
                ></span>
            </template>
        </SearchSelect>
        <span v-if="total !== undefined" class="count" title="Issues that match the filter">{{ total }}</span>
    </div>
</template>
<script setup lang="ts">
import type { ComponentOption } from "../../shared/issueListApi";
import type { IssueScope } from "../../shared/issueScope";
import { localSearch } from "../ui/localSearch";
import SearchSelect from "../ui/SearchSelect.vue";
import { client } from "./client";
import ComponentSelect from "./ComponentSelect.vue";
import { byName } from "./filterSelection";

const props = defineProps<{ scope: IssueScope; total: number | undefined }>();

const allVersions = { id: "", name: "All versions" };

const versions = localSearch(async (): Promise<ComponentOption[]> => {
    const found = await client.api.versions(props.scope.componentId);
    return [allVersions, ...found.map(({ id, version }) => ({ id, name: version }))];
}, byName);

function selectVersion({ id, name }: ComponentOption): void {
    const { componentId, componentName } = props.scope;
    void client.api.setScope({ componentId, componentName, version: id ? { id, version: name } : undefined });
}
</script>
<style scoped>
.scope-bar {
    display: flex;
    flex: none;
    align-items: center;
    gap: 4px;
    padding: 4px 8px 0;
}

.part {
    flex: 0 1 auto;
    gap: 2px;
    min-width: 0;
    height: 22px;
    padding: 0 2px 0 4px;
    border-radius: var(--radius-small);
}

.part:hover:not(:disabled) {
    background: var(--vscode-toolbar-hoverBackground);
}

.part .codicon {
    flex: none;
    font-size: 12px;
}

.component {
    font-weight: 600;
}

.version {
    flex-shrink: 2;
}

.count {
    flex: none;
    min-width: 18px;
    margin-inline-start: auto;
    padding: 0 5px;
    border-radius: var(--radius-circle);
    background: var(--vscode-badge-background);
    color: var(--vscode-badge-foreground);
    font-size: var(--font-size-small);
    line-height: 18px;
    text-align: center;
}

.selected {
    margin-inline-start: auto;
}
</style>
