import { expect, test } from "vitest";
import manifest from "../../package.json";

test("only the commands to sign in are offered while nobody is signed in", () => {
    const offered = manifest.contributes.commands.filter(
        ({ enablement }) => !enablement?.split(" && ").includes("gropius.signedIn")
    );
    expect(offered.map(({ command }) => command)).toEqual(["gropius.setUp", "gropius.signIn"]);
});
