// The server inside the Claude Desktop extension, bangla-kit.mcpb. scripts/bundle.mjs builds it.
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createServer, VERSION } from "./index.js";
import { settingsFrom } from "./settings.js";

createServer(settingsFrom(process.env, (message) => console.error(message)))
  .connect(new StdioServerTransport())
  .then(() => console.error(`bangla-kit-mcp ${VERSION} running in Claude Desktop`))
  .catch((err: unknown) => {
    console.error(err);
    process.exit(1);
  });
