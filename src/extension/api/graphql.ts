import type { TypedDocumentString } from "../../gql/graphql";
import { GropiusApiError } from "../services";
import { isObject, readJson, request } from "./http";

/** The server does not accept the access token */
export class TokenRejectedError extends GropiusApiError {}

interface GraphQLErrorEntry {
    message?: unknown;
    path?: unknown;
    extensions?: { status?: unknown };
}

export async function postGraphQL<TResult, TVariables>(
    url: string,
    token: string,
    document: TypedDocumentString<TResult, TVariables>,
    variables?: TVariables
): Promise<TResult> {
    const response = await request(`${url}/api/graphql`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ query: document.toString(), variables }),
        redirect: "error"
    });
    const result = await readJson(response);
    const errors = isObject(result) && Array.isArray(result.errors) ? (result.errors as GraphQLErrorEntry[]) : [];
    if (response.status === 401 || errors.some(isTokenRejection)) {
        throw new TokenRejectedError(errorMessage(errors) ?? "The server did not accept the sign-in");
    }
    if (errors.length > 0) {
        throw new GropiusApiError(errorMessage(errors) ?? "The server reported an error without a message");
    }
    if (!response.ok || !isObject(result) || !isObject(result.data)) {
        throw new GropiusApiError(`The server did not answer properly (status code ${response.status})`);
    }
    return result.data as TResult;
}

/** The backend reports a wrong token with the status code 200. Errors of a field, like a missing permission, have a path. */
function isTokenRejection(error: GraphQLErrorEntry): boolean {
    return error.extensions?.status === 403 && error.path == null;
}

function errorMessage(errors: GraphQLErrorEntry[]): string | undefined {
    const messages = errors
        .map((error) => error.message)
        .filter((message) => typeof message === "string")
        // graphql-java puts the path of the field in front
        .map((message) => message.replace(/^Exception while fetching data \(.*?\) : /, ""))
        .filter((message) => message !== "");
    return messages.length > 0 ? [...new Set(messages)].join("\n") : undefined;
}
