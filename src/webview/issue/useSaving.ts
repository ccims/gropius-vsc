import { shallowRef } from "vue";
import type { Ref } from "vue";
import { useAction } from "../ui/useAction";

export interface Saving<T> {
    /** Resolves to true if the value was saved, false if that failed or another value is saved instead */
    save(value: T): Promise<boolean>;
    /** What is being saved */
    pending: Readonly<Ref<{ value: T } | undefined>>;
    error: Ref<string | undefined>;
}

/**
 * Saves an input that stays enabled meanwhile, as it would lose the focus of the keyboard otherwise. Values are saved one
 * after the other; if there are several new ones, only the last one counts.
 */
export function useSaving<T>(action: (value: T) => Promise<unknown>): Saving<T> {
    const { run, error } = useAction();
    const pending = shallowRef<{ value: T }>();
    return {
        async save(value) {
            const isSaving = pending.value !== undefined;
            const own = { value };
            pending.value = own;
            if (isSaving) {
                return false;
            }
            for (let current = own; ; current = pending.value) {
                await run(() => action(current.value));
                if (pending.value === current) {
                    pending.value = undefined;
                    return current === own && error.value === undefined;
                }
            }
        },
        pending,
        error
    };
}
