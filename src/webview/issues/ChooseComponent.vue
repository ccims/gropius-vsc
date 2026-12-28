<template>
    <div v-if="hasComponents !== undefined" class="choose-component">
        <template v-if="hasComponents">
            <span class="muted">Open a file of a component to see its issues.</span>
            <ComponentSelect v-slot="{ open }">
                <button type="button" @click="open">Choose a Component</button>
            </ComponentSelect>
        </template>
        <template v-else>
            <span class="muted">No folder of this workspace belongs to a Gropius component yet.</span>
            <button type="button" @click="client.api.mapFolder()">Map a Folder</button>
        </template>
    </div>
</template>
<script setup lang="ts">
import { onMounted, ref } from "vue";
import { client } from "./client";
import ComponentSelect from "./ComponentSelect.vue";

const hasComponents = ref<boolean>();

async function load(): Promise<void> {
    hasComponents.value = (await client.api.components()).length > 0;
}

onMounted(load);
// also sent when the mapping changed
client.on("issueChanged", () => void load());
</script>
<style scoped>
.choose-component {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 10px 20px;
}
</style>
