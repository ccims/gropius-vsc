import * as vscode from "vscode";
import {
    ArtefactAttachableIssueDocument,
    ArtefactPermissionDocument,
    ArtefactTemplateChoicesDocument,
    AttachArtefactDocument,
    CreateArtefactDocument
} from "../../gql/graphql";
import type { ArtefactTemplateChoicesQuery, JsonFieldInput } from "../../gql/graphql";
import { errorMessage } from "../../shared/rpc";
import type { GropiusApi, MappedComponent, Services } from "../services";
import { toArtefactUrl } from "./addresses";
import { allNodes, toArtefactIssue } from "./artefactLoader";
import type { ArtefactStore } from "./artefactStore";
import { fieldChoices, isRequired, parseFieldValue } from "./fieldValues";
import type { FieldSchema } from "./fieldValues";
import { linesLabel, selectedLines } from "./model";
import type { ArtefactIssue } from "./model";
import { searchIssue } from "./searchIssue";

type Template = ArtefactTemplateChoicesQuery["artefactTemplates"]["nodes"][number];

/** Asks for everything first: nothing is created if the user cancels */
export async function createArtefact(
    { api, mapping, issues }: Services,
    store: ArtefactStore,
    showError: (error: unknown) => void
): Promise<void> {
    const editor = vscode.window.activeTextEditor;
    if (!editor) {
        throw new Error("Open a file and select the lines of the artefact first.");
    }
    const { uri } = editor.document;
    const lines = selectedLines(editor.selection);
    const component = mapping.forUri(uri);
    const file = component && toArtefactUrl(uri, component);
    if (!component || !file) {
        const map = "Map a Folder";
        if ((await vscode.window.showWarningMessage("This file does not belong to a mapped component.", map)) === map) {
            await vscode.commands.executeCommand("gropius.mapFolder");
        }
        return;
    }
    const [templates] = await Promise.all([loadTemplates(api), checkPermission(api, component)]);
    const template = await pickTemplate(templates);
    const templatedFields = template && (await askFields(template));
    const target = templatedFields && (await pickTarget(api, component, issues.currentIssueId, showError));
    if (!template || !target) {
        return;
    }

    const { createArtefact } = await api.query(CreateArtefactDocument, {
        input: { file, ...lines, template: template.id, templatedFields, trackable: component.componentId }
    });
    store.scheduleRefresh();
    if (target.issue) {
        await attachArtefact(api, createArtefact.artefact.id, target.issue);
        issues.issueChanged(target.issue.id);
    }
    const attached = target.issue ? ` and attached to “${target.issue.title}”` : "";
    vscode.window.setStatusBarMessage(`Artefact created for ${linesLabel(lines)}${attached}`, 5000);
}

async function attachArtefact(api: GropiusApi, artefact: string, issue: ArtefactIssue): Promise<void> {
    try {
        await api.query(AttachArtefactDocument, { artefact, issue: issue.id });
    } catch (error) {
        throw new Error(
            `The artefact was created, but could not be attached to “${issue.title}”: ${errorMessage(error)}`,
            { cause: error }
        );
    }
}

async function checkPermission(api: GropiusApi, component: MappedComponent): Promise<void> {
    const { node } = await api.query(ArtefactPermissionDocument, { component: component.componentId });
    if (node?.__typename !== "Component" || !node.hasPermission) {
        throw new Error(`You are not allowed to create artefacts for ${component.name}.`);
    }
}

async function loadTemplates(api: GropiusApi): Promise<Template[]> {
    const load = async (after?: string | null) =>
        (await api.query(ArtefactTemplateChoicesDocument, { after })).artefactTemplates;
    const templates = await allNodes(await load(), load);
    if (templates.length === 0) {
        throw new Error("There is no template for artefacts yet. An administrator can create one.");
    }
    return templates;
}

async function pickTemplate(templates: Template[]): Promise<Template | undefined> {
    if (templates.length === 1) {
        return templates[0];
    }
    const items = templates.map((template) => ({ label: template.name, description: template.description, template }));
    return (await vscode.window.showQuickPick(items, { title: "Template of the Artefact" }))?.template;
}

/** @returns undefined if the user cancelled */
async function askFields(template: Template): Promise<JsonFieldInput[] | undefined> {
    const fields: JsonFieldInput[] = [];
    for (const { name, value: schema } of template.templateFieldSpecifications as {
        name: string;
        value: FieldSchema;
    }[]) {
        if (isRequired(schema)) {
            const value = await askField(name, schema);
            if (value === undefined) {
                return undefined;
            }
            fields.push({ name, value });
        }
    }
    return fields;
}

async function askField(name: string, schema: FieldSchema): Promise<unknown> {
    const title = `${name} of the Artefact`;
    const choices = fieldChoices(schema);
    if (choices) {
        return (await vscode.window.showQuickPick(choices, { title, ignoreFocusOut: true }))?.value;
    }
    const text = await vscode.window.showInputBox({
        title,
        prompt: schema.metadata?.description,
        ignoreFocusOut: true,
        validateInput: (input) => {
            try {
                parseFieldValue(input, schema);
                return undefined;
            } catch (error) {
                return errorMessage(error);
            }
        }
    });
    return text === undefined ? undefined : parseFieldValue(text, schema);
}

/** @returns undefined if the user cancelled */
async function pickTarget(
    api: GropiusApi,
    { componentId }: MappedComponent,
    currentIssueId: string | undefined,
    showError: (error: unknown) => void
): Promise<{ issue: ArtefactIssue | undefined } | undefined> {
    const current = currentIssueId && (await attachableIssue(api, currentIssueId, componentId));
    const items = [
        ...(current ? [{ label: current.title, description: "the shown issue", target: current }] : []),
        { label: "$(search) Search an Issue…", target: "search" as const },
        { label: "$(circle-slash) No Issue", target: "none" as const }
    ];
    const target = (await vscode.window.showQuickPick(items, { title: "Attach the Artefact to" }))?.target;
    if (target === undefined) {
        return undefined;
    }
    if (target === "none") {
        return { issue: undefined };
    }
    const issue = target === "search" ? await searchIssue(api, componentId, showError) : target;
    return issue && { issue };
}

/** An artefact can only be attached to an issue of its own component */
async function attachableIssue(api: GropiusApi, issue: string, component: string): Promise<ArtefactIssue | undefined> {
    const { node } = await api.query(ArtefactAttachableIssueDocument, { issue, component });
    return node?.__typename === "Issue" && node.hasPermission && node.trackables.nodes.length > 0
        ? toArtefactIssue(node)
        : undefined;
}
