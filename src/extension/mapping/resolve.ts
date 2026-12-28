import * as vscode from "vscode";
import { MappedComponentsDocument } from "../../gql/graphql";
import type { MappedComponentsQuery } from "../../gql/graphql";
import type { GropiusApi, MappedComponent, MappedVersion } from "../services";
import { problem } from "./config";
import type { FileProblem, MappingEntry } from "./configFiles";

export interface LoadedVersion extends MappedVersion {
    openIssues: number;
}

export interface LoadedComponent extends MappedComponent {
    versions: LoadedVersion[];
    openIssues: number;
    projectName: string | undefined;
    /** The entry selects this version, not the component */
    mappedVersion: LoadedVersion | undefined;
}

export interface Resolved {
    components: LoadedComponent[];
    problems: FileProblem[];
}

type ServerComponent = MappedComponentsQuery["components"]["nodes"][number];
type ServerProject = MappedComponentsQuery["projects"]["nodes"][number];

/** Loads what the server knows about all entries with one request */
export async function resolveEntries(api: GropiusApi, entries: MappingEntry[]): Promise<Resolved> {
    if (!entries.length) return { components: [], problems: [] };
    const ids = (key: "component" | "componentVersion" | "project") => [
        ...new Set(entries.flatMap(({ target }) => target[key] ?? []))
    ];
    const { components, projects } = await api.query(MappedComponentsDocument, {
        components: ids("component"),
        versions: ids("componentVersion"),
        projects: ids("project")
    });

    const result: Resolved = { components: [], problems: [] };
    for (const entry of entries) {
        const report = (message: string, range: vscode.Range, severity?: vscode.DiagnosticSeverity) =>
            result.problems.push({ file: entry.file, diagnostic: problem(message, range, severity) });
        const component = resolveEntry(entry, components.nodes, projects.nodes, report);
        if (component) result.components.push(component);
    }
    result.components.sort(byFolderAndPath);
    return result;
}

function resolveEntry(
    { target, uri, ranges }: MappingEntry,
    components: ServerComponent[],
    projects: ServerProject[],
    report: (message: string, range: vscode.Range, severity?: vscode.DiagnosticSeverity) => void
): LoadedComponent | undefined {
    const component = components.find(({ id, versions }) =>
        target.componentVersion ? versions.nodes.some((v) => v.id === target.componentVersion) : id === target.component
    );
    if (!component) {
        const type = target.componentVersion ? "version of a component" : "component";
        report(`There is no ${type} with this id, or you are not allowed to see it.`, ranges.id);
        return undefined;
    }
    const project = projects.find(({ id }) => id === target.project);
    if (target.project && !project) {
        const message = "There is no project with this id, or you are not allowed to see it.";
        report(message, ranges.project ?? ranges.id);
        return undefined;
    }

    const inProject = project && new Set(project.components.nodes.map(({ id }) => id));
    const versions = component.versions.nodes
        .filter(({ id }) => (target.componentVersion ? id === target.componentVersion : (inProject?.has(id) ?? true)))
        .map(({ id, version, aggregatedIssues }) => ({
            id,
            version,
            openIssues: aggregatedIssues.nodes.reduce((sum, { count }) => sum + count, 0)
        }))
        .sort((a, b) => compareVersions(b.version, a.version));
    if (project && !versions.length) {
        const message = `No version of ${component.name} is part of the project ${project.name}.`;
        report(message, ranges.id, vscode.DiagnosticSeverity.Warning);
    }
    return {
        uri,
        workspaceFolder: vscode.workspace.getWorkspaceFolder(uri),
        componentId: component.id,
        name: component.name,
        description: component.description,
        projectId: project?.id,
        projectName: project?.name,
        versions,
        canAffect: component.canAffect,
        openIssues: component.issues.totalCount,
        mappedVersion: target.componentVersion ? versions[0] : undefined
    };
}

export function compareVersions(a: string, b: string): number {
    return a.localeCompare(b, undefined, { numeric: true });
}

function byFolderAndPath(a: MappedComponent, b: MappedComponent): number {
    const index = ({ workspaceFolder }: MappedComponent) => workspaceFolder?.index ?? Number.MAX_SAFE_INTEGER;
    return index(a) - index(b) || a.uri.path.localeCompare(b.uri.path);
}
