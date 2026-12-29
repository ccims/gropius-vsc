<template>
    <label v-for="{ name, value } in specifications" :key="name" :title="fieldInput(value).description">
        <span>{{ name }}</span>
        <TemplatedFieldInput v-model="fields[name]" :schema="value" />
    </label>
</template>
<script setup lang="ts">
import { fieldInput } from "../ui/templatedField";
import TemplatedFieldInput from "../ui/TemplatedFieldInput.vue";

defineProps<{ specifications: { name: string; value: unknown }[] }>();
const fields = defineModel<Record<string, unknown>>({ required: true });
</script>
<style scoped>
label {
    display: flex;
    flex-direction: column;
    gap: 3px;
    min-width: 0;
}

label + label {
    margin-top: 10px;
}
</style>
