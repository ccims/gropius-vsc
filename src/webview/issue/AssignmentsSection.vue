<template>
    <DetailsSection id="assignments" title="Assignments" :count="issue.assignments.length">
        <template v-if="issue.canManage" #actions>
            <IconButton
                v-if="!issue.assignedToMe"
                icon="person-add"
                title="Assign me"
                :disabled="running"
                @click="run(() => change((issueId) => api.assignMe(issueId, null)))"
            />
            <IconButton icon="add" title="Assign a user" :aria-expanded="adding" @click="adding = !adding" />
        </template>
        <AddWithType
            v-if="adding"
            :types="issue.options.assignmentTypes"
            type-label="Assignment type"
            placeholder="Search users"
            :search="(query) => api.searchUsers(issue.id, query)"
            @add="assign"
        >
            <template #item="{ item }"><UserChip :user="item" /></template>
        </AddWithType>
        <ErrorMessage :message="error" />
        <ul>
            <ItemRow
                v-for="assignment in issue.assignments"
                :key="assignment.id"
                :remove-title="issue.canManage ? `Remove the assignment of ${assignment.user.displayName}` : undefined"
                :disabled="running"
                @remove="keepFocus(() => run(() => change((issueId) => api.removeAssignment(issueId, assignment.id))))"
            >
                <UserChip :user="assignment.user" />
                <OptionSelect
                    v-if="issue.options.assignmentTypes.length > 0"
                    label="Assignment type"
                    empty-text="No type"
                    :model-value="assignment.typeId"
                    :options="issue.options.assignmentTypes"
                    :editable="issue.canManage"
                    :change="(id) => change((issueId) => api.setAssignmentType(issueId, assignment.id, id))"
                />
            </ItemRow>
        </ul>
    </DetailsSection>
</template>
<script setup lang="ts">
import { ref } from "vue";
import type { User } from "../../shared/issueApi";
import ErrorMessage from "../ui/ErrorMessage.vue";
import IconButton from "../ui/IconButton.vue";
import UserChip from "../ui/UserChip.vue";
import { useAction } from "../ui/useAction";
import AddWithType from "./AddWithType.vue";
import DetailsSection from "./DetailsSection.vue";
import ItemRow from "./ItemRow.vue";
import OptionSelect from "./OptionSelect.vue";
import { useIssue } from "./issueContext";
import { keepFocus } from "./keepFocus";

const { issue, api, change } = useIssue();
const { run, running, error } = useAction();
const adding = ref(false);

async function assign(user: User, typeId: string | null): Promise<void> {
    if (await run(() => change((issueId) => api.assign(issueId, user.id, typeId)))) {
        adding.value = false;
    }
}
</script>
<style scoped>
ul {
    margin: 0;
    padding: 0;
}
</style>
