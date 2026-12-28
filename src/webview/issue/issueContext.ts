import { inject, provide } from "vue";
import type { InjectionKey, Ref } from "vue";
import type { IssueApi, IssueDetails } from "../../shared/issueApi";
import type { ResolveImage } from "../ui/types";
import type { ViewState } from "./viewState";

/** What the components of the shown issue need */
export interface IssueContext {
    issue: Readonly<Ref<IssueDetails>>;
    api: IssueApi;
    viewState: ViewState;
    resolveImage: ResolveImage;
    openUrl(url: string): void;
    /** Changes the issue. Resolves to true when the new state is shown. */
    change: (action: (issueId: string) => Promise<void>) => Promise<true>;
}

const contextKey: InjectionKey<IssueContext> = Symbol("issue");

export function provideIssue(context: IssueContext): void {
    provide(contextKey, context);
}

export function useIssue(): IssueContext {
    return inject(contextKey)!;
}
