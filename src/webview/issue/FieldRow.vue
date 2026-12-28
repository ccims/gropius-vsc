<template>
    <div class="field">
        <label :for="id" class="muted ellipsis" :title="input.description ?? field.name">{{ field.name }}</label>
        <TemplatedFieldInput
            v-if="issue.canManage && input.kind !== 'json'"
            :id="id"
            :model-value="value"
            :schema="field.schema"
            :disabled="running"
            @update:model-value="save"
        />
        <template v-else>
            <span class="value">{{ text }}</span>
            <IconButton
                v-if="issue.canManage"
                icon="edit"
                :title="`Edit ${field.name}`"
                :aria-expanded="editing"
                @click="editing = !editing"
            />
            <form v-if="editing" class="parts" @submit.prevent="save(value)" @keydown.esc.prevent="editing = false">
                <TemplatedFieldInput :id="id" v-model="value" :schema="field.schema" />
                <button type="submit" :disabled="running || value === undefined">Save</button>
                <button type="button" class="secondary" @click="editing = false">Cancel</button>
            </form>
        </template>
        <ErrorMessage class="error" :message="error" />
    </div>
</template>
<script setup lang="ts">
import { computed, ref, useId, watch } from "vue";
import type { TemplatedField } from "../../shared/issueApi";
import ErrorMessage from "../ui/ErrorMessage.vue";
import IconButton from "../ui/IconButton.vue";
import TemplatedFieldInput from "../ui/TemplatedFieldInput.vue";
import { absoluteTime } from "../ui/relativeTime";
import { fieldInput, initialValue } from "../ui/templatedField";
import { useAction } from "../ui/useAction";
import { useIssue } from "./issueContext";
import { readableValue } from "./readableValue";

const props = defineProps<{ field: TemplatedField }>();
const { issue, api, change } = useIssue();
const { run, running, error } = useAction();

const id = useId();
const editing = ref(false);
/** What is entered, undefined if it is not valid */
const value = ref<unknown>(props.field.value);

const input = computed(() => fieldInput(props.field.schema));
const text = computed(() =>
    input.value.kind === "time" && typeof props.field.value === "string"
        ? absoluteTime(props.field.value)
        : readableValue(props.field.value)
);

watch(editing, (started) => {
    error.value = undefined;
    if (started) {
        value.value = props.field.value ?? initialValue(props.field.schema);
    }
});
// every reload brings new objects, only another content matters
watch(
    () => JSON.stringify(props.field.value),
    () => {
        if (!editing.value) {
            value.value = props.field.value;
        }
    }
);

async function save(entered: unknown): Promise<void> {
    value.value = entered;
    if (entered === undefined) {
        error.value = "This value is not allowed";
    } else if (entered === null && input.value.required) {
        error.value = "A value is required";
    } else if (await run(() => change((issueId) => api.setField(issueId, props.field.name, entered)))) {
        editing.value = false;
    }
}
</script>
<style scoped>
.field {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 2px 6px;
}

label {
    flex: 0 1 90px;
}

.field > :is(input, select),
.value {
    flex: 1 1 110px;
    width: auto;
    min-width: 0;
}

.value {
    overflow-wrap: anywhere;
}

.parts,
.error {
    flex: 1 1 100%;
}

.parts {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
}
</style>
