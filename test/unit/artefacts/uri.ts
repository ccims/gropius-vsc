import type { Uri } from "vscode";

/** The part of a Uri the addresses need */
export function uri(path: string, scheme = "file", authority = ""): Uri {
    const parts = { scheme, authority, path };
    return {
        ...parts,
        with: (change: Partial<typeof parts>) => {
            const changed = { ...parts, ...change };
            return uri(changed.path, changed.scheme, changed.authority);
        },
        toString: () => `${scheme}://${authority}${path}`
    } as Uri;
}
