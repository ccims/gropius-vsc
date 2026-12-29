<template>
    <form class="new-label" @submit.prevent="create" @keydown.esc.prevent="emit('close')">
        <div class="name">
            <input v-model="draft.color" type="color" aria-label="Color" title="Color" />
            <input
                ref="input"
                v-model="draft.name"
                type="text"
                placeholder="Name"
                aria-label="Name"
                required
                :readonly="running"
            />
        </div>
        <input
            v-model="draft.description"
            type="text"
            placeholder="Description"
            aria-label="Description"
            :readonly="running"
        />
        <select
            v-if="issue.canCreateLabelsOn.length > 1"
            v-model="draft.trackableId"
            aria-label="Create it on"
            title="The component or project the label belongs to"
        >
            <option v-for="{ id, name: trackable } in issue.canCreateLabelsOn" :key="id" :value="id">
                {{ trackable }}
            </option>
        </select>
        <ErrorMessage :message="error" />
        <div class="buttons">
            <button type="submit" :disabled="running || !draft.name.trim()">Create</button>
            <button type="button" class="secondary" @click="emit('close')">Cancel</button>
        </div>
    </form>
</template>
<script setup lang="ts">
import { onMounted, useTemplateRef } from "vue";
import ErrorMessage from "../ui/ErrorMessage.vue";
import { useAction } from "../ui/useAction";
import { useIssue } from "./issueContext";
import type { LabelDraft } from "./viewState";

const draft = defineModel<LabelDraft>({ required: true });
const emit = defineEmits<{ close: [] }>();
const { issue, api, change } = useIssue();
const { run, running, error } = useAction();

const input = useTemplateRef("input");

onMounted(() => input.value?.focus());

async function create(): Promise<void> {
    const { name, description, color, trackableId } = draft.value;
    const label = { name: name.trim(), description: description.trim(), color };
    if (await run(() => change((issueId) => api.createLabel(issueId, trackableId, label)))) {
        emit("close");
    }
}
</script>
<style scoped>
.new-label {
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin-bottom: 8px;
}

.name,
.buttons {
    display: flex;
    gap: 4px;
}

.name input[type="color"] {
    flex: none;
    width: 30px;
    padding: 2px;
}
</style>
