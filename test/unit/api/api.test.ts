import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { registerApi } from "../../../src/extension/api/api";
import { NotSignedInError } from "../../../src/extension/services";
import type { GropiusApi, Session } from "../../../src/extension/services";
import { CurrentUserDocument } from "../../../src/gql/graphql";
import { silentLog } from "../auth/environment";
import { FakeGropius } from "../auth/fakeGropius";
import { env } from "../vscode";

let gropius: FakeGropius;
let tokens: string[];
let session: Session;
let api: GropiusApi;

beforeEach(async () => {
    gropius = await new FakeGropius().start();
    gropius.accessTokens.add("valid");
    tokens = ["valid"];
    session = {
        url: gropius.url,
        accessToken: async () => tokens[0],
        invalidate: vi.fn(() => void tokens.shift())
    } as unknown as Session;
    api = registerApi(session, silentLog);
});

afterEach(async () => {
    env.remoteName = undefined;
    await gropius.stop();
});

it("returns the data", async () => {
    expect((await api.query(CurrentUserDocument)).currentUser?.username).toBe("alice");
});

it("gets another token once if the server rejects it", async () => {
    tokens = ["old", "valid"];
    await api.query(CurrentUserDocument);
    expect(session.invalidate).toHaveBeenCalledExactlyOnceWith("old");
    tokens = ["old", "older", "valid"];
    await expect(api.query(CurrentUserDocument)).rejects.toThrow("Invalid jwt");
    tokens = ["old", "valid"];
    expect((await api.fetch("/api/attachments/1")).status).toBe(200);
});

it("throws the messages of the server, without another try for a missing permission", async () => {
    const error = {
        message: "Exception while fetching data (/currentUser) : No permission",
        path: ["currentUser"],
        extensions: { status: 403 }
    };
    gropius.graphql = () => ({ data: null, errors: [error, error] });
    await expect(api.query(CurrentUserDocument)).rejects.toThrow(/^No permission$/);
    expect(session.invalidate).not.toHaveBeenCalled();
});

it("explains other failures", async () => {
    gropius.unavailable = true;
    await expect(api.query(CurrentUserDocument)).rejects.toThrow("status code 502");
    await gropius.stop();
    await expect(api.query(CurrentUserDocument)).rejects.toThrow(/There is no connection to .*ECONNREFUSED/);
    tokens = [];
    await expect(api.query(CurrentUserDocument)).rejects.toThrow(NotSignedInError);
});

it("explains that localhost is the remote computer", async () => {
    env.remoteName = "ssh-remote";
    await gropius.stop();
    await expect(api.query(CurrentUserDocument)).rejects.toThrow("127.0.0.1 is the remote computer");
});

it("sends the token to no other server", async () => {
    for (const path of [".example.org/", "@example.org/", "https://example.org/", "example"]) {
        await expect(api.fetch(path)).rejects.toThrow();
    }
    expect(gropius.requests).toEqual([]);
});
