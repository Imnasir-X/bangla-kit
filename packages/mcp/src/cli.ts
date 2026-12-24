#!/usr/bin/env node
import { parseArgs } from "node:util";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createServer, VERSION } from "./index.js";

try {
  const { values } = parseArgs({
    options: { version: { type: "boolean" }, only: { type: "string" } },
    strict: false, // a client may add options of its own
  });
  if (values.version) {
    console.log(VERSION);
    process.exit(0);
  }
  if (values.only === true) throw new Error("--only needs names, for example --only names,sms");
  const only = values.only
    ?.toString()
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const server = createServer({ only });
  await server.connect(new StdioServerTransport());
  console.error(`bangla-kit-mcp ${VERSION} running on stdio`);
} catch (err) {
  console.error((err as Error).message);
  process.exit(1);
}
