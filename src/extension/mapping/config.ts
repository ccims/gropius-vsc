import * as vscode from "vscode";
import { isMap, isScalar, isSeq, LineCounter, parseDocument } from "yaml";
import type { Document, Node, YAMLMap } from "yaml";

export const CONFIG_NAME = ".gropius.yaml";
export const WORKSPACE_CONFIG_NAME = ".gropius-workspace.yaml";

/** What a folder is mapped to: one version, or all versions of a component (in a project) */
export type MappingTarget =
    | { componentVersion: string; component?: undefined; project?: undefined }
    | { componentVersion?: undefined; component: string; project?: string };

export interface ConfigEntry {
    /** Names of the folders from the folder of the file to the mapped folder */
    segments: string[];
    target: MappingTarget;
    ranges: { path: vscode.Range; id: vscode.Range; project?: vscode.Range };
}

export interface ConfigReference {
    configPath: string;
    range: vscode.Range;
}

interface Text {
    value: string;
    range: vscode.Range;
}

export function problem(
    message: string,
    range: vscode.Range,
    severity = vscode.DiagnosticSeverity.Error
): vscode.Diagnostic {
    const diagnostic = new vscode.Diagnostic(range, message, severity);
    diagnostic.source = "Gropius";
    return diagnostic;
}

/** @returns undefined if the path leaves the folder */
export function pathSegments(path: string): string[] | undefined {
    const segments = path.split(/[/\\]/).filter((segment) => segment !== "" && segment !== ".");
    return segments.includes("..") ? undefined : segments;
}

/** A file with a list of objects below one key */
class ConfigReader {
    readonly problems: vscode.Diagnostic[];
    private readonly lines = new LineCounter();
    private readonly document: Document.Parsed;

    constructor(text: string) {
        this.document = parseDocument(text, { lineCounter: this.lines, prettyErrors: false });
        this.problems = this.document.errors.map((error) => problem(error.message, this.range(error.pos)));
    }

    items(key: string): YAMLMap[] {
        const { contents } = this.document;
        // an empty file maps nothing
        if (this.problems.length || contents === null || (isScalar(contents) && contents.value === null)) return [];
        if (!isMap(contents) || !contents.has(key)) {
            this.problems.push(problem(`The list "${key}" is missing.`, this.rangeOf(contents)));
            return [];
        }
        const list = contents.get(key, true) as Node | null | undefined;
        if (!list || (isScalar(list) && list.value === null)) return [];
        if (!isSeq(list)) {
            this.problems.push(problem(`"${key}" must be a list.`, this.rangeOf(list)));
            return [];
        }
        return list.items.filter((item): item is YAMLMap => {
            if (isMap(item)) return true;
            this.problems.push(problem(`Every entry of "${key}" must be an object.`, this.rangeOf(item as Node)));
            return false;
        });
    }

    text(item: YAMLMap, key: string): Text | undefined {
        const node = item.get(key, true) as Node | null | undefined;
        if (!node) return undefined;
        if (!isScalar(node)) {
            this.problems.push(problem(`"${key}" must be a text.`, this.rangeOf(node)));
            return undefined;
        }
        const value = node.value === null ? "" : (node.source ?? String(node.value)).trim();
        return value ? { value, range: this.rangeOf(node) } : undefined;
    }

    /** Only the first line of an object, a whole marked entry is hard to read */
    rangeOf(node: Node | null): vscode.Range {
        const [start, end] = node?.range ?? [0, 0];
        const range = this.range([start, end]);
        return range.isSingleLine
            ? range
            : this.range([start, (this.lines.lineStarts[range.start.line + 1] ?? end) - 1]);
    }

    private range([start, end]: [number, number]): vscode.Range {
        return new vscode.Range(this.position(start), this.position(end));
    }

    private position(offset: number): vscode.Position {
        const { line, col } = this.lines.linePos(offset);
        return new vscode.Position(Math.max(line - 1, 0), Math.max(col - 1, 0));
    }
}

export function parseConfig(text: string): { entries: ConfigEntry[]; problems: vscode.Diagnostic[] } {
    const reader = new ConfigReader(text);
    const entries = reader.items("mappings").flatMap((item) => parseEntry(reader, item) ?? []);
    return { entries, problems: reader.problems };
}

function parseEntry(reader: ConfigReader, item: YAMLMap): ConfigEntry | undefined {
    const path = reader.text(item, "path");
    const componentVersion = reader.text(item, "componentVersion");
    const component = reader.text(item, "component");
    const project = reader.text(item, "project");
    const fail = (message: string, range = reader.rangeOf(item)) => {
        reader.problems.push(problem(message, range));
        return undefined;
    };

    if (!path) return fail('"path" is missing: the folder relative to this file, "/" for the folder of this file.');
    const segments = pathSegments(path.value);
    if (!segments) return fail("The folder must be inside the folder of this file.", path.range);
    if (componentVersion) {
        const ignored = component ?? project;
        if (ignored) {
            const message = 'Ignored, because "componentVersion" already selects the component.';
            reader.problems.push(problem(message, ignored.range, vscode.DiagnosticSeverity.Warning));
        }
        const target = { componentVersion: componentVersion.value };
        return { segments, target, ranges: { path: path.range, id: componentVersion.range } };
    }
    if (!component) return fail('"component" or "componentVersion" is missing.');
    return {
        segments,
        target: { component: component.value, ...(project && { project: project.value }) },
        ranges: { path: path.range, id: component.range, ...(project && { project: project.range }) }
    };
}

export function parseWorkspaceConfig(text: string): { references: ConfigReference[]; problems: vscode.Diagnostic[] } {
    const reader = new ConfigReader(text);
    const references = reader.items("rootFolders").flatMap((item) => {
        const path = reader.text(item, "configPath");
        if (path) return { configPath: path.value.replaceAll("\\", "/"), range: path.range };
        reader.problems.push(problem(`"configPath" is missing: the path of a ${CONFIG_NAME}.`, reader.rangeOf(item)));
        return [];
    });
    return { references, problems: reader.problems };
}
