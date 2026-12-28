<template>
    <DetailsSection id="labels" title="Labels" :count="issue.labels.length">
        <template v-if="issue.canManage" #actions>
            <IconButton
                v-if="issue.canCreateLabelsOn.length > 0"
                icon="tag"
                title="Create a label"
                :aria-expanded="creating"
                @click="creating = !creating"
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
        <NewLabelForm v-if="creating" @close="creating = false" />
        <ErrorMessage :message="error" />
        <div class="chips">
            <LabelChip v-for="label in issue.labels" :key="label.id" :label="label">
                <button
                    v-if="issue.canManage"
                    type="button"
                    class="plain codicon codicon-close"
                    :title="`Remove the label ${label.name}`"
                    :aria-label="`Remove the label ${label.name}`"
                    :disabled="running"
                    @click="run(() => change((issueId) => api.removeLabel(issueId, label.id)))"
                ></button>
            </LabelChip>
        </div>
    </DetailsSection>
</template>
<script setup lang="ts">
import { ref } from "vue";
import ErrorMessage from "../ui/ErrorMessage.vue";
import IconButton from "../ui/IconButton.vue";
import LabelChip from "../ui/LabelChip.vue";
import { useAction } from "../ui/useAction";
import AddButton from "./AddButton.vue";
import DetailsSection from "./DetailsSection.vue";
import NewLabelForm from "./NewLabelForm.vue";
import { useIssue } from "./issueContext";

const { issue, api, change } = useIssue();
const { run, running, error } = useAction();
const creating = ref(false);
</script>
<style scoped>
.chips {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
}

.chips .codicon {
    font-size: 12px;
}
</style>
