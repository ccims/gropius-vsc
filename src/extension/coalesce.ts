import type * as vscode from "vscode";

const DELAY = 300;

/** Runs something once for several requests that come shortly after each other, like all effects of one change */
export class Coalesced implements vscode.Disposable {
    private timer: NodeJS.Timeout | undefined;

    constructor(private readonly run: () => void) {}

    request(): void {
        clearTimeout(this.timer);
        this.timer = setTimeout(this.run, DELAY);
    }

    dispose(): void {
        clearTimeout(this.timer);
    }
}
