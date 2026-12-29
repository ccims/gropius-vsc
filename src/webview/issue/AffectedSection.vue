<template>
    <DetailsSection id="affects" title="Affects" :count="issue.affects.length">
        <template v-if="issue.canManage" #actions>
            <AddButton
                title="Add an affected component, version, project or interface"
                placeholder="Search components, interfaces…"
                :search="(query) => api.searchAffectedEntities(issue.id, query)"
                :existing="issue.affects"
                @add="(entity) => run(() => change((issueId) => api.addAffectedEntity(issueId, entity.id)))"
            >
                <template #item="{ item }"><AffectedEntityName :entity="item" /></template>
            </AddButton>
        </template>
        <ErrorMessage :message="error" />
        <ul>
            <ItemRow
                v-for="entity in issue.affects"
                :key="entity.id"
                :remove-title="issue.canManage ? `Remove ${entity.name}` : undefined"
                :disabled="running"
                @remove="keepFocus(() => run(() => change((issueId) => api.removeAffectedEntity(issueId, entity.id))))"
            >
                <AffectedEntityName :entity="entity" />
            </ItemRow>
        </ul>
    </DetailsSection>
</template>
<script setup lang="ts">
import ErrorMessage from "../ui/ErrorMessage.vue";
import { useAction } from "../ui/useAction";
import AddButton from "./AddButton.vue";
import AffectedEntityName from "./AffectedEntityName.vue";
import DetailsSection from "./DetailsSection.vue";
import ItemRow from "./ItemRow.vue";
import { useIssue } from "./issueContext";
import { keepFocus } from "./keepFocus";

const { issue, api, change } = useIssue();
const { run, running, error } = useAction();
</script>
<style scoped>
ul {
    margin: 0;
    padding: 0;
}
</style>
