import i18next from "eslint-plugin-i18next";
import tsParser from "@typescript-eslint/parser";
import tsPlugin from "@typescript-eslint/eslint-plugin";
import reactHooks from "eslint-plugin-react-hooks";
import js from "@eslint/js";
import globals from "globals";

export default [
  // Written by specta (cargo test --lib export_bindings).
  { ignores: ["src/bindings.ts"] },
  {
    files: ["src/**/*.{ts,tsx}"],
    languageOptions: {
      parser: tsParser,
      parserOptions: {
        projectService: true,
        ecmaFeatures: {
          jsx: true,
        },
      },
    },
    plugins: {
      i18next,
      "@typescript-eslint": tsPlugin,
      "react-hooks": reactHooks,
    },
    rules: {
      // Hooks called in the same order on every render (audit Q12); a
      // missing dependency fails, unless a comment says why it is left out
      // (read once at mount, stable refs: audit TST11).
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "error",
      // A promise is awaited, returned, or marked `void` on purpose.
      "@typescript-eslint/no-floating-promises": "error",
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
      ],
      // Catch text in JSX that should be translated
      "i18next/no-literal-string": [
        "error",
        {
          markupOnly: true, // Only check JSX content, not all strings
          ignoreAttribute: [
            "className",
            "style",
            "type",
            "id",
            "name",
            "key",
            "data-*",
            "aria-*",
          ], // Ignore common non-translatable attributes
        },
      ],
      // One drawn icon per meaning, in src/ui/icones/traces.ts (audit I16).
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "lucide-react",
              message:
                "Use <Icone symbole> (src/ui/icones/traces.ts); lucide is for the Windows title bar only.",
            },
          ],
        },
      ],
    },
  },
  {
    // The Windows caption buttons draw Windows' own glyphs.
    files: ["src/app/BarreTitre.tsx"],
    rules: { "no-restricted-imports": "off" },
  },
  // klythi.app (audit Q11): the page's scripts run in the browser, the
  // worker on Cloudflare (its tests: scripts/site-worker.test.mjs).
  {
    files: ["site/**/*.{js,mjs}"],
    ...js.configs.recommended,
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",
      globals: { ...globals.browser },
    },
    rules: {
      ...js.configs.recommended.rules,
      // French text: non-breaking spaces before « : ; ? ! » are meant.
      "no-irregular-whitespace": [
        "error",
        { skipStrings: true, skipTemplates: true, skipRegExps: true },
      ],
    },
  },
  {
    files: ["site/_worker.js"],
    languageOptions: {
      globals: { ...globals.serviceworker, HTMLRewriter: "readonly" },
    },
  },
];
