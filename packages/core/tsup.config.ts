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
      "src/exam.ts",
      "src/papers.ts",
      "src/upazilas.ts",
      "src/orders.ts",
      "src/voice.ts",
    ],
    format: ["esm", "cjs"],
    dts: true,
  },
  {
    ...shared,
    // On their own, with their word lists as plain letters: escaped, it is twice the size.
    entry: ["src/banglish.ts", "src/factory.ts"],
    format: ["esm", "cjs"],
    dts: true,
    esbuildOptions: (o) => {
      o.charset = "utf8";
    },
  },
  { ...shared, entry: ["src/cli.ts"], format: ["esm"], sourcemap: false, platform: "node" },
]);
