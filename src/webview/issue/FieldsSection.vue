<template>
    <DetailsSection id="fields" title="Fields">
        <div class="fields">
            <FieldRow v-for="field in issue.fields" :key="field.name" :field="field" />
        </div>
    </DetailsSection>
</template>
<script setup lang="ts">
import DetailsSection from "./DetailsSection.vue";
import FieldRow from "./FieldRow.vue";
import { useIssue } from "./issueContext";

const { issue } = useIssue();
</script>
<style scoped>
.fields {
    display: flex;
    flex-direction: column;
    gap: 4px;
}
</style>
