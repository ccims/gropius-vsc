<template>
    <Section v-model:open="open" :title="title" :count="count">
        <template #actions><slot name="actions"></slot></template>
        <slot></slot>
    </Section>
</template>
<script setup lang="ts">
import { computed } from "vue";
import Section from "../ui/Section.vue";
import { useIssue } from "./issueContext";

/** A section that stays open or closed for all issues */
const props = defineProps<{ id: string; title: string; count?: number }>();
const { viewState } = useIssue();

const open = computed({
    get: () => !viewState.closedSections.includes(props.id),
    set(open) {
        const others = viewState.closedSections.filter((id) => id !== props.id);
        viewState.closedSections = open ? others : [...others, props.id];
    }
});
</script>
