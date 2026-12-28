<template>
    <div class="field">
        <label :for="id" class="muted ellipsis" :title="input.description ?? field.name">{{ field.name }}</label>
        <TemplatedFieldInput
            v-if="issue.canManage && input.kind !== 'json'"
            :id="id"
            :model-value="value"
            :schema="field.schema"
            @update:model-value="enter"
        />
        <template v-else>
            <span class="value">{{ text }}</span>
            <IconButton
                v-if="issue.canManage"
                icon="edit"
                :title="`Edit ${field.name}`"
                :aria-expanded="draft !== undefined"
                @click="toggleForm"
            />
            <form v-if="draft" class="parts" @submit.prevent="saveDraft" @keydown.esc.prevent="draft = undefined">
                <TemplatedFieldInput
                    :id="id"
                    v-model="draft.value"
                    v-model:text="draft.text"
                    :schema="field.schema"
                    :readonly="pending !== undefined"
                />
                <button type="submit" :disabled="pending !== undefined || draft.value === undefined">Save</button>
                <button type="button" class="secondary" @click="draft = undefined">Cancel</button>
            </form>
        </template>
        <ErrorMessage class="error" :message="error" />
    </div>
</template>
<script setup lang="ts">
import { computed, nextTick, ref, useId, watch } from "vue";
import type { TemplatedField } from "../../shared/issueApi";
import ErrorMessage from "../ui/ErrorMessage.vue";
import IconButton from "../ui/IconButton.vue";
import TemplatedFieldInput from "../ui/TemplatedFieldInput.vue";
import { absoluteTime } from "../ui/relativeTime";
import { fieldInput, initialValue } from "../ui/templatedField";
import { useIssue } from "./issueContext";
import { readableValue } from "./readableValue";
import { useSaving } from "./useSaving";
import { draftKeys, useDraft } from "./viewState";
import type { FieldDraft } from "./viewState";

const props = defineProps<{ field: TemplatedField }>();
const { issue, api, change, viewState } = useIssue();
const { save, pending, error } = useSaving((entered) =>
    change((issueId) => api.setField(issueId, props.field.name, entered))
);

const id = useId();
/** Only of a field that is entered as JSON, everything else is saved at once */
const draft = useDraft<FieldDraft>(viewState, () => draftKeys.field(issue.value.id, props.field.name));
/** What is entered, undefined if it is not valid */
const value = ref<unknown>(props.field.value);

const input = computed(() => fieldInput(props.field.schema));
const text = computed(() =>
    input.value.kind === "time" && typeof props.field.value === "string"
        ? absoluteTime(props.field.value)
        : readableValue(props.field.value)
);

// every reload brings new objects, only another content matters
watch(
    () => JSON.stringify(props.field.value),
    () => {
        // while saving, it may be the value before the last one
        if (!pending.value) {
            value.value = props.field.value;
        }
    }
);

function toggleForm(): void {
    error.value = undefined;
    draft.value = draft.value ? undefined : { value: props.field.value ?? initialValue(props.field.schema) };
}

async function enter(entered: unknown): Promise<boolean> {
    value.value = entered;
    if (entered === undefined) {
        error.value = "This value is not allowed";
    } else if (entered === null && input.value.required) {
        error.value = "A value is required";
    } else if (await save(entered)) {
        await nextTick();
        value.value = props.field.value;
        return true;
    }
    return false;
}

async function saveDraft(): Promise<void> {
    if (await enter(draft.value!.value)) {
        draft.value = undefined;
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
    flex: 1 1 80px;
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
