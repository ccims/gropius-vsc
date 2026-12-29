/** The part of a JSON Type Definition (https://jsontypedef.com) that decides how a value is asked for */
export interface FieldSchema {
    nullable?: boolean;
    type?: string;
    enum?: string[];
    metadata?: { description?: string };
    [form: string]: unknown;
}

const integerRanges: Record<string, [number, number]> = {
    int8: [-(2 ** 7), 2 ** 7 - 1],
    uint8: [0, 2 ** 8 - 1],
    int16: [-(2 ** 15), 2 ** 15 - 1],
    uint16: [0, 2 ** 16 - 1],
    int32: [-(2 ** 31), 2 ** 31 - 1],
    uint32: [0, 2 ** 32 - 1]
};

export function isRequired(schema: FieldSchema): boolean {
    // the empty form accepts everything
    const forms = Object.keys(schema).filter((key) => key !== "metadata" && key !== "definitions");
    return schema.nullable !== true && forms.length > 0;
}

/** @returns the values to choose from, undefined if any text can be entered */
export function fieldChoices(schema: FieldSchema): { label: string; value: unknown }[] | undefined {
    if (schema.enum) {
        return schema.enum.map((value) => ({ label: value, value }));
    }
    if (schema.type === "boolean") {
        return [
            { label: "Yes", value: true },
            { label: "No", value: false }
        ];
    }
    return undefined;
}

/** @throws {Error} with an explanation for the user if the text does not fit to the type */
export function parseFieldValue(text: string, { type }: FieldSchema): unknown {
    if (type === "string") {
        return text;
    }
    if (type === "timestamp") {
        const time = Date.parse(text);
        if (Number.isNaN(time)) {
            throw new Error("Enter a date, for example 2025-01-31 or 2025-01-31T12:00Z");
        }
        return new Date(time).toISOString();
    }
    if (type !== undefined) {
        const value = text.trim() === "" ? NaN : Number(text);
        const range = integerRanges[type];
        if (range && !(Number.isInteger(value) && range[0] <= value && value <= range[1])) {
            throw new Error(`Enter a whole number from ${range[0]} to ${range[1]}`);
        }
        if (!Number.isFinite(value)) {
            throw new Error("Enter a number");
        }
        return value;
    }
    try {
        return JSON.parse(text);
    } catch {
        throw new Error("Enter the value as JSON");
    }
}
