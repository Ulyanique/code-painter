import js from "@eslint/js";
import globals from "globals";

export default [
  {
    ignores: ["vendor/**", "download/**"],
  },
  {
    files: ["viewer3d.js", "service-worker.js"],
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",
      globals: {
        ...globals.browser,
        ...globals.serviceworker,
      },
    },
    rules: {
      ...js.configs.recommended.rules,
    },
  },
];
