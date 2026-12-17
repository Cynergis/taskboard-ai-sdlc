import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["node_modules", "test-results", "playwright-report", ".claude", ".gate", ".verify"] },
  ...tseslint.configs.recommended,
  { files: ["public/**/*.js"], languageOptions: { sourceType: "module" } },
);
