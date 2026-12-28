/** @typedef {{ status?: number, type?: string, body?: string, headers?: Record<string, string> }} Answer */

/** @returns {Answer} */
export function json(value) {
    return { type: "application/json", body: JSON.stringify(value) };
}

export async function readBody(request) {
    const chunks = [];
    for await (const chunk of request) {
        chunks.push(chunk);
    }
    return Buffer.concat(chunks).toString();
}
