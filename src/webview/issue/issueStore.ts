import { ref, shallowRef, watch } from "vue";
import type { Ref } from "vue";
import type { HistoryItem, IssueApi, IssueDetails, IssueEvents } from "../../shared/issueApi";
import type { ExtensionClient } from "../extensionClient";
import { useAction } from "../ui/useAction";
import type { ViewState } from "./viewState";

export interface IssueStore {
    /** Undefined before the first issue is selected */
    issueId: Readonly<Ref<string | undefined>>;
    /** Undefined until it is loaded. Replaced as a whole whenever it changed. */
    issue: Readonly<Ref<IssueDetails | undefined>>;
    /** Only loaded if the user wants to see it */
    history: Readonly<Ref<HistoryItem[]>>;
    /** The issue was deleted, or the user may not see it */
    missing: Readonly<Ref<boolean>>;
    loading: Readonly<Ref<boolean>>;
    /** Why loading failed */
    error: Readonly<Ref<string | undefined>>;
    reload(): void;
    /** Resolves when nothing is loaded any more */
    settled(): Promise<void>;
}

/** Loads the selected issue, and again whenever it changes */
export function useIssueStore(client: ExtensionClient<IssueApi, IssueEvents>, viewState: ViewState): IssueStore {
    const { api } = client;
    const issueId = ref<string>();
    const issue = shallowRef<IssueDetails>();
    const history = shallowRef<HistoryItem[]>([]);
    const missing = ref(false);
    const { run, running, error } = useAction();
    let current: Promise<void> = Promise.resolve();
    let lastRequest = 0;

    function show(id: string | undefined): void {
        if (id !== issueId.value) {
            issueId.value = id;
            issue.value = undefined;
            history.value = [];
            missing.value = false;
        }
        reload();
    }

    function reload(): void {
        current = load();
    }

    async function settled(): Promise<void> {
        let awaited;
        do {
            awaited = current;
            await awaited;
        } while (awaited !== current);
    }

    async function load(): Promise<void> {
        const id = issueId.value;
        const request = ++lastRequest;
        const loaded = await run(async () =>
            id === undefined
                ? undefined
                : { issue: await api.load(id), history: viewState.showHistory ? await api.history(id) : [] }
        );
        if (request === lastRequest && loaded) {
            issue.value = loaded.issue;
            history.value = loaded.history;
            missing.value = loaded.issue === undefined;
        }
    }

    watch(
        () => viewState.showHistory,
        (shown) => shown && reload()
    );
    client.on("issueSelected", (event) => show(event.issueId));
    client.on("issueChanged", (event) => {
        if (issueId.value !== undefined && (event.issueId === undefined || event.issueId === issueId.value)) {
            reload();
        }
    });
    client.ready();
    // the view may have been hidden when the issue was selected
    void api.currentIssueId().then(show);

    return { issueId, issue, history, missing, loading: running, error, reload, settled };
}
