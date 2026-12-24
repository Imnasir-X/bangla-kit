import { defineConfig } from "tsup";

const shared = { sourcemap: true, treeshake: true, target: "es2022" } as const;

export default defineConfig([
  {
    ...shared,
    entry: [
      "src/index.ts",
      "src/zod.ts",
      "src/office.ts",
      "src/campaign.ts",
      "src/messages.ts",
      "src/guard.ts",
      "src/papers.ts",
      "src/upazilas.ts",
    ],
    format: ["esm", "cjs"],
    dts: true,
  },
  { ...shared, entry: ["src/cli.ts"], format: ["esm"], sourcemap: false, platform: "node" },
]);
