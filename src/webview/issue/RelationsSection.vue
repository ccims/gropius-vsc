<template>
    <DetailsSection id="relations" title="Relations" :count="relations.length">
        <template v-if="issue.canManage" #actions>
            <IconButton icon="add" title="Relate to another issue" :aria-expanded="adding" @click="adding = !adding" />
        </template>
        <AddWithType
            v-if="adding"
            :types="issue.options.relationTypes"
            type-label="Relation type"
            placeholder="Search issues"
            :search="(query) => api.searchIssues(issue.id, query)"
            @add="add"
        >
            <template #item="{ item }"><RelatedIssueName :issue="item" /></template>
        </AddWithType>
        <ErrorMessage :message="error" />
        <ul>
            <ItemRow
                v-for="{ relation, outgoing } in relations"
                :key="relation.id"
                :remove-title="relation.canManage ? 'Remove the relation' : undefined"
                :disabled="running"
                @remove="
                    keepFocus(() => run(() => change((issueId) => api.removeRelation(issueId, reference(relation)))))
                "
            >
                <span
                    class="codicon"
                    :class="outgoing ? 'codicon-arrow-right' : 'codicon-arrow-left'"
                    role="img"
                    :title="outgoing ? 'From this issue' : 'From the other issue'"
                    :aria-label="outgoing ? 'From this issue' : 'From the other issue'"
                ></span>
                <OptionSelect
                    label="Relation type"
                    empty-text="No type"
                    :model-value="relation.type?.id ?? null"
                    :options="relation.types"
                    :editable="relation.canManage"
                    :change="(id) => change((issueId) => api.setRelationType(issueId, reference(relation), id))"
                />
                <button
                    v-if="relation.issue"
                    type="button"
                    class="plain issue-link"
                    @click="run(() => api.openIssue(relation.issue!.id))"
                >
                    <RelatedIssueName :issue="relation.issue" />
                </button>
                <span v-else class="muted">An issue you may not see</span>
            </ItemRow>
        </ul>
    </DetailsSection>
</template>
<script setup lang="ts">
import { computed, ref } from "vue";
import type { RelatedIssue, Relation, RelationRef } from "../../shared/issueApi";
import ErrorMessage from "../ui/ErrorMessage.vue";
import IconButton from "../ui/IconButton.vue";
import { useAction } from "../ui/useAction";
import AddWithType from "./AddWithType.vue";
import DetailsSection from "./DetailsSection.vue";
import ItemRow from "./ItemRow.vue";
import OptionSelect from "./OptionSelect.vue";
import RelatedIssueName from "./RelatedIssueName.vue";
import { useIssue } from "./issueContext";
import { keepFocus } from "./keepFocus";

const { issue, api, change } = useIssue();
const { run, running, error } = useAction();
const adding = ref(false);

const relations = computed(() => [
    ...issue.value.outgoing.map((relation) => ({ relation, outgoing: true })),
    ...issue.value.incoming.map((relation) => ({ relation, outgoing: false }))
]);

function reference({ id, issue }: Relation): RelationRef {
    return { id, otherIssueId: issue?.id };
}

async function add(related: RelatedIssue, typeId: string | null): Promise<void> {
    if (await run(() => change((issueId) => api.addRelation(issueId, related.id, typeId)))) {
        adding.value = false;
    }
}
</script>
<style scoped>
ul {
    margin: 0;
    padding: 0;
}

.issue-link {
    max-width: 100%;
}

.issue-link:hover {
    text-decoration: underline;
}
</style>
