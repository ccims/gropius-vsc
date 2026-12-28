import { afterEach, describe, expect, it, vi } from "vitest";
import { CallbackServer, ForeignCallbackError, readCallback } from "../../../src/extension/auth/callback";
import { OAuthError, REDIRECT_URI } from "../../../src/extension/auth/oauth";

describe("readCallback", () => {
    it("returns the code", () => expect(readCallback(`${REDIRECT_URI}?code=a&state=s`, "s")).toBe("a"));

    it.each([
        `${REDIRECT_URI}?code=a&state=other`,
        `${REDIRECT_URI}?code=a`,
        `${REDIRECT_URI}?state=s`,
        `${REDIRECT_URI}?error=e&state=other`,
        "https://example.org/callback?code=a&state=s",
        "nonsense"
    ])("refuses %s", (address) => expect(() => readCallback(address, "s")).toThrow(ForeignCallbackError));

    it("reports the error of the login service, which has no state", () =>
        expect(() => readCallback(`${REDIRECT_URI}?error=e&error_description=Not+allowed`, "s")).toThrow(
            new OAuthError("Not allowed")
        ));
});

describe("CallbackServer", () => {
    let server: CallbackServer | undefined;
    afterEach(() => server?.dispose());

    it("passes the code on, but nothing of another attempt", async () => {
        const onResult = vi.fn();
        server = await CallbackServer.start("s", onResult);
        expect((await fetch(`${REDIRECT_URI}?code=a&state=other`)).status).toBe(400);
        expect((await fetch(new URL("/", REDIRECT_URI))).status).toBe(404);
        expect(onResult).not.toHaveBeenCalled();
        const response = await fetch(`${REDIRECT_URI}?code=a&state=s`);
        expect(await response.text()).toContain("You can close this tab");
        expect(onResult).toHaveBeenCalledExactlyOnceWith("a");
    });

    it("escapes what is in the address", async () => {
        server = await CallbackServer.start("s", () => undefined);
        const response = await fetch(`${REDIRECT_URI}?error=e&error_description=<script>`);
        expect(await response.text()).not.toContain("<script>");
    });

    it("fails if the port is in use", async () => {
        server = await CallbackServer.start("s", () => undefined);
        await expect(CallbackServer.start("t", () => undefined)).rejects.toThrow("EADDRINUSE");
    });
});
