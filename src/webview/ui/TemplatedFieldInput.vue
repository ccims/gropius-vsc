<template>
    <select
        v-if="input.kind === 'choice' || input.kind === 'boolean'"
        :value="value == null ? '' : String(value)"
        :required="input.required"
        @change="set(chosen(($event.target as HTMLSelectElement).value))"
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
        :value="text"
        :aria-invalid="value === undefined"
        :required="input.required"
        @input="enterJson($event.target as HTMLTextAreaElement)"
    ></textarea>
    <input
        v-else
        :type="inputTypes[input.kind]"
        :step="input.integer ? 1 : 'any'"
        :value="text"
        :required="input.required"
        @input="text = ($event.target as HTMLInputElement).value"
        @change="set(entered($event.target as HTMLInputElement))"
    />
</template>
<script setup lang="ts">
import { computed, watch } from "vue";
import { fieldInput } from "./templatedField";

const props = defineProps<{
    /** The JSON Type Definition of the field */
    schema: unknown;
}>();
/** null if it is empty, undefined if it is not valid */
const value = defineModel<unknown>({ required: true });
/** What is entered, also while it is not valid or not finished. Only needed to keep it somewhere else. */
const text = defineModel<string>("text");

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

text.value ??= formatted(value.value);

/** The value of the text, to keep the text until the value is changed from outside */
let own = JSON.stringify(value.value);
watch(
    () => JSON.stringify(value.value),
    (current) => {
        if (current !== own) {
            own = current;
            text.value = formatted(value.value);
        }
    }
);

function set(entered: unknown): void {
    own = JSON.stringify(entered);
    value.value = entered;
}

function formatted(current: unknown): string {
    if (current == null) {
        return "";
    }
    switch (input.value.kind) {
        case "json":
            return JSON.stringify(current, undefined, 2);
        case "time": {
            const date = new Date(String(current));
            return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
        }
        default:
            return String(current);
    }
}

function chosen(option: string): unknown {
    if (option === "") {
        return null;
    }
    return input.value.kind === "boolean" ? option === "true" : option;
}

function enterJson(element: HTMLTextAreaElement): void {
    text.value = element.value;
    // a form around it is not submitted with it
    element.setCustomValidity("");
    try {
        set(element.value.trim() ? JSON.parse(element.value) : null);
    } catch {
        element.setCustomValidity("This is not valid JSON");
        set(undefined);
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
