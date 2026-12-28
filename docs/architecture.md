# Architecture

The extension runs in the extension host of VS Code (`src/extension`, Node) and shows three webviews (`src/webview`, Vue). Both share the types in `src/shared` and the GraphQL types generated into `src/gql`.

| Folder                             | Content                                                                                                                                      |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/extension/services.ts`        | The interfaces the parts of the extension know of each other; `extension.ts` connects them                                                   |
| `src/extension/auth`               | Sign-in with the OAuth authorization code flow (PKCE), session per server in an encrypted file all windows share (key in the secret storage) |
| `src/extension/api`                | GraphQL client                                                                                                                               |
| `src/extension/mapping`            | `.gropius.yaml`: which folder belongs to which component; the _Components_ tree                                                              |
| `src/extension/artefacts`          | Artefacts in the editor, portable artefact addresses                                                                                         |
| `src/extension/issues`             | The extension side of the issue list and the issue details, `navigation.ts` connects them                                                    |
| `src/extension/graph`              | Loads and opens the graphs                                                                                                                   |
| `src/webview/ui`                   | Components shared by the webviews                                                                                                            |
| `src/webview/{issues,issue,graph}` | One bundle each                                                                                                                              |
| `src/graphql`                      | All queries, checked against `schema.graphql` when the types are generated                                                                   |

## Rules

- **Queries** only exist in `src/graphql/*.graphql`; one file per part. `npm run codegen` generates the documents and types. Follow connections to their end (or offer to load more) instead of taking the first 100.
- **Webviews never talk to the server.** They call the extension through `src/shared/rpc.ts`: each view has an interface in `src/shared/<view>Api.ts`, a class of the extension implements it, the webview calls it through `connect()`. A failed call is rejected with a message that can be shown to the user.
- **After a change of an issue**, the extension calls `issues.issueChanged({ issueId })`, with `part: "comments"` if only comments changed; everything that shows it loads it again. Several changes shortly after each other are one reload (`Coalesced`).
- **Loaded data belongs to an account** (`accountOf`: server and user). It may stay after an error, but not for another account.
- **Commands** are registered with `registerCommand`, which shows their errors; all that need a session have `gropius.signedIn` in their `enablement`. Searches use `searchPick`, addresses of the web only `webAddresses.ts`.
- **Templates decide**: types, states, priorities, relation types, assignment types and templated fields come from the template of the issue. No name of them is known to the code.
- **Permissions**: actions the user may not do are not offered (`hasPermission` of the schema).
- **Markdown** is only rendered by the `Markdown` component, which sanitises it. `v-html` is forbidden everywhere else.
- **Look**: only the colours, fonts and sizes of the VS Code theme (`--vscode-*`). Little permanent text, explanations are tooltips. Everything works with the keyboard and at a width of 250 px.
- `any` is forbidden, dates are ISO strings, ids are strings.

## Components of `src/webview/ui`

Every `main.ts` imports `ui/theme.css` once: it gives native controls the look of VS Code (`<button class="secondary">`, `<button class="plain">`) and contains the codicons.

| Component                                  | Props, events                                                                                                                                                                                                                               |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Markdown`                                 | `source: string`, `resolveImage?(id: string): Promise<string \| undefined>` (for `gropius-attachment:` images), `@open(url)`                                                                                                                |
| `MarkdownEditor`                           | `v-model: string`, `resolveImage`, `placeholder`, `@open(url)`; textarea with a preview; exposes `focus()`                                                                                                                                  |
| `SearchSelect`                             | Popover with a search field to pick an item (with an `id`): `search(query: string): Promise<T[]>`, slots `trigger` (gets `open()`, `isOpen`) and `item` (gets `item`, `active`), `placeholder`, `keepOpen` to pick several, `@select(item)` |
| `Section`                                  | Collapsible section: `title`, `count?`, slot `actions`, `v-model:open`                                                                                                                                                                      |
| `IssueIcon`                                | `issue: { type: { iconPath }, state: { isOpen }, incomingRelations?, outgoingRelations? }`                                                                                                                                                  |
| `IconButton`                               | `icon` (codicon name), `title`, `disabled`, `@click`; `aria-pressed` and `aria-expanded` highlight it                                                                                                                                       |
| `UserChip`, `LabelChip`                    | `user` (`avatarOnly` hides the name), `label`; the slot is for a button to remove it                                                                                                                                                        |
| `TemplatedFieldInput`                      | `schema` (JSON Type Definition), `v-model: unknown`: null if it is empty, undefined if it is not valid; `fieldInput(schema)` and `initialValue(schema)` in `templatedField.ts`                                                              |
| `ErrorMessage`                             | `message: string \| undefined`, shows nothing without one; the slot is for a button to try it again                                                                                                                                         |
| `useAction()`                              | `{ run, running, error }`: `run(() => api.x())` runs an async action, the error is shown by `ErrorMessage`                                                                                                                                  |
| `relativeTime(date)`, `absoluteTime(date)` | "3 days ago" for the text, the exact time for the tooltip                                                                                                                                                                                   |

## Artefact addresses

An artefact stores a URL and optionally a range of lines. The extension writes `gropius-file://<component id>/<path>`, where the path is relative to the folder the component is mapped to. So it is found on every machine that maps the component, wherever the folder is. Artefacts of older versions have an absolute `file://` address: if that file does not exist, the longest end of the path that exists below a mapped folder of the component is used. Other addresses (`https://…`) are opened in the browser.

Lines start at 1 and both ends belong to the range. While a file is edited, the ranges move along with the text, but only in the editor: the stored lines are the same for everybody, while the open file can be another branch or never be pushed. So nothing is written when the file is saved; an item in the status bar offers to store the new lines. Only _Move Artefact Up/Down_ stores them on its own.
