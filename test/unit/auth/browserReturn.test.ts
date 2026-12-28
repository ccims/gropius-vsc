import { expect, it } from "vitest";
import { isOnComputerOfUser } from "../../../src/extension/auth/browserReturn";

it.each([
    "vscode://ccims.gropius-vsc/signed-in?windowId=1",
    "vscodium://ccims.gropius-vsc/signed-in",
    "http://localhost:9999/callback?vscode-reqid=1",
    "http://127.0.0.1:9999/callback",
    "https://[::1]/callback"
])("the browser can return to %s", (address) => expect(isOnComputerOfUser(address)).toBe(true));

it.each([
    "https://code.example.org/callback",
    "http://192.168.0.2:9999/callback",
    "http://localhost.example.org/callback",
    "other-editor://ccims.gropius-vsc/signed-in"
])("the browser cannot return to %s", (address) => expect(isOnComputerOfUser(address)).toBe(false));
