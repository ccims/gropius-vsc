/** The value of a templated field as one line of text */
export function readableValue(value: unknown): string {
    if (value == null) {
        return "–";
    }
    if (Array.isArray(value)) {
        return value.map(readableValue).join(", ");
    }
    if (typeof value === "object") {
        return Object.entries(value)
            .map(([name, part]) => `${name}: ${readableValue(part)}`)
            .join("; ");
    }
    if (typeof value === "boolean") {
        return value ? "Yes" : "No";
    }
    return String(value);
}
