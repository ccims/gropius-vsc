import { beforeEach, expect, test, vi } from "vitest";
import * as vscode from "vscode";
import { componentUrl, issueUrl, openLink } from "../../src/extension/webAddresses";

const openExternal = vi.spyOn(vscode.env, "openExternal");
const server = { url: "https://g.example/sub" };

beforeEach(() => void openExternal.mockClear());

test("hands over the address as it is, encoded characters may have another meaning", async () => {
    const links = ["https://example.org/a/tree/feature%2Ffoo?x=a%26b%3Dc&u=1", "mailto:a@example.org?subject=a%26b"];
    for (const link of links) {
        await openLink(server, link);
    }
    expect(openExternal.mock.calls).toEqual(links.map((link) => [link]));
});

test("opens attachments in the frontend, but nothing that is no address of the web", async () => {
    for (const link of ["command:gropius.signOut", "file:///etc/passwd", "vscode://extension/x", "gropius-file://a"]) {
        await openLink(server, link);
    }
    expect(openExternal).not.toHaveBeenCalled();
    await openLink(server, "gropius-attachment:0f8f-ad5b");
    expect(openExternal).toHaveBeenCalledWith("https://g.example/sub/attachments/0f8f-ad5b");
});

test("knows the pages of the frontend", () => {
    expect(componentUrl(server, "shop")).toBe(`${server.url}/components/shop`);
    expect(componentUrl(server, "shop", "v1")).toBe(`${server.url}/components/shop/versions/v1`);
    expect(issueUrl(server, { __typename: "Component", id: "shop" }, "i")).toBe(
        `${server.url}/components/shop/issues/i`
    );
    expect(issueUrl(server, { __typename: "Project", id: "all" }, "i")).toBe(`${server.url}/projects/all/issues/i`);
});
