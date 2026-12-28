/**
 * Makes a query for the full text search of the server out of what the user typed: special characters are escaped,
 * quoted phrases are kept and the last word may be incomplete. The same as in the web frontend.
 *
 * @returns undefined if there is nothing to search for
 */
export function searchQuery(text: string): string | undefined {
    const quotes = text.match(/"/g)?.length ?? 0;
    const query = (text.replace(/\\/g, "\\\\") + (quotes % 2 === 0 ? "" : '"'))
        .replace(/"([^"]*)"|(AND|NOT|OR|&&|\|\||[+\-!()^~*?:/[\]{}])/g, (match, phrase?: string, special?: string) => {
            if (phrase !== undefined) {
                return phrase.trim() ? match : "";
            }
            // a slash separates words, like in the index
            return special === "/" ? " " : `\\${special}`;
        })
        .trim();
    if (query === "") {
        return undefined;
    }
    return query.endsWith('"') ? query : `${query}*`;
}
