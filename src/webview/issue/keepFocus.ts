import { nextTick } from "vue";

/**
 * Removes something of a section. If the pressed button is gone or was disabled in the meantime, the focus moves to the
 * next one, or to the button to add something.
 */
export async function keepFocus(remove: () => Promise<unknown>): Promise<void> {
    const pressed = document.activeElement;
    const section = pressed?.closest(".section");
    const removeButtons = () => Array.from(section?.querySelectorAll<HTMLElement>(".remove") ?? []);
    const index = removeButtons().findIndex((button) => button === pressed);
    await remove();
    await nextTick();
    // otherwise the user already went on
    if (index >= 0 && document.activeElement === document.body) {
        const buttons = removeButtons();
        const next = buttons[Math.min(index, buttons.length - 1)];
        const actions = Array.from(section!.querySelectorAll<HTMLElement>(".actions button"));
        (next ?? actions.at(-1))?.focus();
    }
}
