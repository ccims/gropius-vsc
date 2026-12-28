// @vitest-environment jsdom
import { mount } from "@vue/test-utils";
import { describe, expect, test } from "vitest";
import { h, nextTick, ref } from "vue";
import TemplatedFieldInput from "../../../src/webview/ui/TemplatedFieldInput.vue";
import { fieldInput, initialValue } from "../../../src/webview/ui/templatedField";

describe("fieldInput", () => {
    test.each([
        [{ type: "string" }, { kind: "text", required: true }],
        [
            { type: "uint8", nullable: true },
            { kind: "number", required: false, integer: true }
        ],
        [{ type: "float64" }, { kind: "number", integer: false }],
        [{ enum: ["a", "b"] }, { kind: "choice", options: ["a", "b"] }],
        [{ elements: { type: "string" } }, { kind: "json", required: true }],
        [{}, { kind: "json", required: false }],
        [
            { ref: "x", nullable: true, definitions: { x: { type: "boolean" } } },
            { kind: "boolean", required: false }
        ]
    ])("%j", (schema, expected) => {
        expect(fieldInput(schema)).toMatchObject(expected);
    });

    test("proposes the structure of groups", () => {
        const system = { type: "string" };
        expect(initialValue({ properties: { system, browsers: { elements: system } } })).toEqual({
            system: null,
            browsers: []
        });
        expect(initialValue({ properties: { system }, nullable: true })).toBeNull();
    });
});

describe("TemplatedFieldInput", () => {
    const mountField = (schema: unknown, modelValue: unknown = null) =>
        mount(TemplatedFieldInput, { props: { schema, modelValue } });
    const lastValue = (wrapper: ReturnType<typeof mountField>) => wrapper.emitted("update:modelValue")?.at(-1)?.[0];

    test("numbers, choices and yes or no have the right type", async () => {
        const number = mountField({ type: "float64" });
        await number.find("input").setValue("1.5");
        await number.find("input").trigger("change");
        expect(lastValue(number)).toBe(1.5);

        const choice = mountField({ enum: ["minor", "major"] });
        await choice.find("select").setValue("major");
        expect(lastValue(choice)).toBe("major");

        const boolean = mountField({ type: "boolean" });
        await boolean.find("select").setValue("false");
        expect(lastValue(boolean)).toBe(false);
    });

    test("a time is shown in the time zone of the user and stored with it", async () => {
        const time = "2026-03-01T10:30:00.000Z";
        const wrapper = mountField({ type: "timestamp" }, time);
        const input = wrapper.find("input");
        expect(new Date(input.element.value).toISOString()).toBe(time);
        await input.setValue("");
        await input.trigger("change");
        expect(lastValue(wrapper)).toBeNull();
    });

    test("JSON stays as it is typed", async () => {
        const value = ref<unknown>(["a"]);
        const parent = () =>
            h(TemplatedFieldInput, {
                schema: { elements: { type: "string" } },
                modelValue: value.value,
                "onUpdate:modelValue": (entered: unknown) => (value.value = entered)
            });
        const { element } = mount(parent).find("textarea");
        const texts = ["", "[", '["b', '["b"]', '["b" ]'];
        for (const text of texts) {
            element.value = text;
            element.dispatchEvent(new Event("input"));
            await nextTick();
            expect(element.value).toBe(text);
        }
        expect(value.value).toEqual(["b"]);
        value.value = [];
        await nextTick();
        expect(element.value).toBe("[]");
    });

    test("invalid JSON has no value", async () => {
        const wrapper = mountField({ elements: { type: "string" } }, []);
        await wrapper.find("textarea").setValue('["a"');
        expect(lastValue(wrapper)).toBeUndefined();
        await wrapper.find("textarea").setValue('["a"]');
        expect(lastValue(wrapper)).toEqual(["a"]);
    });
});
