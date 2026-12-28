<template>
    <span class="artefact">
        <button
            type="button"
            class="plain"
            :title="`Open ${artefact.label}`"
            @click="run(() => api.openArtefact(artefact))"
        >
            <span class="codicon codicon-file-code" aria-hidden="true"></span>
            <!-- the end of the path is the important part -->
            <span class="ellipsis" dir="rtl"
                ><bdi>{{ artefact.label }}</bdi></span
            >
        </button>
        <!-- for example a button to remove it -->
        <slot></slot>
        <ErrorMessage :message="error" />
    </span>
</template>
<script setup lang="ts">
import type { Artefact } from "../../shared/issueApi";
import ErrorMessage from "../ui/ErrorMessage.vue";
import { useAction } from "../ui/useAction";
import { useIssue } from "./issueContext";

defineProps<{ artefact: Artefact }>();
const { api } = useIssue();
const { run, error } = useAction();
</script>
<style scoped>
.artefact {
    display: inline-flex;
    align-items: center;
    flex-wrap: wrap;
    max-width: 100%;
}

button {
    max-width: 100%;
    color: var(--vscode-textLink-foreground);
}

button:hover {
    text-decoration: underline;
}
</style>
