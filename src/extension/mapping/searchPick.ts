import * as vscode from "vscode";

const DELAY = 250;

interface SearchPickOptions<T extends vscode.QuickPickItem> {
    title: string;
    placeholder: string;
    /** Shown above the results as long as nothing is typed */
    actions: T[];
    search(text: string): Promise<T[]>;
}

/**
 * A quick pick with items searched by the server
 * @returns undefined if the user cancelled it
 * @throws the error of a failed search
 */
export function searchPick<T extends vscode.QuickPickItem>(options: SearchPickOptions<T>): Promise<T | undefined> {
    const pick = vscode.window.createQuickPick<T>();
    pick.title = options.title;
    pick.placeholder = options.placeholder;
    let timer: NodeJS.Timeout | undefined;

    return new Promise<T | undefined>((resolve, reject) => {
        let latest = 0;
        const search = async (text: string) => {
            const current = ++latest;
            pick.busy = true;
            try {
                const items = await options.search(text);
                if (current !== latest) return;
                // the server already filtered them, also by words VS Code would not find
                const results = items.map((item) => ({ ...item, alwaysShow: true }));
                pick.items = text.trim() ? results : [...options.actions, ...results];
                pick.busy = false;
            } catch (error) {
                if (current === latest) reject(error);
            }
        };
        pick.onDidChangeValue((text) => {
            clearTimeout(timer);
            timer = setTimeout(() => void search(text), DELAY);
        });
        pick.onDidAccept(() => {
            if (pick.selectedItems.length) resolve(pick.selectedItems[0]);
        });
        pick.onDidHide(() => resolve(undefined));
        pick.show();
        void search("");
    }).finally(() => {
        clearTimeout(timer);
        pick.dispose();
    });
}
