/** Tokens belong to a client of a server, so both together identify a session */
export interface Server {
    /** Without a slash at the end */
    url: string;
    clientId: string;
}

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

/** Whether passwords and tokens could be read on the way to the server */
export function isInsecure(url: string): boolean {
    const { protocol, hostname } = new URL(url);
    return protocol === "http:" && !/^(localhost|.+\.localhost|127(\.\d+){3}|\[::1\])$/.test(hostname);
}
