import { describe, expect, it } from "vitest";
import { isInsecure, normalizeUrl } from "../../../src/extension/auth/server";

describe("normalizeUrl", () => {
    it.each([
        ["https://gropius.example.org/", "https://gropius.example.org"],
        [" gropius.example.org ", "https://gropius.example.org"],
        ["https://example.org/gropius/?a=1#b", "https://example.org/gropius"],
        ["http://localhost:4200", "http://localhost:4200"]
    ])("%s", (input, expected) => expect(normalizeUrl(input)).toBe(expected));

    it.each(["", "ftp://example.org", "https://", "https://user:password@example.org"])("refuses '%s'", (input) =>
        expect(() => normalizeUrl(input)).toThrow()
    );
});

describe("isInsecure", () => {
    it.each(["https://example.org", "http://localhost:4200", "http://127.0.0.1", "http://[::1]:80"])("%s", (url) =>
        expect(isInsecure(url)).toBe(false)
    );
    it.each(["http://example.org", "http://localhost.example.org", "http://127.0.0.1.example.org"])("not %s", (url) =>
        expect(isInsecure(url)).toBe(true)
    );
});
