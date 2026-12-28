/** @returns a query of the Lucene syntax that finds issues with all words, the last one may be incomplete */
export function toSearchQuery(text: string): string | undefined {
    const words = text
        // separates words in the index, too
        .split(/[\s/]+/)
        .filter((word) => word !== "")
        .map((word) => word.replace(/[+\-!(){}[\]^"~*?:\\&|]/g, "\\$&").replace(/^(AND|OR|NOT)$/, "\\$1"));
    return words.length > 0 ? `${words.join(" AND ")}*` : undefined;
}
