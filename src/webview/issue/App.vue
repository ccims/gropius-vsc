<template>
    <main :aria-busy="loading">
        <div v-if="loading" class="progress" aria-hidden="true"></div>
        <ErrorMessage :message="error" class="error">
            <button type="button" class="secondary" @click="store.reload()">Try Again</button>
        </ErrorMessage>
        <!-- another issue starts with new components -->
        <IssueView v-if="issue" :key="issue.id" :issue="issue" :history="history" v-bind="{ store, api, viewState }" />
        <p v-else-if="missing" class="muted empty">This issue does not exist any more, or you may not see it.</p>
        <p v-else-if="!issueId && !loading" class="muted empty">Select an issue in the list to see it here.</p>
    </main>
</template>
<script setup lang="ts">
import type { IssueApi, IssueEvents } from "../../shared/issueApi";
import { connect } from "../extensionClient";
import ErrorMessage from "../ui/ErrorMessage.vue";
import IssueView from "./IssueView.vue";
import { useIssueStore } from "./issueStore";
import { useViewState } from "./viewState";

const client = connect<IssueApi, IssueEvents>();
const { api } = client;
const viewState = useViewState(client.state);
const store = useIssueStore(client, viewState);
const { issueId, issue, history, missing, loading, error } = store;
</script>
<style scoped>
.empty {
    margin: 0;
    padding: 12px 20px;
}

.error {
    margin: 8px;
}

.progress {
    position: fixed;
    z-index: 10;
    inset: 0 0 auto;
    height: 2px;
    background: var(--vscode-progressBar-background);
    /* most answers are faster */
    animation: appear 0.3s 0.4s both;
}

@keyframes appear {
    from {
        opacity: 0;
    }
}
</style>
