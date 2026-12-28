<template>
    <DetailsSection id="labels" title="Labels" :count="issue.labels.length">
        <template v-if="issue.canManage" #actions>
            <IconButton
                v-if="issue.canCreateLabelsOn.length > 0"
                icon="tag"
                title="Create a label"
                :aria-expanded="newLabel !== undefined"
                @click="toggleForm"
            />
            <AddButton
                title="Add a label"
                placeholder="Search labels"
                :search="(query) => api.searchLabels(issue.id, query)"
                :existing="issue.labels"
                @add="(label) => run(() => change((issueId) => api.addLabel(issueId, label.id)))"
            >
                <template #item="{ item }"><LabelChip :label="item" /></template>
            </AddButton>
        </template>
        <NewLabelForm v-if="newLabel" v-model="newLabel" @close="newLabel = undefined" />
        <ErrorMessage :message="error" />
        <div class="chips">
            <LabelChip
                v-for="label in issue.labels"
                :key="label.id"
                :label="label"
                :remove-title="issue.canManage ? `Remove the label ${label.name}` : undefined"
                :disabled="running"
                @remove="keepFocus(() => run(() => change((issueId) => api.removeLabel(issueId, label.id))))"
            />
        </div>
    </DetailsSection>
</template>
<script setup lang="ts">
import ErrorMessage from "../ui/ErrorMessage.vue";
import IconButton from "../ui/IconButton.vue";
import LabelChip from "../ui/LabelChip.vue";
import { useAction } from "../ui/useAction";
import AddButton from "./AddButton.vue";
import DetailsSection from "./DetailsSection.vue";
import NewLabelForm from "./NewLabelForm.vue";
import { useIssue } from "./issueContext";
import { keepFocus } from "./keepFocus";
import { draftKeys, useDraft } from "./viewState";
import type { LabelDraft } from "./viewState";

const { issue, api, change, viewState } = useIssue();
const { run, running, error } = useAction();
const newLabel = useDraft<LabelDraft>(viewState, () => draftKeys.newLabel(issue.value.id));

function toggleForm(): void {
    newLabel.value = newLabel.value
        ? undefined
        : { name: "", description: "", color: "#3794ff", trackableId: issue.value.canCreateLabelsOn[0].id };
}
</script>
<style scoped>
.chips {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
}
</style>
