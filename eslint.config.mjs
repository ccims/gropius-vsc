import js from "@eslint/js";
import prettier from "eslint-config-prettier";
import vue from "eslint-plugin-vue";
import { defineConfig } from "eslint/config";
import globals from "globals";
import ts from "typescript-eslint";

export default defineConfig(
    { ignores: ["out/", "src/gql/", "node_modules/", ".vscode-test/", "test/workspace/"] },
    js.configs.recommended,
    ts.configs.recommended,
    vue.configs["flat/recommended"],
    { files: ["**/*.vue"], languageOptions: { parserOptions: { parser: ts.parser } } },
    { files: ["src/webview/**"], languageOptions: { globals: globals.browser } },
    { files: ["src/extension/**", "test/**", "*.mjs"], languageOptions: { globals: globals.node } },
    {
        rules: {
            // checked by TypeScript
            "no-undef": "off",
            eqeqeq: ["error", "always", { null: "ignore" }],
            "@typescript-eslint/no-explicit-any": "error",
            "@typescript-eslint/consistent-type-imports": "error",
            "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_" }],
            "vue/multi-word-component-names": "off",
            "vue/no-v-html": "error"
        }
    },
    prettier
);
