import { addTypenameSelectionDocumentTransform } from "@graphql-codegen/client-preset";
import type { CodegenConfig } from "@graphql-codegen/cli";

const config: CodegenConfig = {
    schema: "schema.graphql",
    documents: ["src/graphql/**/*.graphql"],
    generates: {
        "src/gql/": {
            preset: "client",
            config: {
                useTypeImports: true,
                documentMode: "string",
                defaultScalarType: "any",
                scalars: {
                    ID: { input: "string", output: "string" },
                    DateTime: { input: "string", output: "string" },
                    URL: { input: "string", output: "string" }
                }
            },
            presetConfig: {
                fragmentMasking: false
            },
            documentTransforms: [addTypenameSelectionDocumentTransform]
        }
    }
};

export default config;
