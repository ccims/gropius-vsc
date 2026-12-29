import { vi } from "vitest";
import type { MappedComponent, Services } from "../../../src/extension/services";

/** @param answers the data of the operations by their name; an error is thrown */
export function fakeServices(answers: Record<string, unknown> = {}) {
    const query = vi.fn(async (document: { toString(): string }, _variables?: unknown) => {
        const answer = answers[operationName(document)] ?? {};
        if (answer instanceof Error) {
            throw answer;
        }
        return answer;
    });
    const issueChanged = vi.fn();
    const mapped: MappedComponent[] = [];
    const issues = { currentIssueId: "issue", scope: undefined as unknown, issueChanged, showIssue: vi.fn() };
    const services = {
        api: { query, fetch: vi.fn() },
        session: { url: "https://gropius.example.org", user: { id: "alice" } },
        mapping: { components: mapped },
        issues
    } as unknown as Services;
    /** The operations with their variables */
    const calls = () => query.mock.calls.map(([document, variables]) => [operationName(document), variables]);
    return { services, answers, mapped, issues, issueChanged, calls };
}

function operationName(document: { toString(): string }): string {
    return /^\s*(?:query|mutation) (\w+)/m.exec(document.toString())![1];
}

export const component = (id: string, name: string, versions: string[] = []) =>
    ({
        componentId: id,
        name,
        description: "",
        versions: versions.map((version) => ({ id: `${id}-${version}`, version })),
        canAffect: true
    }) as MappedComponent;
