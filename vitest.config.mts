import path from "node:path";
import vue from "@vitejs/plugin-vue";
import { defineConfig } from "vitest/config";

export default defineConfig({
    plugins: [vue()],
    resolve: {
        // the module only exists inside of VS Code
        alias: { vscode: path.join(import.meta.dirname, "test/unit/vscode.ts") }
    },
    test: {
        include: ["test/unit/**/*.test.ts"]
    }
});
