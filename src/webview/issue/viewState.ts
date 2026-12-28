import { computed, reactive, watch } from "vue";
import type { WritableComputedRef } from "vue";
import type { Artefact } from "../../shared/issueApi";

/** A text that is not saved yet */
export interface Draft {
    text: string;
    /** The saved text when editing started, to notice that somebody else changed it since */
    base: string;
    artefacts: Artefact[];
    answersId?: string;
}

/** What is kept while the view is hidden, VS Code even keeps it when it is restarted */
export interface ViewState {
    closedSections: string[];
    showHistory: boolean;
    /** By the id of the edited thing, see {@link draftKeys} */
    drafts: Record<string, Draft>;
}

export const draftKeys = {
    title: (issueId: string) => `title:${issueId}`,
    newComment: (issueId: string) => `new:${issueId}`,
    /** Also for the description */
    comment: (commentId: string) => `comment:${commentId}`
};

export function useViewState(storage: { get<S>(): S | undefined; set(value: unknown): void }): ViewState {
    const state = reactive<ViewState>({
        closedSections: [],
        showHistory: false,
        drafts: {},
        ...storage.get<Partial<ViewState>>()
    });
    watch(state, (value) => storage.set(value), { deep: true, flush: "sync" });
    return state;
}

/** Undefined while nothing is edited, setting it to undefined discards the draft */
export function useDraft(viewState: ViewState, key: () => string): WritableComputedRef<Draft | undefined> {
    return computed({
        get: () => viewState.drafts[key()],
        set(draft) {
            if (draft) {
                viewState.drafts[key()] = draft;
            } else {
                delete viewState.drafts[key()];
            }
        }
    });
}
