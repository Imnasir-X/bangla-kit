import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "bangla-kit/campaign": new URL("./packages/core/src/campaign.ts", import.meta.url).pathname,
      "bangla-kit/guard": new URL("./packages/core/src/guard.ts", import.meta.url).pathname,
      "bangla-kit/exam": new URL("./packages/core/src/exam.ts", import.meta.url).pathname,
      "bangla-kit/messages": new URL("./packages/core/src/messages.ts", import.meta.url).pathname,
      "bangla-kit/papers": new URL("./packages/core/src/papers.ts", import.meta.url).pathname,
      "bangla-kit/upazilas": new URL("./packages/core/src/upazilas.ts", import.meta.url).pathname,
      "bangla-kit/orders": new URL("./packages/core/src/orders.ts", import.meta.url).pathname,
      "bangla-kit/office": new URL("./packages/core/src/office.ts", import.meta.url).pathname,
      "bangla-kit/factory": new URL("./packages/core/src/factory.ts", import.meta.url).pathname,
      "bangla-kit/voice": new URL("./packages/core/src/voice.ts", import.meta.url).pathname,
      "bangla-kit/banglish": new URL("./packages/core/src/banglish.ts", import.meta.url).pathname,
      "bangla-kit-banglish": new URL("./packages/banglish/src/index.ts", import.meta.url).pathname,
      "bangla-kit": new URL("./packages/core/src/index.ts", import.meta.url).pathname,
    },
  },
  test: {
    include: ["packages/*/test/**/*.test.ts", "spec/*.test.ts"],
    coverage: {
      provider: "v8",
      include: ["packages/*/src/**/*.ts"],
      exclude: ["packages/*/src/cli.ts", "packages/mcp/src/desktop.ts"],
      reporter: ["text", "lcov", "json-summary"],
      thresholds: { lines: 90, functions: 90, branches: 85, statements: 90 },
    },
  },
});
