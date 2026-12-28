/** @returns a query of the full text search that finds names with all words of the text or their beginning, undefined without a word */
export function searchQuery(text: string): string | undefined {
    // everything else separates words in the index or has a meaning in the query language
    const words = text.toLowerCase().match(/[\p{L}\p{M}\p{N}_]+/gu);
    return words?.map((word) => `${word}*`).join(" AND ");
}
