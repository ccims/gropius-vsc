import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils";
import { afterEach, beforeEach, vi } from "vitest";
import type { Comment, CommentChange, HistoryItem, IssueDetails, NewComment } from "../../../src/shared/issueApi";
import type { WebviewMessage } from "../../../src/shared/rpc";
import App from "../../../src/webview/issue/App.vue";

const at = "2026-01-01T00:00:00Z";
export const user = { id: "bob", username: "bob", displayName: "Bob", avatar: "" };
export const comment = (changes: Partial<Comment>): Comment => ({
    id: "comment",
    text: "A comment",
    createdAt: at,
    createdBy: user,
    isDeleted: false,
    canEdit: true,
    artefacts: [],
    ...changes
});
const options = (...names: string[]) => names.map((name) => ({ id: name.toLowerCase(), name }));

export const issue = (changes: Partial<IssueDetails> = {}): IssueDetails => ({
    id: "1",
    title: "Checkout fails",
    createdAt: at,
    createdBy: user,
    lastUpdatedAt: at,
    canManage: true,
    canComment: true,
    canCreateLabelsOn: [],
    type: { name: "Bug", iconPath: "" },
    state: { name: "Open", isOpen: true },
    incomingRelations: { totalCount: 0 },
    outgoingRelations: { totalCount: 0 },
    typeId: "bug",
    stateId: "open",
    priorityId: null,
    options: {
        types: options("Bug", "Task"),
        states: options("Open", "Done"),
        priorities: options("High"),
        assignmentTypes: options("Reviewer"),
        relationTypes: options("Blocks")
    },
    trackables: [{ id: "shop", name: "Shop" }],
    labels: [{ id: "ux", name: "ux", description: "", color: "#ff0000" }],
    assignments: [{ id: "a", user, typeId: null }],
    assignedToMe: false,
    fields: [{ name: "estimate", schema: { type: "float64" }, value: 3 }],
    affects: [],
    outgoing: [],
    incoming: [],
    artefacts: [],
    description: comment({ id: "body", text: "What happens" }),
    comments: [comment({})],
    ...changes
});

/** What the extension answers, and what VS Code keeps for the view */
export const extension: { shown: IssueDetails | undefined; state: unknown } = { shown: undefined, state: undefined };
const change = () => vi.fn(async (..._args: unknown[]): Promise<void> => undefined);
export const api = {
    currentIssueId: vi.fn(async (): Promise<string | undefined> => "1"),
    load: vi.fn(async (_id: string) => extension.shown),
    history: vi.fn(async (): Promise<HistoryItem[]> => []),
    setState: change(),
    setType: change(),
    setTitle: change(),
    setField: change(),
    removeLabel: change(),
    addComment: vi.fn(async (_issue: string, _comment: NewComment): Promise<void> => undefined),
    updateComment: vi.fn(async (_issue: string, _id: string, _change: CommentChange): Promise<void> => undefined),
    deleteComment: change()
};

export const send = async (data: unknown) => {
    window.dispatchEvent(new MessageEvent("message", { data }));
    await flushPromises();
};
export const issueChanged = (issueId: string | undefined) =>
    send({ kind: "event", name: "issueChanged", value: { issueId } });

/** The view as VS Code loads it, again whenever it was hidden */
export async function load() {
    const wrapper = mount(App, { attachTo: document.body });
    await flushPromises();
    return {
        wrapper,
        text: () => wrapper.text(),
        button: (name: string) =>
            wrapper.findAll("button").find((button) => [button.text(), button.attributes("title")].includes(name))!,
        editor: () => wrapper.find<HTMLTextAreaElement>(".comment-editor textarea")
    };
}

/** To call once in every test file */
export function setUp(): void {
    enableAutoUnmount(afterEach);
    beforeEach(() => {
        vi.clearAllMocks();
        extension.shown = issue();
        extension.state = undefined;
        vi.stubGlobal("acquireVsCodeApi", () => ({
            getState: () => extension.state,
            setState: (value: unknown) => (extension.state = value),
            postMessage(message: WebviewMessage) {
                if (message.kind === "call") {
                    const { id, method, args } = message;
                    const run = api[method as keyof typeof api] as (...args: unknown[]) => Promise<unknown>;
                    run(...args).then(
                        (value) => send({ kind: "result", id, value }),
                        (error: Error) => send({ kind: "error", id, message: error.message })
                    );
                }
            }
        }));
    });
}
