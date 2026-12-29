import { reactive, watch } from "vue";
import { openIssues } from "../../shared/issueListApi";
import type { FilterOption, IssueSort, LabelOption } from "../../shared/issueListApi";
import type { IssueScope } from "../../shared/issueScope";
import { client } from "./client";

/** An issue that is not created yet */
export interface Draft {
    scope: IssueScope;
    title: string;
    body: string;
    /** Empty if nothing is selected yet, the same for the type and the state */
    templateId: string;
    typeId: string;
    stateId: string;
    /** Values of the templated fields by their name */
    fields: Record<string, unknown>;
    labels: LabelOption[];
    versionId: string;
}

/** VS Code keeps it for each workspace, also after a restart */
interface SavedState {
    /** The component the filter belongs to */
    componentId: string | undefined;
    filter: FilterOption[];
    sort: IssueSort;
    draft: Draft | undefined;
    /** The list is shown although there is a draft */
    isDraftHidden: boolean;
    /** The state new issues get, by the id of the template */
    initialStates: Record<string, string>;
}

export const saved = reactive<SavedState>({
    componentId: undefined,
    filter: [openIssues],
    sort: { field: "updated", descending: true },
    draft: undefined,
    isDraftHidden: false,
    initialStates: {},
    ...client.state.get<Partial<SavedState>>()
});

watch(saved, (state) => client.state.set(state), { deep: true });
