import type { Session } from "./services";

/** Identifies whose data is loaded: a user of a server. Undefined if nobody is signed in. */
export function accountOf({ url, user }: Pick<Session, "url" | "user">): string | undefined {
    return user && `${user.id} ${url}`;
}
