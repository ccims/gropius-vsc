/** @throws {Error} with a message for the user */
export function normalizeUrl(input: string): string {
    const text = input.trim();
    let url: URL;
    try {
        url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`);
    } catch {
        throw new Error("This is not a valid address");
    }
    if (url.protocol !== "https:" && url.protocol !== "http:") {
        throw new Error("The address has to start with https://");
    }
    if (url.username || url.password) {
        throw new Error("The address must not contain a user name or password");
    }
    return url.origin + url.pathname.replace(/\/+$/, "");
}

/** Whether the address is the one of the computer that uses it */
export function isLoopback(url: string): boolean {
    return /^(localhost|.+\.localhost|127(\.\d+){3}|\[::1\])$/.test(new URL(url).hostname);
}

/** Whether passwords and tokens could be read on the way to the server */
export function isInsecure(url: string): boolean {
    return new URL(url).protocol === "http:" && !isLoopback(url);
}
