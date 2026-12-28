<template>
    <header class="issue-header">
        <form v-if="draft" class="title-form" @submit.prevent="save" @keydown.esc.prevent="draft = undefined">
            <input ref="input" v-model="draft.text" type="text" aria-label="Title" required />
            <button type="submit" :disabled="running || !draft.text.trim()">Save</button>
            <button type="button" class="secondary" @click="draft = undefined">Cancel</button>
        </form>
        <div v-else class="title">
            <IssueIcon :issue="issue" />
            <h1>{{ issue.title }}</h1>
            <IconButton v-if="issue.canManage" icon="edit" title="Edit title" @click="edit" />
        </div>
        <ErrorMessage :message="error" />
        <div class="pickers">
            <OptionSelect
                label="State"
                :model-value="issue.stateId"
                :options="issue.options.states"
                :editable="issue.canManage"
                :change="(id) => change((issueId) => api.setState(issueId, id!))"
            />
            <OptionSelect
                label="Type"
                :model-value="issue.typeId"
                :options="issue.options.types"
                :editable="issue.canManage"
                :change="(id) => change((issueId) => api.setType(issueId, id!))"
            />
            <OptionSelect
                v-if="issue.options.priorities.length > 0"
                label="Priority"
                empty-text="No priority"
                :model-value="issue.priorityId"
                :options="issue.options.priorities"
                :editable="issue.canManage"
                :change="(id) => change((issueId) => api.setPriority(issueId, id))"
            />
        </div>
        <div class="muted info">
            <UserChip :user="issue.createdBy" title="Created by" />
            <span>created <TimeText :date="issue.createdAt" /></span>
            <span v-if="issue.lastUpdatedAt !== issue.createdAt">
                · updated <TimeText :date="issue.lastUpdatedAt" />
            </span>
            <SyncMark :source="issue.importedFrom" />
        </div>
        <div class="muted info">
            <span class="codicon codicon-package" aria-hidden="true"></span>
            <span title="The components and projects the issue is on">{{ trackables }}</span>
        </div>
    </header>
</template>
<script setup lang="ts">
import { computed, nextTick, useTemplateRef } from "vue";
import ErrorMessage from "../ui/ErrorMessage.vue";
import IconButton from "../ui/IconButton.vue";
import IssueIcon from "../ui/IssueIcon.vue";
import UserChip from "../ui/UserChip.vue";
import { useAction } from "../ui/useAction";
import OptionSelect from "./OptionSelect.vue";
import SyncMark from "./SyncMark.vue";
import TimeText from "./TimeText.vue";
import { useIssue } from "./issueContext";
import { draftKeys, useDraft } from "./viewState";

const { issue, api, change, viewState } = useIssue();
const { run, running, error } = useAction();
const input = useTemplateRef("input");

const draft = useDraft(viewState, () => draftKeys.title(issue.value.id));
const trackables = computed(() => issue.value.trackables.map(({ name }) => name).join(", "));

async function edit(): Promise<void> {
    draft.value = { text: issue.value.title, base: issue.value.title, artefacts: [] };
    await nextTick();
    input.value?.select();
}

async function save(): Promise<void> {
    const title = draft.value!.text.trim();
    if (title === issue.value.title || (await run(() => change((issueId) => api.setTitle(issueId, title))))) {
        draft.value = undefined;
    }
}
</script>
<style scoped>
.issue-header {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 0 8px 8px 8px;
}

.title {
    display: flex;
    align-items: start;
    gap: 6px;
}

h1 {
    flex: 1;
    min-width: 0;
    margin: 0;
    font-size: 1.2em;
    font-weight: 600;
    line-height: 20px;
}

.title-form {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
}

.title-form input {
    flex: 1 1 200px;
}

.pickers {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
}

.info {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 2px 4px;
}

.info .codicon {
    font-size: 14px;
}
</style>
