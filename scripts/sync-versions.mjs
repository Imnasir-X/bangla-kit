// Runs after "changeset version", so the MCP registry file always names the version on npm.
import { readFileSync, writeFileSync } from "node:fs";

const at = (file) => new URL(`../packages/mcp/${file}`, import.meta.url);
const { version } = JSON.parse(readFileSync(at("package.json"), "utf8"));
const server = JSON.parse(readFileSync(at("server.json"), "utf8"));
server.version = version;
for (const p of server.packages) p.version = version;
writeFileSync(at("server.json"), JSON.stringify(server, null, 2) + "\n");
