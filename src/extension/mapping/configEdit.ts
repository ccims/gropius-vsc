import { isMap, isScalar, isSeq, parseDocument, YAMLMap, YAMLSeq } from "yaml";
import type { Document, Scalar } from "yaml";
import { pathSegments } from "./config";
import type { MappingTarget } from "./config";

export interface MappingEdit {
    /** Finds the entries of the folder, however their path is written */
    isFolder(segments: string[]): boolean;
    /** Undefined removes the mapping */
    mapping: { path: string; target: MappingTarget; componentName: string; targetName?: string } | undefined;
}

const TARGET_KEYS = ["componentVersion", "project", "component"] as const;

/**
 * Changes the mapping of one folder, everything else including the comments is kept
 * @throws if the text is not a valid configuration
 */
export function editConfig(text: string, { isFolder, mapping }: MappingEdit): string {
    const document = parseDocument(text.replaceAll("\r\n", "\n"));
    const list = mappingList(document);
    const isEntry = (item: unknown): item is YAMLMap => {
        const path = isMap(item) ? item.get("path") : undefined;
        const segments = path == null ? undefined : pathSegments(String(path));
        return segments !== undefined && isFolder(segments);
    };

    const existing = list.items.find(isEntry);
    list.items = list.items.filter((item) => !isEntry(item) || (mapping && item === existing));
    if (mapping) {
        const entry = existing ?? new YAMLMap(document.schema);
        if (!existing) {
            entry.set("path", mapping.path);
            list.flow = false;
            list.add(entry);
        }
        for (const key of TARGET_KEYS) {
            entry.delete(key);
            const id = mapping.target[key];
            if (id === undefined) continue;
            const value: Scalar = document.createNode(id);
            // nobody knows the ids by heart
            const name = key === "project" ? mapping.targetName : describe(mapping);
            if (name && !entry.flow) value.comment = ` ${name.replace(/\s+/g, " ")}`;
            entry.set(key, value);
        }
    }

    const result = document.toString({ lineWidth: 0, ...indentation(text) });
    return text.includes("\r\n") ? result.replaceAll("\n", "\r\n") : result;
}

function describe({ target, componentName, targetName }: NonNullable<MappingEdit["mapping"]>): string {
    return target.componentVersion && targetName ? `${componentName} ${targetName}` : componentName;
}

function mappingList(document: Document): YAMLSeq {
    if (document.errors.length) throw new Error(document.errors[0].message);
    if (document.contents === null || (isScalar(document.contents) && document.contents.value === null)) {
        document.contents = new YAMLMap(document.schema);
    }
    if (!isMap(document.contents)) throw new Error('The list "mappings" is missing.');
    const list = document.contents.get("mappings", true);
    if (isSeq(list)) return list;
    if (list !== undefined && !(isScalar(list) && list.value === null)) throw new Error('"mappings" must be a list.');
    const created = new YAMLSeq(document.schema);
    document.contents.set("mappings", created);
    return created;
}

function indentation(text: string): { indent: number; indentSeq: boolean } {
    const list = /^( *)- /m.exec(text);
    return { indent: list?.[1].length || 2, indentSeq: list?.[1] !== "" };
}
