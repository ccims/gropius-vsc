<template>
    <span class="entity" :title="title">
        <span class="codicon" :class="`codicon-${kind.icon}`" role="img" :aria-label="kind.name"></span>
        <span class="ellipsis">{{ entity.name }}</span>
        <span class="ellipsis detail">{{ entity.kind === "Interface" ? entity.description : kind.name }}</span>
    </span>
</template>
<script setup lang="ts">
import { computed } from "vue";
import type { AffectedEntity, AffectedEntityKind } from "../../shared/issueApi";

const props = defineProps<{ entity: AffectedEntity }>();

const kinds: Record<AffectedEntityKind, { name: string; icon: string }> = {
    Project: { name: "Project", icon: "project" },
    Component: { name: "Component", icon: "package" },
    ComponentVersion: { name: "Component version", icon: "versions" },
    Interface: { name: "Interface", icon: "plug" },
    InterfacePart: { name: "Interface part", icon: "symbol-method" },
    InterfaceSpecification: { name: "Interface specification", icon: "symbol-interface" },
    InterfaceSpecificationVersion: { name: "Interface specification version", icon: "layers" }
};

const kind = computed(() => kinds[props.entity.kind]);
const title = computed(() =>
    [`${kind.value.name} ${props.entity.name}`, props.entity.description].filter(Boolean).join("\n")
);
</script>
<style scoped>
.entity {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    max-width: 100%;
}

.detail {
    flex: 1 2 0;
    /* also readable on the selected item of a list */
    opacity: 0.7;
    font-size: var(--font-size-label);
}
</style>
