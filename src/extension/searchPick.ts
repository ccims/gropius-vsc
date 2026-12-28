import * as vscode from "vscode";
import { errorMessage } from "../shared/rpc";

const DELAY = 250;

interface SearchPickOptions<T extends vscode.QuickPickItem> {
    title: string;
    placeholder: string;
    /** Shown above the results as long as nothing is typed */
    actions?: T[];
    search(text: string): Promise<T[]>;
}

/**
 * A quick pick with items searched by the server. It stays open if a search fails, so that the user can try again.
 * @returns undefined if the user cancelled it
 */
export function searchPick<T extends vscode.QuickPickItem>(options: SearchPickOptions<T>): Promise<T | undefined> {
    const pick = vscode.window.createQuickPick<T>();
    pick.title = options.title;
    pick.placeholder = options.placeholder;
    let latest = 0;
    let timer: NodeJS.Timeout | undefined;

    const show = (text: string, results: T[]) => {
        // the server already filtered them, also by words VS Code would not find
        const items = results.map((item) => ({ ...item, alwaysShow: true }));
        pick.items = text.trim() ? items : [...(options.actions ?? []), ...items];
        pick.busy = false;
    };
    const search = async (text: string) => {
        const current = ++latest;
        pick.busy = true;
        try {
            const results = await options.search(text);
            if (current === latest) show(text, results);
        } catch (error) {
            if (current !== latest) return;
            show(text, []);
            void vscode.window.showErrorMessage(errorMessage(error));
        }
    };

    return new Promise<T | undefined>((resolve) => {
        pick.onDidChangeValue((text) => {
            clearTimeout(timer);
            // the results of a running search are outdated
            latest++;
            pick.busy = true;
            timer = setTimeout(() => void search(text), DELAY);
        });
        pick.onDidAccept(() => {
            // while it is searching, the items still are the results of the text before
            if (!pick.busy && pick.selectedItems.length) resolve(pick.selectedItems[0]);
        });
        pick.onDidHide(() => resolve(undefined));
        pick.show();
        void search("");
    }).finally(() => {
        clearTimeout(timer);
        latest++;
        pick.dispose();
    });
}
