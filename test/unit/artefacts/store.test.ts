import { afterEach, beforeEach, expect, it, vi } from "vitest";
import * as vscode from "vscode";
import { ArtefactStore } from "../../../src/extension/artefacts/artefactStore";
import { ArtefactCursor } from "../../../src/extension/artefacts/cursor";
import { ArtefactMover } from "../../../src/extension/artefacts/moveArtefact";
import type { IssueChange, MappedComponent, Services } from "../../../src/extension/services";
import * as stub from "../vscode";

const uri = vscode.Uri.file("/shop/a.ts");
const [closed, changedText, saved, editorChanged, selectionChanged] = Array.from(
    { length: 5 },
    () => new stub.EventEmitter<unknown>()
);
const showError = vi.spyOn(vscode.window, "showErrorMessage");
const executeCommand = vi.spyOn(vscode.commands, "executeCommand");
const document = { uri, isDirty: false, isClosed: false, lineCount: 20 };
let mover: ArtefactMover;

beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    document.isClosed = false;
    Object.assign(vscode.workspace, {
        textDocuments: [document],
        onDidChangeTextDocument: changedText.event,
        onDidCloseTextDocument: closed.event,
        onDidSaveTextDocument: saved.event
    });
    const position = (line: number) => ({ line, translate: (by: number) => position(line + by) });
    Object.assign(vscode.window, {
        activeTextEditor: { document, selection: { active: position(3) }, revealRange: vi.fn() },
        onDidChangeActiveTextEditor: editorChanged.event,
        onDidChangeTextEditorSelection: selectionChanged.event,
        createStatusBarItem: () => ({ hide: vi.fn(), show: vi.fn(), dispose: vi.fn() }),
        setStatusBarMessage: vi.fn()
    });
});
afterEach(() => {
    mover?.dispose();
    vi.useRealTimers();
});

async function open({ from, to }: { from: number | null; to: number | null }) {
    const [mappingChanged, sessionChanged] = [new vscode.EventEmitter<void>(), new vscode.EventEmitter<void>()];
    const issueChanged = new vscode.EventEmitter<IssueChange>();
    const session = { url: "https://g", user: { id: "alice" } };
    const page = { hasNextPage: false };
    const artefact = { id: "1", file: "gropius-file://shop/a.ts", from, to, issues: { nodes: [], pageInfo: page } };
    const answer = async (_document: unknown, _variables: unknown): Promise<unknown> => ({
        components: {
            nodes: [
                {
                    __typename: "Component",
                    id: "shop",
                    hasPermission: true,
                    artefacts: { nodes: [artefact], pageInfo: page }
                }
            ]
        }
    });
    const query = vi.fn(answer);
    const components = [{ componentId: "shop", uri: vscode.Uri.file("/shop") } as MappedComponent];
    const store = new ArtefactStore({
        api: { query },
        log: { error: vi.fn() },
        session: Object.assign(session, { onDidChange: sessionChanged.event }),
        mapping: { components, onDidChange: mappingChanged.event },
        issues: { onDidChangeIssue: issueChanged.event }
    } as unknown as Services);
    await vi.advanceTimersByTimeAsync(300);
    return { store, query, session, sessionChanged, issueChanged };
}

it("keeps the artefacts after an error, but not those of another account", async () => {
    const { store, query, session, sessionChanged } = await open({ from: 3, to: 5 });
    expect(store.at(uri)).toHaveLength(1);
    query.mockRejectedValue(new Error("offline"));
    sessionChanged.fire();
    await vi.advanceTimersByTimeAsync(300);
    expect(store.at(uri)).toHaveLength(1);
    session.user = { id: "bob" };
    sessionChanged.fire();
    await vi.advanceTimersByTimeAsync(300);
    expect(store.at(uri)).toEqual([]);
    expect(showError).toHaveBeenCalledTimes(1);
});

it("does not load again for comments", async () => {
    const { query, issueChanged } = await open({ from: 3, to: 5 });
    issueChanged.fire({ issueId: "a", part: "comments" });
    await vi.advanceTimersByTimeAsync(300);
    expect(query).toHaveBeenCalledTimes(1);
    issueChanged.fire({ issueId: "a" });
    await vi.advanceTimersByTimeAsync(300);
    expect(query).toHaveBeenCalledTimes(2);
});

it("keeps moved lines if the language of the file changes, until it is closed", async () => {
    const { store, query } = await open({ from: 3, to: 5 });
    mover = new ArtefactMover(store, vi.fn());
    await mover.move(vscode.window.activeTextEditor!, 1);
    closed.fire(document);
    expect(store.at(uri)[0].current).toEqual({ from: 4, to: 6 });
    await vi.advanceTimersByTimeAsync(1000);
    expect(query.mock.calls.map(([, variables]) => variables)).toContainEqual({ id: "1", from: 4, to: 6 });

    store.move(uri, store.at(uri)[0], { from: 8, to: 9 });
    document.isClosed = true;
    closed.fire(document);
    expect(store.at(uri)[0].current).toEqual({ from: 4, to: 6 });
});

it.each([
    [{ from: 3, to: 5 }, true],
    [{ from: null, to: null }, false]
])("only offers to move artefacts with lines: %o", async (lines, offered) => {
    const { store } = await open(lines);
    const cursor = new ArtefactCursor(store);
    await vi.advanceTimersByTimeAsync(100);
    expect(executeCommand).toHaveBeenCalledWith("setContext", "gropius.editableArtefactInFile", true);
    expect(executeCommand).toHaveBeenCalledWith("setContext", "gropius.editableArtefactAtCursor", offered);
    cursor.dispose();
});
