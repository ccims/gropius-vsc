/**
 * What the user typed as a query for the search of the server (Lucene). Special characters separate words like they do in
 * the index. The last word may be incomplete. Without any word everything is found.
 */
export function searchQuery(text: string): string {
    const words = text.split(/[\s+\-&|!(){}[\]^"~*?:\\/<>=]+/).filter((word) => word !== "");
    // in upper case they would be operators
    return `${words.map((word) => (/^(AND|OR|NOT)$/.test(word) ? word.toLowerCase() : word)).join(" ")}*`;
}
