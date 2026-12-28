/** The parts of a JSON Type Definition (https://jsontypedef.com) that matter for an input */
interface Schema {
    nullable?: boolean;
    type?: string;
    enum?: string[];
    ref?: string;
    definitions?: Record<string, Schema>;
    properties?: Record<string, Schema>;
    elements?: Schema;
    values?: Schema;
    optionalProperties?: Record<string, Schema>;
    discriminator?: string;
    metadata?: { description?: unknown };
}

export type FieldKind = "text" | "number" | "time" | "choice" | "boolean" | "json";

export interface FieldInput {
    kind: FieldKind;
    /** Whether the field needs a value */
    required: boolean;
    /** Of a choice */
    options: string[];
    /** Only for numbers */
    integer: boolean;
    description: string | undefined;
}

/** How a templated field is entered. Lists, groups and other nested values are entered as JSON. */
export function fieldInput(specification: unknown): FieldInput {
    const schema = resolve(specification as Schema);
    const description = schema.metadata?.description;
    return {
        kind: kindOf(schema),
        required: !acceptsNull(schema),
        options: schema.enum ?? [],
        integer: /^u?int/.test(schema.type ?? ""),
        description: typeof description === "string" ? description : undefined
    };
}

/** @returns null if the user has to enter something or may leave it empty */
export function initialValue(specification: unknown): unknown {
    const root = specification as Schema;
    return initial(root, root);
}

function initial(definition: Schema, root: Schema, depth = 0): unknown {
    const schema = resolve(definition, root);
    if (acceptsNull(schema) || depth > 5) {
        return null;
    }
    if (schema.properties) {
        return Object.fromEntries(
            Object.entries(schema.properties).map(([name, property]) => [name, initial(property, root, depth + 1)])
        );
    }
    return schema.elements ? [] : schema.values ? {} : null;
}

function resolve(schema: Schema, root = schema): Schema {
    const target = schema.ref === undefined ? undefined : root.definitions?.[schema.ref];
    return target ? { ...resolve(target, root), nullable: schema.nullable || target.nullable } : schema;
}

/** The empty schema allows every value */
function acceptsNull(schema: Schema): boolean {
    const { type, enum: options, properties, optionalProperties, elements, values, discriminator, ref } = schema;
    return (
        schema.nullable ||
        !(type || options || properties || optionalProperties || elements || values || discriminator || ref)
    );
}

function kindOf(schema: Schema): FieldKind {
    if (schema.enum) {
        return "choice";
    }
    switch (schema.type) {
        case undefined:
            return "json";
        case "string":
            return "text";
        case "boolean":
            return "boolean";
        case "timestamp":
            return "time";
        default:
            return "number";
    }
}
