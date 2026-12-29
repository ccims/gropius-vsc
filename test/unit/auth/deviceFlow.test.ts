import { setTimeout as sleep } from "node:timers/promises";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { waitForApproval } from "../../../src/extension/auth/deviceFlow";
import { FakeGropius } from "./fakeGropius";

vi.mock("node:timers/promises", () => ({ setTimeout: vi.fn(async () => undefined) }));

let gropius: FakeGropius;

beforeEach(async () => {
    vi.mocked(sleep).mockClear();
    gropius = await new FakeGropius().start();
});

afterEach(() => gropius.stop());

function wait(expiresIn = 600_000) {
    const device = { deviceCode: "d", userCode: "", expiresAt: Date.now() + expiresIn, intervalMs: 5000 };
    return waitForApproval(gropius.url, device, new AbortController().signal);
}

it("waits as long as the login service demands", async () => {
    gropius.deviceAnswers = ["authorization_pending", "slow_down", "authorization_pending"];
    expect(gropius.accessTokens).toContain((await wait()).accessToken);
    expect(vi.mocked(sleep).mock.calls.map(([time]) => time)).toEqual([5000, 5000, 10_000, 10_000]);
});

it("goes on after a lost connection", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValueOnce(new TypeError("fetch failed"));
    expect(gropius.accessTokens).toContain((await wait()).accessToken);
});

it.each([
    ["access_denied", "rejected"],
    ["expired_token", "expired"],
    ["invalid_grant", "invalid_grant"]
])("ends with %s", async (answer, message) => {
    gropius.deviceAnswers = ["authorization_pending", answer];
    await expect(wait()).rejects.toThrow(message);
});

it("does not ask any more after the code has expired", async () => {
    await expect(wait(-1)).rejects.toThrow("expired");
    expect(gropius.requests).toEqual([]);
});
