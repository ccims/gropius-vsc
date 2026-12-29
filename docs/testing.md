# Testing

| Command                                 | Tests                                                                                       |
| --------------------------------------- | ------------------------------------------------------------------------------------------- |
| `npm test`                              | Units, with a stub of the `vscode` module (`test/unit`)                                     |
| `npm run build && npm run test:e2e`     | The extension in a real VS Code, driven in the browser like a user would do it (`test/e2e`) |
| `npm run test:e2e -- issues "signs in"` | Only the scenarios whose name contains one of the texts                                     |

## End-to-end tests

The harness starts the web version of VS Code, opens it in Chromium and drives it with Playwright. Each scenario gets its own VS Code server, window, data and copy of `test/e2e/workspace`, so scenarios do not influence each other. Screenshots and the logs of the extension host and the browser are written to `.vscode-test/output`; a failed scenario leaves a screenshot `<name>-failed.png`.

The first run downloads VS Code to `.vscode-test`. This only works on Linux x64. Environment variables:

| Variable         | Meaning                                                                |
| ---------------- | ---------------------------------------------------------------------- |
| `VSCODE_VERSION` | Version to download, for example `1.100.0`; the current one by default |
| `VSCODE_SERVER`  | An existing `bin/code-server` to use instead of a download             |
| `CHROMIUM`       | Path of Chromium; the installed Google Chrome by default               |
| `VSIX`           | Tests this package instead of the build in `out`                       |
| `E2E_OUTPUT`     | Folder for screenshots and logs, it is emptied first                   |

### The mock server

By default, the scenarios run against `test/e2e/mock`: a server with the addresses of Gropius that implements the sign-in and answers every query of `schema.graphql` from the objects in `fixtures.mjs`, with paging, filters and order. Mutations have to be added to `mutations.mjs`. The scenarios run VS Code in the browser and so sign in with a code; the way back to VS Code on the desktop is tested by `test/unit/auth/mockSignIn.test.ts` with the same mock. A scenario can change the data through `mock.fixtures`, look at the received queries in `mock.requests`, delay an answer with `mock.hold()` and expire the tokens with `mock.expireTokens()`.

### A real server

To run them against a real Gropius, set `GROPIUS_URL` (exactly the address the server is configured with), `GROPIUS_USER`, `GROPIUS_PASSWORD` and `GROPIUS_MAPPING`, the path of a `.gropius.yaml` with components of that server. Scenarios that change data or rely on the fixtures are marked with `only: "mock"` and left out.

### Writing a scenario

Every file in `test/e2e/scenarios` exports a list of scenarios:

```js
export default [
    {
        name: "the components of the workspace are listed",
        only: "mock",
        async run({ window, signIn, mock, workspace }) {
            await signIn();
            await window.view("Components").getByText("Shop frontend").waitFor();
            const issues = await window.webview("issues");
            await issues.getByText("Checkout button does nothing").click();
        }
    }
];
```

`window` is a `VscodeWindow` (`test/e2e/harness/vscodeWindow.mjs`). It runs commands, answers quick picks and input boxes, opens files and views, finds the content of a webview and opens its context menus; `window.page` is the page of Playwright for everything else.
