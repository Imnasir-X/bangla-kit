import js from "@eslint/js";
import tseslint from "typescript-eslint";
import prettier from "eslint-config-prettier";

const nodeGlobals = Object.fromEntries(
  "Buffer TextEncoder URL console performance process".split(" ").map((name) => [name, "readonly"]),
);

const browserGlobals = Object.fromEntries(
  (
    "Image Request addEventListener caches clearTimeout confirm document fetch getSelection " +
    "localStorage location navigator scrollTo self setTimeout window"
  )
    .split(" ")
    .map((name) => [name, "readonly"]),
);

export default tseslint.config(
  { ignores: ["**/dist/**", "**/coverage/**", "**/node_modules/**", "**/target/**"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  { languageOptions: { globals: nodeGlobals } },
  { files: ["docs/**/*.js"], languageOptions: { globals: browserGlobals } },
  prettier,
);
