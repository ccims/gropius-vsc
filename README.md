# Gropius for Visual Studio Code

Shows the issues of your [Gropius](https://ccims.github.io/gropius/) components next to the code. A file in the repository says which folder belongs to which component; the extension does the rest:

![The issues of a component next to the graph of the workspace](docs/images/overview.png)

- **Components**: the components and versions of the workspace, each with its issues.
- **Issues**: search, filter and sort the issues of a component or of one of its versions, and create new ones.
- **Issue Details**: read and edit an issue: title, description, type, state, priority, labels, assignments, custom fields, relations, affected components, artefacts and comments, with images and history.
- **Artefacts**: link an issue to lines of a file. The lines are marked in the editor and lead back to the issue. Select lines and choose _Gropius: Create Artefact from Selection…_ in the context menu.
- **Graphs**: how the components of the workspace depend on each other and where their issues are, or everything related to one issue.

![Lines of a file that are linked to an issue](docs/images/artefact.png)

## Set up

### 1. Install the extension

The extension is not in the Marketplace yet. Get its `.vsix` file (from the artifacts of a [CI run](https://github.com/ccims/gropius-vsc/actions/workflows/ci.yml), or [build it](#development)) and choose _Extensions: Install from VSIX…_ in the command palette, or run:

```bash
code --install-extension <file>.vsix
```

It needs Visual Studio Code 1.100 or newer.

### 2. Connect it with your server

Run _Gropius: Set Up Server_ and enter the address of the server, the same one you use in the browser. Then choose _Sign In_: the login page of your Gropius server opens in the browser. Log in, allow the access, and go back to Visual Studio Code. If Visual Studio Code itself runs in the browser, the extension shows a code that you enter on the page of the server.

**Only enter your password on the pages of your Gropius server in the browser.** The extension never asks for it, and neither does Visual Studio Code.

### 3. Map folders to components

Right-click a folder in the explorer and choose _Gropius: Map Folder to Component…_. This writes the file `.gropius.yaml`, which you should commit so that everybody who works on the repository can use it.

## The mapping file

`.gropius.yaml` lies in a folder of the workspace and contains a list of mappings:

```yaml
mappings:
    # all versions of a component
    - path: /
      component: 4fbb3af5-4f20-4feb-9ad7-0194c6f96f86
    # only the versions that are part of a project
    - path: /backend
      component: a4493d7e-5764-4537-9d27-f330aa8464d3
      project: 58b67c2d-5c6d-4aa4-8e8d-524cf0a31877
    # exactly one version
    - path: /legacy
      componentVersion: 2cca8a6b-b60a-4a07-beef-7b86ebf7b304
```

| Key                | Meaning                                                                            |
| ------------------ | ---------------------------------------------------------------------------------- |
| `path`             | Folder (or file) relative to the folder of the `.gropius.yaml`; `/` is that folder |
| `component`        | Id of the component                                                                |
| `project`          | Optional, together with `component`: id of the project                             |
| `componentVersion` | Id of a component version, instead of `component`                                  |

If mappings overlap, the most specific folder wins.

If the file is not in a folder you open directly, a `.gropius-workspace.yaml` in the opened folder can refer to it:

```yaml
rootFolders:
    - configPath: ./services/shop/.gropius.yaml
```

## Settings

| Setting                          | Meaning                                                          |
| -------------------------------- | ---------------------------------------------------------------- |
| `gropius.url`                    | Address of the server, for example `https://gropius.example.org` |
| `gropius.artefacts.showInEditor` | Mark the lines artefacts refer to in the editor, on by default   |

## Remote windows

With SSH, containers, WSL or Visual Studio Code in the browser, the extension runs on the remote computer, where the files are. The sign-in, links and avatars open on yours. So:

- Both computers have to reach the server at the same address. `localhost` is the remote computer for the extension, and your own one for the browser.
- `gropius.url` is a setting of the computer the extension runs on, so you set it up and sign in once for each of them. A repository cannot change it.
- In the browser, the views only work if Visual Studio Code has an address with `https` or on `localhost`. Some servers of Visual Studio Code do not keep secrets; then you have to sign in again after you reload the page.

## Troubleshooting

- **The server is too old for this extension**: its login service does not know programs like this extension yet (the client `gropius-native-client`), an administrator has to update Gropius.
- **The server does not accept a sign-in at its address**: use exactly the address its pages have in the browser, not another name or port of the same server.
- **The browser shows a connection error after the login**: the sign-in has ended, for example because the window was reloaded, or the browser cannot reach Visual Studio Code. Start the sign-in again and choose _use a code instead_ in its notification.
- **In a remote window, the server is not found**: see [Remote windows](#remote-windows).
- **You have to sign in again after a break**: the server ends a session that is not used for some time (by default two hours). It does not take long while you are still logged in to Gropius in the browser.
- **You want to sign in as somebody else**: sign out in VS Code _and_ in the browser.
- **Marked lines do not follow after you saved a file**: the lines of an artefact are the same for everybody, so they are only stored when you choose _artefacts moved_ in the status bar.
- **Something else fails**: the output channel _Gropius_ (_View → Output_) contains the details.

## Development

You need Node.js 22 or newer.

```bash
npm install
npm run build
```

Press F5 in Visual Studio Code to try the extension in a second window. It builds in the background; run _Developer: Reload Window_ there after a change.

| Command             | Purpose                                                       |
| ------------------- | ------------------------------------------------------------- |
| `npm run watch`     | Builds again after every change                               |
| `npm run typecheck` | Checks the types, which the build does not do                 |
| `npm run lint`      | ESLint and Prettier; `npm run format` corrects the formatting |
| `npm test`          | Unit tests                                                    |
| `npm run test:e2e`  | Tests in a real Visual Studio Code, after a build             |
| `npm run package`   | Builds the `.vsix` file                                       |

- [Architecture](docs/architecture.md): how the code is organised, and the rules it follows. Start here.
- [Testing](docs/testing.md): how to run and write end-to-end tests.
- [Releasing](docs/releasing.md): update the GraphQL schema, publish a version.
