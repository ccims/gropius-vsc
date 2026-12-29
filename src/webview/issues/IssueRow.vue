<template>
    <div class="issue-row">
        <IssueIcon class="icon" :issue="issue" />
        <div class="content">
            <div class="line">
                <span class="title ellipsis" :title="issue.title">{{ issue.title }}</span>
                <span v-if="users.length > 0" class="users">
                    <UserChip v-for="user in users.slice(0, MAX_USERS)" :key="user.id" :user="user" avatar-only />
                    <span v-if="users.length > MAX_USERS" class="secondary-text">+{{ users.length - MAX_USERS }}</span>
                </span>
            </div>
            <div class="line secondary-text">
                <span class="time" :title="`Updated ${absoluteTime(issue.lastUpdatedAt)}`">{{
                    relativeTime(issue.lastUpdatedAt)
                }}</span>
                <span v-if="issue.priority" class="priority" title="Priority">{{ issue.priority.name }}</span>
                <span class="labels">
                    <LabelChip v-for="label in issue.labels.nodes" :key="label.id" :label="label" />
                </span>
            </div>
        </div>
    </div>
</template>
<script setup lang="ts">
import { computed } from "vue";
import type { IssueListItem } from "../../shared/issueListApi";
import IssueIcon from "../ui/IssueIcon.vue";
import LabelChip from "../ui/LabelChip.vue";
import { absoluteTime, relativeTime } from "../ui/relativeTime";
import UserChip from "../ui/UserChip.vue";

const props = defineProps<{ issue: IssueListItem }>();

const MAX_USERS = 3;

/** Without repetitions, a user can be assigned with several types */
const users = computed(() => [...new Map(props.issue.assignments.nodes.map(({ user }) => [user.id, user])).values()]);
</script>
<style scoped>
.issue-row {
    display: flex;
    align-items: flex-start;
    gap: 4px;
    padding: 4px;
    border-radius: var(--radius-small);
    cursor: pointer;
}

.issue-row:hover {
    background: var(--vscode-list-hoverBackground);
    color: var(--vscode-list-hoverForeground);
}

.issue-row[aria-selected="true"] {
    background: var(--vscode-list-inactiveSelectionBackground);
    color: var(--vscode-list-inactiveSelectionForeground);
    /* themes with high contrast have no background for it */
    outline: 1px dotted var(--vscode-contrastActiveBorder, transparent);
    outline-offset: -1px;
}

.icon {
    margin-top: 1px;
}

.content {
    flex: 1;
    min-width: 0;
}

.line {
    display: flex;
    align-items: center;
    gap: 6px;
    height: 20px;
}

.title {
    flex: 1;
}

.users {
    display: flex;
    flex: none;
    align-items: center;
    gap: 2px;
}

/* also readable on the background of the selection */
.secondary-text {
    font-size: var(--font-size-label);
    opacity: 0.8;
}

.time,
.priority {
    flex: none;
}

.priority::before {
    margin-inline-end: 6px;
    content: "·";
}

.labels {
    display: flex;
    flex: 1;
    gap: 4px;
    min-width: 0;
    overflow: hidden;
}
</style>
