import * as vscode from "vscode";
import { FirstComponentsToMapDocument, SearchComponentsToMapDocument, VersionsToMapDocument } from "../../gql/graphql";
import type { ComponentChoiceFragment, VersionsToMapQuery } from "../../gql/graphql";
import { searchPick } from "../searchPick";
import { searchQuery } from "../searchQuery";
import type { GropiusApi } from "../services";
import type { MappingTarget } from "./config";
import { compareVersions } from "./resolve";

/** More are found by typing more */
const COUNT = 50;

export interface PickedTarget {
    target: MappingTarget;
    componentName: string;
    /** Name of the version or the project */
    targetName?: string;
}

interface ComponentItem extends vscode.QuickPickItem {
    /** Undefined to remove the mapping */
    component?: ComponentChoiceFragment;
}

interface TargetItem extends vscode.QuickPickItem {
    target?: MappingTarget;
    targetName?: string;
}

async function searchComponents(api: GropiusApi, text: string): Promise<ComponentItem[]> {
    const query = searchQuery(text);
    const components = query
        ? (await api.query(SearchComponentsToMapDocument, { query, count: COUNT })).searchComponents
        : (await api.query(FirstComponentsToMapDocument, { count: COUNT })).components.nodes;
    return components.map((component) => ({ label: component.name, description: component.description, component }));
}

type Version = Extract<
    NonNullable<VersionsToMapQuery["node"]>,
    { __typename: "Component" }
>["versions"]["nodes"][number];

export function targetItems(component: string, versions: Version[]): TargetItem[] {
    const sorted = versions.toSorted((a, b) => compareVersions(b.version, a.version));
    const projects = new Map<string, { name: string; versions: string[] }>();
    for (const { version, includingProjects } of sorted) {
        for (const { id, name } of includingProjects.nodes) {
            const project = projects.get(id) ?? { name, versions: [] };
            project.versions.push(version);
            projects.set(id, project);
        }
    }
    const separator = (label: string) => ({ label, kind: vscode.QuickPickItemKind.Separator });
    return [
        { label: "All versions", target: { component } },
        separator("Only one version"),
        ...sorted.map(({ id, version, tags }) => ({
            label: version,
            description: tags.join(", "),
            target: { componentVersion: id },
            targetName: version
        })),
        ...(projects.size ? [separator("As part of a project")] : []),
        ...[...projects]
            .toSorted(([, a], [, b]) => a.name.localeCompare(b.name))
            .map(([project, { name, versions }]) => ({
                label: name,
                description: versions.join(", "),
                target: { component, project },
                targetName: name
            }))
    ];
}

/** @returns undefined if the user cancelled it */
export async function pickTarget(
    api: GropiusApi,
    folder: string,
    mappedTo: string | undefined
): Promise<PickedTarget | "remove" | undefined> {
    const title = `Component in ${folder}`;
    const remove: ComponentItem = { label: "$(trash) Remove Mapping", description: mappedTo };
    const picked = await searchPick<ComponentItem>({
        title,
        placeholder: mappedTo ? `Search another component than ${mappedTo}` : "Search a component",
        actions: mappedTo ? [remove] : [],
        search: (text) => searchComponents(api, text)
    });
    if (!picked) return undefined;
    if (!picked.component) return "remove";

    const { id, name } = picked.component;
    const { node } = await api.query(VersionsToMapDocument, { component: id });
    const versions = node?.__typename === "Component" ? node.versions.nodes : [];
    if (!versions.length) return { target: { component: id }, componentName: name };
    const item = await vscode.window.showQuickPick(targetItems(id, versions), {
        title,
        placeHolder: `Which versions of ${name}?`,
        matchOnDescription: true
    });
    return item?.target && { target: item.target, componentName: name, targetName: item.targetName };
}
