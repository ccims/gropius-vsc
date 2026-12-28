<template>
    <form class="new-issue" @submit.prevent="submit">
        <header>
            <IconButton icon="arrow-left" title="Back to the list, the draft is kept" @click="emit('back')" />
            <h2 class="ellipsis" :title="draft.scope.componentName">New issue on {{ draft.scope.componentName }}</h2>
            <IconButton icon="close" title="Discard this issue" @click="emit('close')" />
        </header>
        <ErrorMessage :message="loading.error.value">
            <button type="button" class="secondary" @click="load">Try Again</button>
        </ErrorMessage>
        <ErrorMessage
            v-if="options && !options.canCreate"
            :message="`You may not create issues on ${draft.scope.componentName}.`"
        />
        <template v-else-if="options && template">
            <label v-if="options.templates.length > 1">
                <span>Template</span>
                <select v-model="draft.templateId" :title="template.description">
                    <option v-for="{ id, name } in options.templates" :key="id" :value="id">{{ name }}</option>
                </select>
            </label>
            <label>
                <span>Title</span>
                <span class="title">
                    <IssueIcon v-if="icon" :issue="icon" />
                    <input
                        ref="title"
                        v-model="draft.title"
                        type="text"
                        required
                        pattern=".*\S.*"
                        :readonly="creation.running.value"
                    />
                </span>
            </label>
            <div class="columns">
                <label>
                    <span>Type</span>
                    <select v-model="draft.typeId" required>
                        <option value="" disabled>Choose…</option>
                        <option v-for="{ id, name } in template.issueTypes.nodes" :key="id" :value="id">
                            {{ name }}
                        </option>
                    </select>
                </label>
                <label>
                    <span>State</span>
                    <select v-model="draft.stateId" required>
                        <option value="" disabled>Choose…</option>
                        <option v-for="{ id, name } in template.issueStates.nodes" :key="id" :value="id">
                            {{ name }}
                        </option>
                    </select>
                </label>
            </div>
            <div class="field">
                <span>Description</span>
                <MarkdownEditor
                    v-model="draft.body"
                    placeholder="Description"
                    :readonly="creation.running.value"
                    @open="client.api.openUrl($event)"
                />
            </div>
            <TemplatedFields v-model="draft.fields" :specifications="requiredFields" />
            <div v-if="options.labels.length > 0" class="field">
                <span>Labels</span>
                <div class="labels">
                    <LabelChip
                        v-for="label in draft.labels"
                        :key="label.id"
                        :label="label"
                        :remove-title="`Remove the label ${label.name}`"
                        @remove="toggleLabel(label)"
                    />
                    <SearchSelect keep-open :search="searchLabels" placeholder="Label" @select="toggleLabel">
                        <template #trigger="{ open, isOpen }">
                            <IconButton icon="add" title="Add a label" :aria-expanded="isOpen" @click="open" />
                        </template>
                        <template #item="{ item }">
                            <span class="codicon codicon-check" :class="{ unselected: !hasLabel(item) }"></span>
                            <LabelChip :label="item" />
                        </template>
                    </SearchSelect>
                </div>
            </div>
            <label v-if="options.versions.length > 0">
                <span>Affected version</span>
                <select v-model="draft.versionId">
                    <option value="">None</option>
                    <option v-for="{ id, version } in options.versions" :key="id" :value="id">{{ version }}</option>
                </select>
            </label>
            <Section v-if="optionalFields.length > 0" v-model:open="showOptional" class="optional" title="More fields">
                <TemplatedFields v-model="draft.fields" :specifications="optionalFields" />
            </Section>
            <ErrorMessage :message="creation.error.value" />
            <footer>
                <button type="submit" :disabled="creation.running.value">Create Issue</button>
                <button type="button" class="secondary" @click="emit('close')">Cancel</button>
            </footer>
        </template>
        <ErrorMessage v-else-if="options" message="There is no template for new issues on this server." />
        <span v-else-if="loading.running.value" class="muted">Loading…</span>
    </form>
