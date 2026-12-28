<template>
    <NewIssueForm v-if="saved.draft" :key="saved.draft.scope.componentId" v-model="saved.draft" @close="closeDraft" />
    <div v-show="!saved.draft" class="view">
        <ScopeBar :scope="scope" :total="total" />
        <template v-if="scope">
            <FilterBar v-model:search="search" :component-id="scope.componentId" />
            <div class="progress" :class="{ active: loading }"></div>
            <ErrorMessage class="error" :message="error">
                <button type="button" class="secondary" @click="reload">Try Again</button>
            </ErrorMessage>
            <IssueList
                v-if="issues.length > 0"
                ref="list"
                :issues="issues"
                :component-id="scope.componentId"
                :current-issue-id="currentIssueId"
                @end-reached="loadMore"
            />
            <div v-else-if="loaded && !error" class="empty muted">
                <template v-if="search.trim() || saved.filter.length > 0">
                    <span>No issues match the search and the filter.</span>
                    <button type="button" class="secondary" @click="showAll">Show All</button>
                </template>
                <template v-else>
                    <span>There are no issues yet.</span>
                    <button type="button" @click="startDraft(scope)">New Issue</button>
                </template>
            </div>
        </template>
    </div>
</template>
<script setup lang="ts">
import { nextTick, onMounted, ref, useTemplateRef, watch } from "vue";
import type { Shown } from "../../shared/issueListApi";
import type { IssueScope } from "../../shared/issueScope";
import ErrorMessage from "../ui/ErrorMessage.vue";
import { client } from "./client";
import FilterBar from "./FilterBar.vue";
import { generalOptions } from "./filterSelection";
import IssueList from "./IssueList.vue";
import NewIssueForm from "./NewIssueForm.vue";
import { saved } from "./savedState";
import ScopeBar from "./ScopeBar.vue";
import { useIssueList } from "./useIssueList";

const scope = ref<IssueScope>();
const currentIssueId = ref<string>();
const list = useTemplateRef("list");

const { search, issues, total, loaded, loading, error, generation, reload, loadMore } = useIssueList(() => scope.value);

function show(shown: Shown): void {
    if (shown.scope && shown.scope.componentId !== saved.componentId) {
        saved.componentId = shown.scope.componentId;
        saved.filter = generalOptions(saved.filter);
        search.value = "";
    }
    scope.value = shown.scope;
    currentIssueId.value = shown.currentIssueId;
}

function startDraft(draftScope: IssueScope): void {
    // what the user already entered is only lost by cancelling it
    saved.draft ??= {
        scope: draftScope,
        title: "",
        body: "",
        templateId: "",
        typeId: "",
        stateId: "",
        fields: {},
        labels: [],
        versionId: draftScope.version?.id ?? ""
    };
}

function closeDraft(): void {
    saved.draft = undefined;
}

function showAll(): void {
    search.value = "";
    saved.filter = [];
}

watch(generation, async () => {
    await nextTick();
    list.value?.scrollToTop();
});

client.on("shown", show);
client.on("newIssue", startDraft);
client.on("issueChanged", () => void reload());

onMounted(async () => {
    show(await client.api.shown());
    client.ready();
});
</script>
<style scoped>
.view {
    display: flex;
    flex-direction: column;
    height: 100vh;
}

.progress {
    flex: none;
    height: 2px;
    overflow: hidden;
}

.progress.active::before {
    display: block;
    width: 30%;
    height: 100%;
    background: var(--vscode-progressBar-background);
    animation: progress 1.5s linear infinite;
    content: "";
}

@keyframes progress {
    from {
        transform: translateX(-100%);
    }

    to {
        transform: translateX(340%);
    }
}

.error {
    margin: 4px 8px;
}

.empty {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 8px;
    padding: 16px 12px;
    text-align: center;
}
</style>
