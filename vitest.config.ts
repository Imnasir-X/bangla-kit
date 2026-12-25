import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "bangla-kit/voice": new URL("./packages/core/src/voice.ts", import.meta.url).pathname,
      "bangla-kit/banglish": new URL("./packages/core/src/banglish.ts", import.meta.url).pathname,
      "bangla-kit": new URL("./packages/core/src/index.ts", import.meta.url).pathname,
    },
  },
  test: {
    include: ["packages/*/test/**/*.test.ts", "spec/*.test.ts"],
    coverage: {
      provider: "v8",
      include: ["packages/*/src/**/*.ts"],
      exclude: ["packages/*/src/cli.ts"],
      reporter: ["text", "lcov", "json-summary"],
      thresholds: { lines: 90, functions: 90, branches: 85, statements: 90 },
    },
  },
});
