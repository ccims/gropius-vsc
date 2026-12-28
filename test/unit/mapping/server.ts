import { vi } from "vitest";
import type { MappedComponentsQuery, MappedComponentsQueryVariables } from "../../../src/gql/graphql";
import type { GropiusApi, IssueChange, Services } from "../../../src/extension/services";
import { EventEmitter } from "../vscode";

const version = (id: string, name: string, count: number) => ({
    __typename: "ComponentVersion" as const,
    id,
    version: name,
    aggregatedIssues: {
        __typename: "AggregatedIssueConnection" as const,
        nodes: [{ __typename: "AggregatedIssue" as const, count }]
    }
});

const COMPONENTS = [
    { id: "shop", name: "Web Shop", open: 7, versions: [version("shop-3", "3.2.0", 5)] },
    {
        id: "payment",
        name: "Payment Service",
        open: 2,
        versions: [version("payment-9", "1.9.0", 1), version("payment-10", "1.10.0", 2)]
    }
];
const PROJECTS = [{ id: "office", name: "Back Office", versions: ["payment-9"] }];

/** Answers like the server does for the filters of the query */
export function answer({ components, versions, projects }: MappedComponentsQueryVariables): MappedComponentsQuery {
    const asList = (ids: string | string[]) => [ids].flat();
    return {
        __typename: "Query",
        components: {
            __typename: "ComponentConnection",
            nodes: COMPONENTS.map((component) => ({
                __typename: "Component" as const,
                id: component.id,
                name: component.name,
                description: `About ${component.name}`,
                canAffect: true,
                issues: { __typename: "IssueConnection" as const, totalCount: component.open },
                versions: {
                    __typename: "ComponentVersionConnection" as const,
                    nodes: component.versions.filter(
                        ({ id }) => asList(components).includes(component.id) || asList(versions).includes(id)
                    )
                }
            })).filter(({ id, versions }) => asList(components).includes(id) || versions.nodes.length)
        },
        projects: {
            __typename: "ProjectConnection",
            nodes: PROJECTS.filter(({ id }) => asList(projects).includes(id)).map((project) => ({
                __typename: "Project" as const,
                id: project.id,
                name: project.name,
                components: {
                    __typename: "ComponentVersionConnection" as const,
                    nodes: project.versions.map((id) => ({ __typename: "ComponentVersion" as const, id }))
                }
            }))
        }
    };
}

export function createServices(query: (variables: never) => unknown = answer) {
    const sessionChanged = new EventEmitter<void>();
    const session = { url: "https://gropius.example", user: { id: "u" } as { id: string } | undefined };
    const issueChanged = new EventEmitter<IssueChange>();
    const queryMock = vi.fn(async (_document: unknown, variables: never) => query(variables));
    const services = {
        log: { error: vi.fn() },
        session: Object.assign(session, { onDidChange: sessionChanged.event }),
        api: { query: queryMock },
        issues: { onDidChangeIssue: issueChanged.event }
    } as unknown as Pick<Services, "log" | "session" | "api" | "issues">;
    return { services, api: services.api as GropiusApi, query: queryMock, session, sessionChanged, issueChanged };
}
