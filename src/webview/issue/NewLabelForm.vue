<template>
    <form class="new-label" @submit.prevent="create" @keydown.esc.prevent="emit('close')">
        <div class="name">
            <input v-model="color" type="color" aria-label="Color" title="Color" />
            <input ref="input" v-model="name" type="text" placeholder="Name" aria-label="Name" required />
        </div>
        <input v-model="description" type="text" placeholder="Description" aria-label="Description" />
        <select
            v-if="issue.canCreateLabelsOn.length > 1"
            v-model="trackableId"
            aria-label="Create it on"
            title="The component or project the label belongs to"
        >
            <option v-for="{ id, name: trackable } in issue.canCreateLabelsOn" :key="id" :value="id">
                {{ trackable }}
            </option>
        </select>
        <ErrorMessage :message="error" />
        <div class="buttons">
            <button type="submit" :disabled="running || !name.trim()">Create</button>
            <button type="button" class="secondary" @click="emit('close')">Cancel</button>
        </div>
    </form>
</template>
<script setup lang="ts">
import { onMounted, ref, useTemplateRef } from "vue";
import ErrorMessage from "../ui/ErrorMessage.vue";
import { useAction } from "../ui/useAction";
import { useIssue } from "./issueContext";

const emit = defineEmits<{ close: [] }>();
const { issue, api, change } = useIssue();
const { run, running, error } = useAction();

const input = useTemplateRef("input");
const name = ref("");
const description = ref("");
const color = ref("#3794ff");
const trackableId = ref(issue.value.canCreateLabelsOn[0].id);

onMounted(() => input.value?.focus());

async function create(): Promise<void> {
    const label = { name: name.value.trim(), description: description.value.trim(), color: color.value };
    if (await run(() => change((issueId) => api.createLabel(issueId, trackableId.value, label)))) {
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
