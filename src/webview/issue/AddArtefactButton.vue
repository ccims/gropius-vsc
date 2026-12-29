<template>
    <AddButton
        title="Add an existing artefact"
        placeholder="Search artefacts by file"
        :search="(query) => api.searchArtefacts(issue.id, query)"
        :existing="existing"
        :disabled="disabled"
        @add="emit('add', $event)"
    >
        <template #item="{ item }">
            <span class="ellipsis" :title="item.file">{{ item.label }}</span>
        </template>
    </AddButton>
</template>
<script setup lang="ts">
import type { Artefact } from "../../shared/issueApi";
import AddButton from "./AddButton.vue";
import { useIssue } from "./issueContext";

/** Finds the artefacts of the components and projects the issue is on */
defineProps<{ existing: Artefact[]; disabled?: boolean }>();
const emit = defineEmits<{ add: [artefact: Artefact] }>();
const { issue, api } = useIssue();
</script>
