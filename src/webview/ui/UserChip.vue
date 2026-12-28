<template>
    <span class="user-chip" :title="title">
        <img v-if="!failed" class="avatar" :src="user.avatar" alt="" @error="failed = true" />
        <span v-else class="avatar initial" aria-hidden="true">{{ initial }}</span>
        <span class="ellipsis" :class="{ hidden: avatarOnly }">{{ user.displayName }}</span>
        <!-- for example a button to remove the user -->
        <slot></slot>
    </span>
</template>
<script setup lang="ts">
import { computed, ref, watch } from "vue";
import type { User } from "./types";

const props = defineProps<{ user: User; avatarOnly?: boolean }>();

const failed = ref(false);
watch(
    () => props.user.avatar,
    () => (failed.value = false)
);

const initial = computed(() => Array.from(props.user.displayName.trim()).at(0)?.toLocaleUpperCase() ?? "?");
const title = computed(() =>
    props.user.username ? `${props.user.displayName} (${props.user.username})` : props.user.displayName
);
</script>
<style scoped>
.user-chip {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    max-width: 100%;
}

.avatar {
    flex: none;
    width: 16px;
    height: 16px;
    border-radius: 50%;
    object-fit: cover;
}

.initial {
    background: var(--vscode-badge-background);
    color: var(--vscode-badge-foreground);
    font-size: 10px;
    line-height: 16px;
    text-align: center;
}

/* still read by screen readers */
.hidden {
    position: absolute;
    width: 1px;
    height: 1px;
    clip-path: inset(50%);
}
</style>
