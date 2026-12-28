import { describe, expect, it } from "vitest";
import { fieldChoices, isRequired, parseFieldValue } from "../../../src/extension/artefacts/fieldValues";

describe("templated fields", () => {
    it("only requires what cannot be empty", () => {
        expect(isRequired({ type: "string" })).toBe(true);
        expect(isRequired({ type: "string", nullable: true })).toBe(false);
        expect(isRequired({ metadata: { description: "anything" } })).toBe(false);
    });

    it("offers choices", () => {
        expect(fieldChoices({ enum: ["a", "b"] })?.map(({ value }) => value)).toEqual(["a", "b"]);
        expect(fieldChoices({ type: "boolean" })?.map(({ value }) => value)).toEqual([true, false]);
        expect(fieldChoices({ type: "string" })).toBeUndefined();
    });

    it("reads values", () => {
        expect(parseFieldValue(" x ", { type: "string" })).toBe(" x ");
        expect(parseFieldValue("-5", { type: "int32" })).toBe(-5);
        expect(parseFieldValue("1.5", { type: "float64" })).toBe(1.5);
        expect(parseFieldValue("2025-01-31", { type: "timestamp" })).toBe("2025-01-31T00:00:00.000Z");
        expect(parseFieldValue("[1]", { elements: { type: "int8" } })).toEqual([1]);
    });

    it.each([
        ["", { type: "int32" }],
        ["1.5", { type: "int32" }],
        ["-1", { type: "uint8" }],
        ["300", { type: "uint8" }],
        ["x", { type: "float64" }],
        ["soon", { type: "timestamp" }],
        ["{", { properties: {} }]
    ])("refuses %s for %o", (text, schema) => {
        expect(() => parseFieldValue(text, schema)).toThrow(/^Enter/);
    });
});
