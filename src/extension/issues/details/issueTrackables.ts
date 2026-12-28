import { IssueTrackablesDocument } from "../../../gql/graphql";
import type { Services } from "../../services";

export interface IssueTrackable {
    __typename: "Component" | "Project";
    id: string;
}

/**
 * The components and projects an issue is on. The one the user is working with comes first: that of the issue list, then
 * those of the workspace.
 */
export async function issueTrackables(services: Services, issueId: string): Promise<IssueTrackable[]> {
    const { node } = await services.api.query(IssueTrackablesDocument, { id: issueId });
    const trackables = node?.__typename === "Issue" ? node.trackables.nodes : [];
    const selected = services.issues.scope?.componentId;
    const mapped = new Set(services.mapping.components.map(({ componentId }) => componentId));
    const rank = ({ id }: IssueTrackable) => (id === selected ? 0 : mapped.has(id) ? 1 : 2);
    return [...trackables].sort((a, b) => rank(a) - rank(b));
}
