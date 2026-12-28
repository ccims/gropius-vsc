import { IssueListDocument, IssueListSearchDocument } from "../../../gql/graphql";
import type { IssueFilterInput } from "../../../gql/graphql";
import type { IssuePage, IssueRequest } from "../../../shared/issueListApi";
import { searchQuery } from "../../mapping/searchQuery";
import { GropiusApiError } from "../../services";
import type { GropiusApi } from "../../services";
import { issueFilter, issueOrder } from "./issueQuery";

const hasPriority: IssueFilterInput = { priority: { value: { gte: Number.MIN_SAFE_INTEGER } } };

export async function loadIssues(api: GropiusApi, request: IssueRequest, userId: string): Promise<IssuePage> {
    const { scope, search, skip, first, sort } = request;
    const filter = issueFilter(scope, request.filter, userId);
    const query = searchQuery(search);
    if (query !== undefined) {
        const onComponent = { trackables: { any: { id: { eq: scope.componentId } } } };
        const { searchIssues } = await api.query(IssueListSearchDocument, {
            query,
            filter: { ...filter, ...onComponent },
            skip,
            first
        });
        return { issues: searchIssues, hasMore: searchIssues.length === first, total: undefined };
    }
    if (sort.field !== "priority" || !sort.descending) {
        return loadPage(api, request, filter, skip, first);
    }
    // the server would put the issues without a priority above the most important ones
    const prioritised = await loadPage(api, request, { ...filter, ...hasPriority }, skip, first);
    const others = await loadPage(
        api,
        request,
        { ...filter, not: hasPriority },
        Math.max(0, skip - prioritised.total),
        first - prioritised.issues.length
    );
    return {
        issues: [...prioritised.issues, ...others.issues],
        hasMore: prioritised.hasMore || others.hasMore,
        total: prioritised.total + others.total
    };
}

async function loadPage(
    api: GropiusApi,
    { scope, sort }: IssueRequest,
    filter: IssueFilterInput,
    skip: number,
    first: number
): Promise<IssuePage & { total: number }> {
    const component = scope.componentId;
    const { node } = await api.query(IssueListDocument, { component, filter, orderBy: issueOrder(sort), skip, first });
    if (node?.__typename !== "Component") {
        throw new GropiusApiError(`${scope.componentName} does not exist any more, or you may not see it.`);
    }
    const { nodes, totalCount } = node.issues;
    return { issues: nodes, hasMore: skip + nodes.length < totalCount, total: totalCount };
}
