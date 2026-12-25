#!/usr/bin/env node
import { stat } from "node:fs/promises";
import { parseArgs } from "node:util";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createHttpApp } from "./http.js";
import { createServer, GROUPS, SETS, VERSION } from "./index.js";

const HELP = `bangla-kit-mcp ${VERSION}

  --only names,sms      load only these sets, groups or tools
                        sets: ${Object.keys(SETS).join(", ")}
                        groups: ${Object.keys(GROUPS).join(", ")}
  --files ./letters     let the assistant convert Bijoy files in this one folder
  --http 3333           serve many people over HTTP at /mcp, not one app over stdio
  --host 0.0.0.0        with --http: open it to the network (needs BANGLA_KIT_TOKEN)
  --allow-host NAME     with --http: a name people use for this server
  --allow-origin URL    with --http: a website that may call it
  --version`;

const list = (text: string | undefined): string[] | undefined =>
  text
    ?.split(",")
    .map((s) => s.trim())
    .filter(Boolean);

try {
  const { values } = parseArgs({
    options: {
      version: { type: "boolean" },
      help: { type: "boolean" },
      only: { type: "string" },
      files: { type: "string" },
      http: { type: "string" },
      host: { type: "string" },
      "allow-host": { type: "string" },
      "allow-origin": { type: "string" },
    },
    strict: false, // a client may add options of its own
  });
  const read = (name: string, example: string): string | undefined => {
    const value = values[name];
    if (value === true || value === "")
      throw new Error(`--${name} needs a value, for example ${example}`);
    return value as string | undefined;
  };
  if (values.version || values.help) {
    console.log(values.version ? VERSION : HELP);
    process.exit(0);
  }
  const only = list(read("only", "--only names,sms"));
  const files = read("files", "--files ./letters");
  const http = read("http", "--http 3333");
  if (http === undefined) {
    if (files !== undefined && !(await stat(files).catch(() => null))?.isDirectory())
      throw new Error(`--files: there is no folder "${files}"`);
    await createServer({ only, files }).connect(new StdioServerTransport());
    console.error(`bangla-kit-mcp ${VERSION} running on stdio`);
  } else {
    if (files !== undefined) throw new Error("--files works only without --http");
    const port = Number(http);
    if (!Number.isInteger(port) || port < 0 || port > 65535)
      throw new Error("--http needs a port, for example --http 3333");
    const host = read("host", "--host 0.0.0.0") ?? "127.0.0.1";
    const app = createHttpApp({
      only,
      host,
      allowedHosts: list(read("allow-host", "--allow-host bangla.example.com")),
      allowedOrigins: list(read("allow-origin", "--allow-origin https://example.com")),
      token: process.env.BANGLA_KIT_TOKEN || undefined,
    });
    app.on("error", (err) => {
      console.error(err.message);
      process.exit(1);
    });
    app.listen(port, host, () => {
      const at = app.address() as { port: number };
      console.error(`bangla-kit-mcp ${VERSION} running on http://${host}:${at.port}/mcp`);
    });
    for (const signal of ["SIGINT", "SIGTERM"] as const)
      process.on(signal, () => app.close(() => process.exit(0)));
  }
} catch (err) {
  console.error((err as Error).message);
  process.exit(1);
}
