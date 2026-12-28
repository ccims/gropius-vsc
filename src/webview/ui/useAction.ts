import { computed, ref } from "vue";
import type { Ref } from "vue";
import { errorMessage } from "../../shared/rpc";

export interface Action {
    /** Resolves to undefined if the action failed, `error` has the message then */
    run<T>(action: () => Promise<T>): Promise<T | undefined>;
    running: Readonly<Ref<boolean>>;
    /** Of the last action, undefined as soon as the next one starts. Can be reset by the view. */
    error: Ref<string | undefined>;
}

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
