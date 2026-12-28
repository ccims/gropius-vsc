import type { IssueFilterInput, IssueOrder, IssueOrderField } from "../../../gql/graphql";
import type { FilterOption, IssueSort, SortField } from "../../../shared/issueListApi";
import type { IssueScope } from "../../../shared/issueScope";

/** Options of the same kind are alternatives, everything else has to match */
export function issueFilter({ version }: IssueScope, options: FilterOption[], userId: string): IssueFilterInput {
    const kinds = [...new Set(options.map(({ kind }) => kind))];
    const and = kinds.map((kind) => ({
        or: options.filter((option) => option.kind === kind).map((option) => optionFilter(option, userId))
    }));
    if (version) {
        and.push(affectsVersion(version.id));
    }
    // the server refuses an empty list
    return and.length > 0 ? { and } : {};
}

/** Also an issue of one of the interfaces of the version affects it */
function affectsVersion(versionId: string): { or: IssueFilterInput[] } {
    const id = { eq: versionId };
    return {
        or: [
            { affects: { any: { id } } },
            { affects: { any: { isInterfaceAnd: { interfaceDefinition: { componentVersion: { id } } } } } }
        ]
    };
}

function optionFilter({ kind, id }: FilterOption, userId: string): IssueFilterInput {
    switch (kind) {
        case "status":
            return { state: { isOpen: { eq: id === "open" } } };
        case "state":
            return { state: { id: { eq: id } } };
        case "type":
            return { type: { id: { eq: id } } };
        case "priority":
            return { priority: { id: { eq: id } } };
        case "label":
            return { labels: { any: { id: { eq: id } } } };
        case "person": {
            // also the accounts of the user in other issue trackers
            const user = { or: [{ id: { eq: userId } }, { isIMSUserAnd: { gropiusUser: { id: { eq: userId } } } }] };
            return id === "assigned" ? { assignments: { any: { user } } } : { createdBy: user };
        }
    }
}

const fields: Record<SortField, IssueOrderField> = {
    updated: "LAST_UPDATED_AT",
    created: "CREATED_AT",
    title: "TITLE",
    priority: "PRIORITY_VALUE"
};

/** Issues with the same value need a fixed order, otherwise the pages overlap */
export function issueOrder({ field, descending }: IssueSort): IssueOrder[] {
    const direction = descending ? "DESC" : "ASC";
    return [
        { field: fields[field], direction },
        { field: "ID", direction }
    ];
}
