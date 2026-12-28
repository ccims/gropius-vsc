import type * as vscode from "vscode";
import { NotSignedInError } from "../services";
import type { GropiusApi, Session } from "../services";

export function registerApi(_session: Session, _log: vscode.LogOutputChannel): GropiusApi {
    const notSignedIn = async () => {
        throw new NotSignedInError("Not signed in");
    };
    return { query: notSignedIn, fetch: notSignedIn };
}
