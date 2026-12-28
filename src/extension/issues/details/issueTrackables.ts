import { IssueTrackablesDocument } from "../../../gql/graphql";
import type { GropiusApi, Services } from "../../services";

export interface IssueTrackable {
    __typename: "Component" | "Project";
    id: string;
}

/** The components and projects an issue is on */
export async function loadTrackables(api: GropiusApi, issueId: string): Promise<IssueTrackable[]> {
    const { node } = await api.query(IssueTrackablesDocument, { id: issueId });
    return node?.__typename === "Issue" ? node.trackables.nodes : [];
}

/** The one the user is working with comes first: that of the issue list, then those of the workspace */
export function byRelevance(
    { issues, mapping }: Pick<Services, "issues" | "mapping">,
    trackables: IssueTrackable[]
): IssueTrackable[] {
    const selected = issues.scope?.componentId;
    const mapped = new Set(mapping.components.map(({ componentId }) => componentId));
    const rank = ({ id }: IssueTrackable) => (id === selected ? 0 : mapped.has(id) ? 1 : 2);
    return [...trackables].sort((a, b) => rank(a) - rank(b));
}
