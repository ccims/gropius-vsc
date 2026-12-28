<template>
    <select
        v-if="input.kind === 'choice' || input.kind === 'boolean'"
        :value="value == null ? '' : String(value)"
        :required="input.required"
        @change="value = chosen(($event.target as HTMLSelectElement).value)"
    >
        <option value="">{{ input.required ? "Choose…" : "None" }}</option>
        <option v-for="option in options" :key="option.value" :value="option.value">{{ option.text }}</option>
    </select>
    <textarea
        v-else-if="input.kind === 'json'"
        class="json"
        rows="3"
        spellcheck="false"
        title="A value with several parts, written as JSON"
        :value="json"
        :aria-invalid="value === undefined"
        :required="input.required"
        @input="value = parsed($event.target as HTMLTextAreaElement)"
    ></textarea>
    <input
        v-else
        :type="inputTypes[input.kind]"
        :step="input.integer ? 1 : 'any'"
        :value="input.kind === 'time' ? localTime : value"
        :required="input.required"
        @change="value = entered($event.target as HTMLInputElement)"
    />
</template>
<script setup lang="ts">
import { computed } from "vue";
import { fieldInput } from "./templatedField";

const props = defineProps<{
    /** The JSON Type Definition of the field */
    schema: unknown;
}>();
/** null if it is empty, undefined if it is not valid */
const value = defineModel<unknown>({ required: true });

const inputTypes = { text: "text", number: "number", time: "datetime-local" };

const input = computed(() => fieldInput(props.schema));
const options = computed(() =>
    input.value.kind === "boolean"
        ? [
              { value: "true", text: "Yes" },
              { value: "false", text: "No" }
          ]
        : input.value.options.map((option) => ({ value: option, text: option }))
);

// only the first value: the text of the user is not formatted while typing
const json = value.value == null ? "" : JSON.stringify(value.value, undefined, 2);

const localTime = computed(() => {
    if (typeof value.value !== "string") {
        return "";
    }
    const date = new Date(value.value);
    return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
});

function chosen(option: string): unknown {
    if (option === "") {
        return null;
    }
    return input.value.kind === "boolean" ? option === "true" : option;
}

function parsed(element: HTMLTextAreaElement): unknown {
    // a form around it is not submitted then
    element.setCustomValidity("");
    try {
        return element.value.trim() ? JSON.parse(element.value) : null;
    } catch {
        element.setCustomValidity("This is not valid JSON");
        return undefined;
    }
}

function entered(element: HTMLInputElement): unknown {
    if (!element.validity.valid && !element.validity.valueMissing) {
        return undefined;
    }
    if (element.value === "") {
        return null;
    }
    switch (input.value.kind) {
        case "number":
            return element.valueAsNumber;
        case "time":
            return new Date(element.value).toISOString();
        default:
            return element.value;
    }
}
</script>
<style scoped>
.json {
    display: block;
    font-family: var(--vscode-editor-font-family);
    font-size: var(--vscode-editor-font-size);
    field-sizing: content;
}
</style>
