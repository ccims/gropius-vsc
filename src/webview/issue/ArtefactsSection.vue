<template>
    <DetailsSection id="artefacts" title="Artefacts" :count="issue.artefacts.length">
        <template v-if="issue.canManage" #actions>
            <IconButton
                icon="new-file"
                title="Create an artefact from the selection in the editor"
                @click="run(() => api.createArtefact())"
            />
            <AddArtefactButton
                :existing="issue.artefacts"
                @add="(artefact) => run(() => change((issueId) => api.addArtefact(issueId, artefact.id)))"
            />
        </template>
        <ErrorMessage :message="error" />
        <ul>
            <ItemRow
                v-for="artefact in issue.artefacts"
                :key="artefact.id"
                :remove-title="issue.canManage ? `Remove ${artefact.label} from the issue` : undefined"
                :disabled="running"
                @remove="keepFocus(() => run(() => change((issueId) => api.removeArtefact(issueId, artefact.id))))"
            >
                <ArtefactLink :artefact="artefact" />
            </ItemRow>
        </ul>
    </DetailsSection>
</template>
<script setup lang="ts">
import ErrorMessage from "../ui/ErrorMessage.vue";
import IconButton from "../ui/IconButton.vue";
import { useAction } from "../ui/useAction";
import AddArtefactButton from "./AddArtefactButton.vue";
import ArtefactLink from "./ArtefactLink.vue";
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
