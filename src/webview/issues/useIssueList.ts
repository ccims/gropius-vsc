import { computed, ref, shallowRef, watch } from "vue";
import type { IssueListItem, IssueRequest } from "../../shared/issueListApi";
import type { IssueScope } from "../../shared/issueScope";
import { useAction } from "../ui/useAction";
import { client } from "./client";
import { saved } from "./savedState";

const PAGE = 50;
const SEARCH_DELAY = 250;

/** The issues of the scope that match the search and the filter, loaded page by page */
export function useIssueList(scope: () => IssueScope | undefined) {
    const { run, running, error } = useAction();
    const search = ref("");
    const issues = shallowRef<IssueListItem[]>([]);
    const total = ref<number>();
    const hasMore = ref(false);
    /** Whether the issues belong to the current scope */
    const loaded = ref(false);
    /** Increases with everything that starts the list from the top again */
    const generation = ref(0);
    let lastRequest = 0;

    async function load(skip: number, first: number): Promise<void> {
        const current = scope();
        const request = ++lastRequest;
        if (!current) {
            return;
        }
        const query: IssueRequest = {
            scope: current,
            search: search.value,
            filter: saved.filter,
            sort: saved.sort,
            skip,
            first
        };
        const page = await run(() => client.api.issues(query));
        if (request !== lastRequest || !page) {
            return;
        }
        const before = issues.value.slice(0, skip);
        const known = new Set(before.map(({ id }) => id));
        // an issue moves to another page if somebody changes it in the meantime
        issues.value = [...before, ...page.issues.filter(({ id }) => !known.has(id))];
        total.value = page.total;
        hasMore.value = page.hasMore && page.issues.length > 0;
        loaded.value = true;
    }

    async function restart(): Promise<void> {
        await load(0, PAGE);
        generation.value++;
    }

    /** Everything that is loaded, so the position in the list stays the same */
    const reload = () => load(0, Math.max(PAGE, issues.value.length));

    async function loadMore(): Promise<void> {
        if (hasMore.value && !running.value) {
            await load(issues.value.length, PAGE);
        }
    }

    watch(
        scope,
        (current, previous) => {
            if (JSON.stringify(current) !== JSON.stringify(previous)) {
                issues.value = [];
                total.value = undefined;
                hasMore.value = false;
                loaded.value = false;
                error.value = undefined;
                void restart();
            }
        },
        { immediate: true }
    );
    watch([() => saved.filter, () => saved.sort], () => void restart(), { deep: true });
    let timer: ReturnType<typeof setTimeout> | undefined;
    watch(search, () => {
        clearTimeout(timer);
        timer = setTimeout(() => void restart(), SEARCH_DELAY);
    });

    return {
        search,
        issues,
        total,
        loaded,
        loading: running,
        error,
        generation: computed(() => generation.value),
        reload,
        loadMore
    };
}
