import * as vscode from "vscode";
import { DeleteArtefactDocument, UpdateArtefactLinesDocument } from "../../gql/graphql";
import { errorMessage } from "../../shared/rpc";
import { accountOf } from "../account";
import { Coalesced } from "../coalesce";
import { uriKey } from "../mapping/uris";
import { NotSignedInError } from "../services";
import type { Services } from "../services";
import { parseArtefactUrl, resolveArtefact } from "./addresses";
import type { ArtefactAddress } from "./addresses";
import { loadArtefacts } from "./artefactLoader";
import { fileExists } from "./files";
import { changesLineCount, toTextChange } from "./lineShift";
import { LineTracker } from "./lineTracker";
import { sameLines } from "./model";
import type { Artefact, LineRange, PlacedArtefact } from "./model";

/** The artefacts of all mapped components by file, and where their lines are while the files are edited */
export class ArtefactStore implements vscode.Disposable {
    private readonly changeEmitter = new vscode.EventEmitter<void>();
    /** Artefacts, or the lines of artefacts, changed */
    readonly onDidChange = this.changeEmitter.event;
    private readonly tracker = new LineTracker();
    private readonly disposables: vscode.Disposable[];
    private files = new Map<string, Artefact[]>();
    /** Whose artefacts these are */
    private account: string | undefined;
    private lastRefresh = 0;
    private readonly refreshSoon = new Coalesced(() => void this.refresh());
    private failed = false;

    constructor(private readonly services: Pick<Services, "api" | "log" | "mapping" | "session" | "issues">) {
        const scheduleRefresh = () => this.scheduleRefresh();
        this.disposables = [
            this.changeEmitter,
            this.refreshSoon,
            services.mapping.onDidChange(scheduleRefresh),
            services.session.onDidChange(scheduleRefresh),
            services.issues.onDidChangeIssue(({ part }) => part !== "comments" && this.scheduleRefresh()),
            vscode.workspace.onDidChangeTextDocument((event) => this.textChanged(event)),
            vscode.workspace.onDidCloseTextDocument(({ uri, isClosed }) => {
                // a file with another language is "closed" and opened again
                if (isClosed && this.tracker.forget(uriKey(uri))) {
                    this.changeEmitter.fire();
                }
            })
        ];
        scheduleRefresh();
    }

    at(uri: vscode.Uri): PlacedArtefact[] {
        const file = uriKey(uri);
        return (this.files.get(file) ?? []).map((artefact) => ({
            ...artefact,
            current: this.tracker.current(file, artefact)
        }));
    }

    atLine(uri: vscode.Uri, line: number): PlacedArtefact[] {
        return this.at(uri).filter(({ current }) => !current || (current.from <= line && line <= current.to));
    }

    /** The artefacts of a file whose lines in the saved file are not those on the server */
    moved(document: vscode.TextDocument): PlacedArtefact[] {
        return document.isDirty
            ? []
            : this.at(document.uri).filter(({ editable, lines, current }) => editable && !sameLines(lines, current));
    }

    /** Only moves the artefact here, {@link storeLines} writes it to the server */
    move(uri: vscode.Uri, artefact: PlacedArtefact, lines: LineRange): void {
        this.tracker.move(uriKey(uri), artefact, lines);
        this.changeEmitter.fire();
    }

    /** Writes where the lines are now to the server */
    async storeLines(artefacts: PlacedArtefact[]): Promise<void> {
        const results = await Promise.allSettled(
            artefacts.map(async ({ id, current }) => {
                if (current) {
                    await this.services.api.query(UpdateArtefactLinesDocument, { id, ...current });
                    this.setStoredLines(id, current);
                }
            })
        );
        this.changed(artefacts);
        const failure = results.find((result) => result.status === "rejected");
        if (failure) {
            throw failure.reason;
        }
    }

    async delete(artefact: PlacedArtefact): Promise<void> {
        await this.services.api.query(DeleteArtefactDocument, { id: artefact.id });
        for (const [file, artefacts] of this.files) {
            this.files.set(
                file,
                artefacts.filter(({ id }) => id !== artefact.id)
            );
        }
        this.changed([artefact]);
    }

    scheduleRefresh(): void {
        // what is being loaded now may already be outdated
        this.lastRefresh++;
        this.refreshSoon.request();
    }

    dispose(): void {
        this.lastRefresh++;
        vscode.Disposable.from(...this.disposables).dispose();
    }

    private changed(artefacts: PlacedArtefact[]): void {
        this.changeEmitter.fire();
        this.scheduleRefresh();
        for (const issueId of new Set(artefacts.flatMap(({ issues }) => issues.map(({ id }) => id)))) {
            this.services.issues.issueChanged({ issueId });
        }
    }

    private async refresh(): Promise<void> {
        const refresh = ++this.lastRefresh;
        const account = accountOf(this.services.session);
        try {
            const files = await this.load();
            if (refresh === this.lastRefresh) {
                this.failed = false;
                this.show(files, account);
            }
        } catch (error) {
            if (refresh !== this.lastRefresh) {
                return;
            }
            if (error instanceof NotSignedInError || account !== this.account) {
                this.show(new Map(), account);
            }
            if (error instanceof NotSignedInError) {
                return;
            }
            this.services.log.error("Artefacts could not be loaded", errorMessage(error));
            // happens in the background: not again with every try
            if (!this.failed) {
                this.failed = true;
                void vscode.window.showErrorMessage(`The artefacts could not be loaded: ${errorMessage(error)}`);
            }
        }
    }

    private show(files: Map<string, Artefact[]>, account: string | undefined): void {
        this.files = files;
        this.account = account;
        this.changeEmitter.fire();
    }

    private async load(): Promise<Map<string, Artefact[]>> {
        const { components } = this.services.mapping;
        const artefacts = await loadArtefacts(this.services.api, [
            ...new Set(components.map(({ componentId }) => componentId))
        ]);
        const files = new Map<string, Artefact[]>();
        await Promise.all(
            artefacts.map(async (artefact) => {
                const address = parseArtefactUrl(artefact.file, artefact.trackableId, components);
                for (const uri of await filesOf(address)) {
                    const file = uriKey(uri);
                    files.set(file, [...(files.get(file) ?? []), artefact]);
                }
            })
        );
        return files;
    }

    private setStoredLines(id: string, lines: LineRange): void {
        for (const artefacts of this.files.values()) {
            for (const artefact of artefacts.filter((artefact) => artefact.id === id)) {
                artefact.lines = lines;
            }
        }
        this.tracker.stored(id, lines);
    }

    private textChanged({ document, contentChanges, reason }: vscode.TextDocumentChangeEvent): void {
        const file = uriKey(document.uri);
        const artefacts = this.files.get(file);
        if (!artefacts) {
            return;
        }
        const isUndo = reason === vscode.TextDocumentChangeReason.Undo;
        const changes = contentChanges.map(toTextChange);
        this.tracker.change(file, artefacts, changes, isUndo);
        // without a changed text the file became dirty or clean, which decides if moved lines can be stored
        if (changes.length === 0 || changes.some(changesLineCount)) {
            this.changeEmitter.fire();
        }
    }
}

/** Files at a portable address are not looked up: they can also appear later, for example with another branch */
async function filesOf(address: ArtefactAddress): Promise<vscode.Uri[]> {
    if (address.kind === "file" && address.portable) {
        return address.candidates;
    }
    const file = await resolveArtefact(address, fileExists);
    return file ? [file] : [];
}
