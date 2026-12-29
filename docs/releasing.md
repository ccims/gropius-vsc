# Maintenance and releases

## Update the GraphQL schema

`schema.graphql` is a copy of the schema of the Gropius backend. After a change there, replace it and run `npm run build` and `npm run typecheck`: queries that no longer fit are reported.

## Publish a version

1. Change the version with `npm version <version> --no-git-tag-version` and describe it in `CHANGELOG.md`.
2. Merge this to `main` and wait for the CI. Its artifact `gropius-vsc` contains the tested `gropius-vsc.vsix`.
3. Tag the commit with `v<version>` and create a release on GitHub with the `.vsix` file.
4. To publish it in the Marketplace, a member of the publisher `ccims` runs:

    ```bash
    npx vsce login ccims
    npx vsce publish --packagePath gropius-vsc.vsix
    ```

    `vsce login` asks for a [personal access token](https://code.visualstudio.com/api/working-with-extensions/publishing-extension#get-a-personal-access-token) with the scope _Marketplace: Manage_. The publisher has to be created once in the [publisher management](https://marketplace.visualstudio.com/manage) before the first release.

The CI does not publish anything itself.
