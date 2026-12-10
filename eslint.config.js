import js from "@eslint/js";
import globals from "globals";

export default [
  {
    ignores: ["vendor/**", "download/**"],
  },
  {
    files: [
      "viewer3d.js",
      "service-worker.js",
      "playwright.config.js",
      "scripts/test-server.mjs",
      "tests/e2e/**/*.js",
    ],
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",
      globals: {
        ...globals.browser,
        ...globals.serviceworker,
        ...globals.node,
      },
    },
    rules: {
      ...js.configs.recommended.rules,
    },
  },
];
