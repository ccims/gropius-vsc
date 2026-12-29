<template>
    <DetailsSection id="description" title="Description">
        <template v-if="issue.description.canEdit" #actions>
            <IconButton icon="edit" title="Edit the description" @click="edit" />
        </template>
        <CommentItem ref="item" :comment="issue.description" is-description />
    </DetailsSection>
</template>
<script setup lang="ts">
import { nextTick, useTemplateRef } from "vue";
import IconButton from "../ui/IconButton.vue";
import CommentItem from "./CommentItem.vue";
import DetailsSection from "./DetailsSection.vue";
import { useIssue } from "./issueContext";

const { issue, viewState } = useIssue();
const item = useTemplateRef("item");

async function edit(): Promise<void> {
    viewState.closedSections = viewState.closedSections.filter((id) => id !== "description");
    await nextTick();
    await item.value?.edit();
}
</script>
