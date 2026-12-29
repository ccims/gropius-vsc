<template>
    <div class="issue">
        <IssueHeader class="header" />
        <DescriptionSection class="description" />
        <div class="details">
            <LabelsSection />
            <AssignmentsSection />
            <FieldsSection v-if="issue.fields.length > 0" />
            <AffectedSection />
            <RelationsSection />
            <ArtefactsSection />
        </div>
        <Discussion class="discussion" :history="history" />
    </div>
</template>
<script setup lang="ts">
import { toRef } from "vue";
import type { HistoryItem, IssueApi, IssueDetails } from "../../shared/issueApi";
import AffectedSection from "./AffectedSection.vue";
import ArtefactsSection from "./ArtefactsSection.vue";
import AssignmentsSection from "./AssignmentsSection.vue";
import DescriptionSection from "./DescriptionSection.vue";
import Discussion from "./Discussion.vue";
import FieldsSection from "./FieldsSection.vue";
import IssueHeader from "./IssueHeader.vue";
import LabelsSection from "./LabelsSection.vue";
import RelationsSection from "./RelationsSection.vue";
import { cachedImages } from "./cachedImages";
import { provideIssue } from "./issueContext";
import type { IssueContext } from "./issueContext";
import type { ViewState } from "./viewState";

const props = defineProps<{
    issue: IssueDetails;
    history: HistoryItem[];
    change: IssueContext["change"];
    api: IssueApi;
    viewState: ViewState;
}>();

const { api, change, viewState } = props;

provideIssue({
    issue: toRef(() => props.issue),
    api,
    viewState,
    resolveImage: cachedImages((id) => api.image(id)),
    openUrl: (url) => void api.openUrl(url),
    change
});
</script>
<style scoped>
.issue {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    padding-block: 8px 16px;
}

@media (min-width: 640px) {
    .issue {
        grid-template: "header header" auto "description details" auto "discussion details" 1fr / minmax(0, 1fr) clamp(
                240px,
                36%,
                380px
            );
        column-gap: 12px;
    }

    .header {
        grid-area: header;
    }

    .description {
        grid-area: description;
    }

    .details {
        grid-area: details;
    }

    .discussion {
        grid-area: discussion;
    }
}
</style>
