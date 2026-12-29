import type { FilterOption } from "../../shared/issueListApi";

const sameOption = (a: FilterOption) => (b: FilterOption) => a.kind === b.kind && a.id === b.id;

export function isSelected(selected: FilterOption[], option: FilterOption): boolean {
    return selected.some(sameOption(option));
}

export function toggleOption(selected: FilterOption[], option: FilterOption): FilterOption[] {
    if (isSelected(selected, option)) {
        return selected.filter((other) => !sameOption(option)(other));
    }
    // "open" and a certain state exclude or contain each other
    const replaced = (other: FilterOption) =>
        (option.kind === "status" && (other.kind === "status" || other.kind === "state")) ||
        (option.kind === "state" && other.kind === "status");
    return [...selected.filter((other) => !replaced(other)), option];
}

/** What still makes sense for the issues of another component */
export function generalOptions(selected: FilterOption[]): FilterOption[] {
    return selected.filter(({ kind }) => kind === "status" || kind === "person");
}

export const byName = (query: string) => {
    const text = query.toLowerCase();
    return ({ name }: { name: string }) => name.toLowerCase().includes(text);
};
