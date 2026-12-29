import path from "node:path";
import { VueLoaderPlugin } from "vue-loader";
import webpack from "webpack";

const root = import.meta.dirname;

const typescript = (options) => ({
    test: /\.ts$/,
    loader: "ts-loader",
    // the types are checked by `npm run typecheck`
    options: { transpileOnly: true, compilerOptions: { noEmit: false }, ...options },
    exclude: /node_modules/
});

/** @returns {import("webpack").Configuration[]} */
export default (_env, argv) => {
    const mode = argv.mode ?? "development";
    const common = {
        mode,
        context: root,
        devtool: mode === "production" ? false : "source-map",
        stats: "errors-warnings",
        performance: false
    };
    return [
        {
            ...common,
            name: "extension",
            target: "node22",
            entry: "./src/extension/extension.ts",
            output: { path: path.join(root, "out"), filename: "extension.js", library: { type: "commonjs2" } },
            externals: { vscode: "commonjs vscode" },
            resolve: { extensions: [".ts", ".js"] },
            module: { rules: [typescript({ configFile: "tsconfig.json" })] }
        },
        {
            ...common,
            name: "webview",
            target: "web",
            // the content security policy of the webviews forbids eval
            devtool: mode === "production" ? false : "source-map",
            entry: {
                issues: "./src/webview/issues/main.ts",
                issue: "./src/webview/issue/main.ts",
                graph: "./src/webview/graph/main.ts"
            },
            output: { path: path.join(root, "out", "webview"), filename: "[name].js" },
            // webpack 5.114 compresses elkjs, which arranges the graphs, to invalid JavaScript
            optimization: { minimizeOptions: { javascript: { compress: false } } },
            resolve: { extensions: [".ts", ".js", ".vue"] },
            module: {
                rules: [
                    { test: /\.vue$/, loader: "vue-loader" },
                    typescript({ configFile: "tsconfig.webview.json", appendTsSuffixTo: [/\.vue$/] }),
                    { test: /\.css$/, use: ["style-loader", "css-loader"] },
                    // the font of the icons; a file would need a public path, which differs for every webview
                    { test: /\.ttf$/, type: "asset/inline" }
                ]
            },
            plugins: [
                new VueLoaderPlugin(),
                new webpack.DefinePlugin({
                    __VUE_OPTIONS_API__: false,
                    __VUE_PROD_DEVTOOLS__: false,
                    __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: false
                })
            ]
        }
    ];
};