</template>
<script setup lang="ts">
import { computed, nextTick, onMounted, ref, shallowRef, useTemplateRef, watch } from "vue";
import type { LabelOption, NewIssueOptions } from "../../shared/issueListApi";
import ErrorMessage from "../ui/ErrorMessage.vue";
import IconButton from "../ui/IconButton.vue";
import IssueIcon from "../ui/IssueIcon.vue";
import LabelChip from "../ui/LabelChip.vue";
import MarkdownEditor from "../ui/MarkdownEditor.vue";
import SearchSelect from "../ui/SearchSelect.vue";
import Section from "../ui/Section.vue";
import { fieldInput } from "../ui/templatedField";
import { useAction } from "../ui/useAction";
import { client } from "./client";
import { applyTemplate, toNewIssue } from "./draft";
import { byName } from "./filterSelection";
import { saved } from "./savedState";
import type { Draft } from "./savedState";
import TemplatedFields from "./TemplatedFields.vue";

/** Its content is changed directly, so it is saved while the user enters it */
const draft = defineModel<Draft>({ required: true });
const emit = defineEmits<{
    /** Shows the list, but keeps the draft */
    back: [];
    /** Discards the draft */
    close: [];
}>();

const loading = useAction();
const creation = useAction();
const options = shallowRef<NewIssueOptions>();
const showOptional = ref(false);
const titleInput = useTemplateRef("title");

const template = computed(() => options.value?.templates.find(({ id }) => id === draft.value.templateId));
const isRequired = ({ value }: { value: unknown }) => fieldInput(value).required;
const requiredFields = computed(() => template.value?.templateFieldSpecifications.filter(isRequired) ?? []);
const optionalFields = computed(
    () => template.value?.templateFieldSpecifications.filter((field) => !isRequired(field)) ?? []
);
const icon = computed(() => {
    const type = template.value?.issueTypes.nodes.find(({ id }) => id === draft.value.typeId);
    const state = template.value?.issueStates.nodes.find(({ id }) => id === draft.value.stateId);
    return type && { type, state: state ?? { isOpen: true } };
});

watch(template, (current) => {
    if (current) {
        applyTemplate(draft.value, current, saved.initialStates[current.id]);
    }
});

defineExpose({ focus: () => titleInput.value?.focus() });

onMounted(load);

async function load(): Promise<void> {
    options.value = await loading.run(() => client.api.newIssueOptions(draft.value.scope.componentId));
    if (options.value && !template.value) {
        draft.value.templateId = options.value.templates[0]?.id ?? "";
    }
    await nextTick();
    titleInput.value?.focus();
}

const hasLabel = (label: LabelOption) => draft.value.labels.some(({ id }) => id === label.id);

async function searchLabels(query: string): Promise<LabelOption[]> {
    return options.value!.labels.filter(byName(query));
}

function toggleLabel(label: LabelOption): void {
    draft.value.labels = hasLabel(label)
        ? draft.value.labels.filter(({ id }) => id !== label.id)
        : [...draft.value.labels, label];
}

async function submit(): Promise<void> {
    const issue = toNewIssue(draft.value);
    const created = await creation.run(async () => {
        await client.api.createIssue(issue);
        return true;
    });
    if (created) {
        saved.initialStates[issue.templateId] = issue.stateId;
        emit("close");
    }
}
</script>
<style scoped>
.new-issue {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 4px 8px 12px;
}

header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 4px;
}

h2 {
    flex: 1;
    margin: 0;
    font-size: 1em;
    font-weight: 600;
}

label,
.field {
    display: flex;
    flex-direction: column;
    gap: 3px;
    min-width: 0;
}

.columns {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
}

.title {
    display: flex;
    align-items: center;
    gap: 6px;
}

.labels {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px;
}

.unselected {
    visibility: hidden;
}

/* its arrow is in line with the other fields */
.optional {
    margin-inline: -4px -8px;
}

footer {
    display: flex;
    gap: 8px;
}
</style>
