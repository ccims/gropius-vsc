<template>
    <NewIssueForm v-if="saved.draft" :key="saved.draft.scope.componentId" v-model="saved.draft" @close="closeDraft" />
    <div v-show="!saved.draft" class="view">
        <template v-if="scope">
            <ScopeBar :scope="scope" :total="total" />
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
            <div v-else-if="loaded && !error" class="empty">
                <span class="muted">{{ emptyText }}</span>
                <button v-if="isFiltered" type="button" class="secondary" @click="showAll">Clear Filter</button>
                <button v-if="scope.version" type="button" class="secondary" @click="showAllVersions">
                    Show All Versions
                </button>
                <button v-if="!isFiltered && !scope.version" type="button" @click="startDraft(scope)">New Issue</button>
            </div>
        </template>
        <ChooseComponent v-else-if="isLoaded" />
    </div>
</template>
<script setup lang="ts">
import { computed, onMounted, ref, useTemplateRef, watch } from "vue";
import type { Shown } from "../../shared/issueListApi";
import type { IssueScope } from "../../shared/issueScope";
import ErrorMessage from "../ui/ErrorMessage.vue";
import ChooseComponent from "./ChooseComponent.vue";
import { client } from "./client";
import FilterBar from "./FilterBar.vue";
import { generalOptions } from "./filterSelection";
import IssueList from "./IssueList.vue";
import NewIssueForm from "./NewIssueForm.vue";
import { saved } from "./savedState";
import ScopeBar from "./ScopeBar.vue";
import { useIssueList } from "./useIssueList";

const isLoaded = ref(false);
const scope = ref<IssueScope>();
const currentIssueId = ref<string>();
const list = useTemplateRef("list");

const { search, issues, total, loaded, loading, error, generation, reload, loadMore } = useIssueList(() => scope.value);

const isFiltered = computed(() => search.value.trim() !== "" || saved.filter.length > 0);
const emptyText = computed(() => {
    const where = scope.value?.version ? `affect version ${scope.value.version.version}` : "exist";
    return isFiltered.value ? `No matching issues ${where}.` : `No issues ${where} yet.`;
});

function show(shown: Shown): void {
    if (shown.scope && shown.scope.componentId !== saved.componentId) {
        saved.componentId = shown.scope.componentId;
        saved.filter = generalOptions(saved.filter);
        search.value = "";
    }
    scope.value = shown.scope;
    currentIssueId.value = shown.currentIssueId;
    isLoaded.value = true;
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

function showAllVersions(): void {
    const { componentId, componentName } = scope.value!;
    void client.api.setScope({ componentId, componentName });
}

watch(generation, () => list.value?.scrollToTop());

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
