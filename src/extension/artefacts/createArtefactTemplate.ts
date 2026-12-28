import * as vscode from "vscode";
import { CanCreateArtefactTemplatesDocument, CreateArtefactTemplateDocument } from "../../gql/graphql";
import type { GropiusApi } from "../services";
import type { FieldSchema } from "./fieldValues";

interface Field {
    name: string;
    value: FieldSchema;
}

const fieldTypes: (vscode.QuickPickItem & { type: string })[] = [
    { label: "Text", type: "string" },
    { label: "Whole number", type: "int32" },
    { label: "Number", type: "float64" },
    { label: "Yes or no", type: "boolean" },
    { label: "Date", type: "timestamp" },
    { label: "Choice", description: "one of several values", type: "enum" }
];

export async function createArtefactTemplate(api: GropiusApi): Promise<void> {
    if (!(await api.query(CanCreateArtefactTemplatesDocument)).hasGlobalPermission) {
        throw new Error("You are not allowed to create templates.");
    }
    const name = await askName("Name of the Artefact Template", []);
    if (name === undefined) {
        return;
    }
    const description = await vscode.window.showInputBox({ title: `Description of ${name}`, ignoreFocusOut: true });
    if (description === undefined) {
        return;
    }
    const fields = await editFields(name);
    if (!fields) {
        return;
    }
    await api.query(CreateArtefactTemplateDocument, {
        input: { name, description, isAbstract: false, templateFieldSpecifications: fields }
    });
    vscode.window.setStatusBarMessage(`Artefact template ${name} created`, 5000);
}

/** @returns the fields when the user is done with them, undefined if the user cancelled */
async function editFields(templateName: string): Promise<Field[] | undefined> {
    const fields: Field[] = [];
    for (;;) {
        const choice = await vscode.window.showQuickPick(
            [
                { label: "$(check) Create Template", action: "create" as const },
                { label: "$(add) Add a Field…", action: "add" as const },
                ...fields.map((field) => ({
                    label: field.name,
                    description: describe(field.value),
                    detail: "Select to remove",
                    action: field
                }))
            ],
            { title: `Fields of ${templateName}`, ignoreFocusOut: true }
        );
        if (!choice) {
            return undefined;
        }
        if (choice.action === "create") {
            return fields;
        }
        if (choice.action === "add") {
            const field = await askField(fields.map(({ name }) => name));
            if (field) {
                fields.push(field);
            }
        } else {
            fields.splice(fields.indexOf(choice.action), 1);
        }
    }
}

async function askField(usedNames: string[]): Promise<Field | undefined> {
    const name = await askName("Name of the Field", usedNames);
    if (name === undefined) {
        return undefined;
    }
    const options = { title: `Type of ${name}`, ignoreFocusOut: true };
    const type = (await vscode.window.showQuickPick(fieldTypes, options))?.type;
    const schema = type === "enum" ? await askValues(name) : type && { type };
    if (!schema) {
        return undefined;
    }
    const required = await vscode.window.showQuickPick(
        [
            { label: "Optional", nullable: true },
            { label: "Required", nullable: false }
        ],
        { title: `Is ${name} required?`, ignoreFocusOut: true }
    );
    return required && { name, value: required.nullable ? { ...schema, nullable: true } : schema };
}

async function askValues(name: string): Promise<FieldSchema | undefined> {
    const text = await vscode.window.showInputBox({
        title: `Values of ${name}`,
        prompt: "Separated by commas",
        ignoreFocusOut: true,
        validateInput: (input) => (splitValues(input).length === 0 ? "Enter at least one value" : undefined)
    });
    return text === undefined ? undefined : { enum: splitValues(text) };
}

function splitValues(text: string): string[] {
    return [...new Set(text.split(",").map((value) => value.trim()))].filter((value) => value !== "");
}

async function askName(title: string, used: string[]): Promise<string | undefined> {
    const name = await vscode.window.showInputBox({
        title,
        ignoreFocusOut: true,
        validateInput: (input) => {
            const trimmed = input.trim();
            if (trimmed === "") {
                return "Enter a name";
            }
            return used.some((other) => other.toLowerCase() === trimmed.toLowerCase())
                ? "This name is already used"
                : undefined;
        }
    });
    return name?.trim();
}

function describe(schema: FieldSchema): string {
    const label = schema.enum ? schema.enum.join(", ") : fieldTypes.find(({ type }) => type === schema.type)?.label;
    return `${label}${schema.nullable ? "" : ", required"}`;
}
