import js from "@eslint/js";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import { defineConfig, globalIgnores } from "eslint/config";
import globals from "globals";
import eslintConfigPrettier from "eslint-config-prettier/flat";

export default defineConfig([
  // Build, coverage and tooling output
  globalIgnores(["dist", "dev-dist", "coverage", "**/node_modules"]),
  {
    files: ["**/*.{js,jsx}"],
    extends: [js.configs.recommended, reactRefresh.configs.vite],
    plugins: {
      "react-hooks": reactHooks,
    },
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",
      globals: globals.browser,
      parserOptions: {
        ecmaFeatures: { jsx: true },
      },
    },
    rules: {
      // Core hooks only: flat.recommended in v7 also enables React Compiler rules.
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "warn",
      // Allow `const { a, ...rest } = props` to strip props before spreading.
      "no-unused-vars": ["error", { ignoreRestSiblings: true }],
      // Fast refresh rule is too strict for the current setup (same as readhub-web).
      "react-refresh/only-export-components": "off",
    },
  },
  {
    // Tests and setup: Vitest globals (test.globals = true)
    files: ["src/**/*.test.{js,jsx}", "src/setupVitest.js"],
    languageOptions: {
      globals: { ...globals.browser, ...globals.node, ...globals.vitest },
    },
  },
  {
    // Node-side config files
    files: ["*.config.js"],
    languageOptions: {
      globals: globals.node,
    },
  },
  {
    // Cloud Functions: CommonJS on Node
    files: ["functions/**/*.js"],
    languageOptions: {
      sourceType: "commonjs",
      globals: globals.node,
    },
  },
  // Must be last: turns off every rule that conflicts with Prettier (layout is Prettier's job).
  eslintConfigPrettier,
]);
