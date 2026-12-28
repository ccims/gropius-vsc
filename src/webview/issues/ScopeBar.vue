<template>
    <div class="scope-bar">
        <SearchSelect :search="searchComponents" placeholder="Component" @select="selectComponent">
            <template #trigger="{ open, isOpen }">
                <button
                    v-if="scope"
                    type="button"
                    class="plain part component"
                    title="Show another component"
                    :aria-expanded="isOpen"
                    @click="open"
                >
                    <span class="ellipsis">{{ scope.componentName }}</span>
                    <span class="codicon codicon-chevron-down" aria-hidden="true"></span>
                </button>
                <button v-else type="button" class="choose" @click="open">Choose a Component</button>
            </template>
            <template #item="{ item }">
                <span class="ellipsis">{{ item.name }}</span>
                <span v-if="item.id === scope?.componentId" class="codicon codicon-check selected"></span>
            </template>
        </SearchSelect>
        <template v-if="scope">
            <SearchSelect :search="searchVersions" placeholder="Version" @select="selectVersion">
                <template #trigger="{ open, isOpen }">
                    <button
                        type="button"
                        class="plain part version"
                        :class="{ muted: !scope.version }"
                        title="Only show issues that affect a version"
                        :aria-expanded="isOpen"
                        @click="open"
                    >
                        <span class="ellipsis">{{ scope.version?.version ?? "All versions" }}</span>
                        <span class="codicon codicon-chevron-down" aria-hidden="true"></span>
                    </button>
                </template>
                <template #item="{ item }">
                    <span class="ellipsis">{{ item.name }}</span>
                    <span v-if="item.id === (scope.version?.id ?? '')" class="codicon codicon-check selected"></span>
                </template>
            </SearchSelect>
            <span v-if="total !== undefined" class="count" title="Issues that match the filter">{{ total }}</span>
        </template>
    </div>
</template>
<script setup lang="ts">
import type { ComponentOption } from "../../shared/issueListApi";
import type { IssueScope } from "../../shared/issueScope";
import SearchSelect from "../ui/SearchSelect.vue";
import { client } from "./client";

const props = defineProps<{ scope: IssueScope | undefined; total: number | undefined }>();

const matches = (query: string) => (option: ComponentOption) => option.name.toLowerCase().includes(query.toLowerCase());

async function searchComponents(query: string): Promise<ComponentOption[]> {
    return (await client.api.components()).filter(matches(query));
}

async function searchVersions(query: string): Promise<ComponentOption[]> {
    const versions = await client.api.versions(props.scope!.componentId);
    return [{ id: "", name: "All versions" }, ...versions.map(({ id, version }) => ({ id, name: version }))].filter(
        matches(query)
    );
}

function selectComponent({ id, name }: ComponentOption): void {
    void client.api.setScope({ componentId: id, componentName: name });
}

function selectVersion({ id, name }: ComponentOption): void {
    const { componentId, componentName } = props.scope!;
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
    border-radius: 3px;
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

.choose {
    flex: 1;
    margin-top: 4px;
}

.count {
    flex: none;
    min-width: 18px;
    margin-inline-start: auto;
    padding: 0 5px;
    border-radius: 9px;
    background: var(--vscode-badge-background);
    color: var(--vscode-badge-foreground);
    font-size: 11px;
    line-height: 18px;
    text-align: center;
}

.selected {
    margin-inline-start: auto;
}
</style>
