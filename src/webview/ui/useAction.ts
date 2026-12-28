import { computed, ref } from "vue";
import type { Ref } from "vue";
import { errorMessage } from "../../shared/rpc";

export interface Action {
    /** Resolves to undefined if the action failed (`error` has the message then) or if its result is outdated */
    run<T>(action: () => Promise<T>): Promise<T | undefined>;
    running: Readonly<Ref<boolean>>;
    /** Of the last action, undefined as soon as the next one starts. Can be reset by the view. */
    error: Ref<string | undefined>;
}

/** For what the user does. Several can run at the same time, also the error of an earlier one is shown. */
export function useAction(): Action {
    const active = ref(0);
    const error = ref<string>();
    return {
        async run(action) {
            active.value++;
            error.value = undefined;
            try {
                return await action();
            } catch (reason) {
                error.value = errorMessage(reason);
                return undefined;
            } finally {
                active.value--;
            }
        },
        running: computed(() => active.value > 0),
        error
    };
}

/** For loading what is shown: a new action replaces the ones before, their results and errors do not matter any more */
export function useLoading(): Action {
    const running = ref(false);
    const error = ref<string>();
    let latest = 0;
    return {
        async run(action) {
            const current = ++latest;
            running.value = true;
            error.value = undefined;
            try {
                const result = await action();
                return current === latest ? result : undefined;
            } catch (reason) {
                if (current === latest) {
                    error.value = errorMessage(reason);
                }
                return undefined;
            } finally {
                if (current === latest) {
                    running.value = false;
                }
            }
        },
        running,
        error
    };
}
