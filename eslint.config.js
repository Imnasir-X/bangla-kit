import js from "@eslint/js";
import tseslint from "typescript-eslint";
import prettier from "eslint-config-prettier";

const nodeGlobals = { console: "readonly", process: "readonly", URL: "readonly" };

export default tseslint.config(
  { ignores: ["**/dist/**", "**/coverage/**", "**/node_modules/**"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  { languageOptions: { globals: nodeGlobals } },
  {
    files: ["docs/playground/**/*.js"],
    languageOptions: {
      globals: Object.fromEntries(
        "Blob Response DOMParser XMLSerializer TextDecoder TextEncoder CompressionStream DecompressionStream"
          .split(" ")
          .map((name) => [name, "readonly"]),
      ),
    },
  },
  prettier,
);
