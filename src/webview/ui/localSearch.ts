/**
 * For a `SearchSelect` whose items are filtered here instead of on the server
 *
 * @param load gets all items, called once each time the popover is opened
 * @param matches whether an item fits to what the user typed
 */
export function localSearch<T>(load: () => Promise<T[]>, matches: (query: string) => (item: T) => boolean) {
    let items: Promise<T[]> | undefined;
    return {
        /** For the event `open` */
        reset(): void {
            items = undefined;
        },
        async search(query: string): Promise<T[]> {
            const current = (items ??= load());
            try {
                return (await current).filter(matches(query));
            } catch (error) {
                if (items === current) {
                    items = undefined;
                }
                throw error;
            }
        }
    };
}
