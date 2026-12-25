import { createHash, timingSafeEqual } from "node:crypto";
import { createServer as createHttpServer, type Server, type ServerResponse } from "node:http";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { createServer, VERSION } from "./index.js";

export interface HttpOptions {
  only?: readonly string[];
  /** Default 127.0.0.1, which only this computer can reach. */
  host?: string;
  /** Names that a request may use for this server, such as bangla.example.com. */
  allowedHosts?: readonly string[];
  /** Websites that may call the server from a browser, such as https://example.com. */
  allowedOrigins?: readonly string[];
  /** A secret that every request must send as "Authorization: Bearer ...". */
  token?: string;
}

const LOCAL = ["localhost", "127.0.0.1", "[::1]"];
const MOST_BYTES = 5 * 1024 * 1024;

const digest = (text: string): Buffer => createHash("sha256").update(text).digest();

/** A bare host name from "example.com:3000", or undefined. */
function nameOf(host: string | undefined): string | undefined {
  try {
    return new URL(`http://${host}`).hostname;
  } catch {
    return undefined;
  }
}

function refuse(res: ServerResponse, status: number, message: string): void {
  res.writeHead(status, {
    "content-type": "application/json",
    connection: "close",
    ...(status === 401 && { "www-authenticate": "Bearer" }),
    ...(status === 405 && { allow: "POST" }),
  });
  res.end(JSON.stringify({ jsonrpc: "2.0", error: { code: -32000, message }, id: null }));
}

/**
 * The same tools over Streamable HTTP at /mcp. It keeps nothing between requests, so several copies
 * can run behind one address. /health answers "ok" for a load balancer.
 */
export function createHttpApp(opts: HttpOptions = {}): Server {
  const host = opts.host ?? "127.0.0.1";
  const local = LOCAL.includes(host) || host === "::1";
  if (!local && !opts.token)
    throw new Error(
      `Set a token in BANGLA_KIT_TOKEN before you open the server on ${host}, so that not everyone can use it`,
    );
  if (opts.token !== undefined && opts.token.length < 16)
    throw new Error("BANGLA_KIT_TOKEN must have at least 16 characters");
  createServer({ only: opts.only }); // a wrong group name fails now, not at the first request
  const hosts = new Set([...LOCAL, ...(opts.allowedHosts ?? [])].map((h) => h.toLowerCase()));
  const origins = new Set(opts.allowedOrigins ?? []);
  const token = opts.token === undefined ? undefined : digest(opts.token);

  const app = createHttpServer((req, res) => {
    const path = (req.url as string).split("?")[0];
    if (path === "/health" && req.method === "GET") {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ status: "ok", version: VERSION }));
      return;
    }
    if (path !== "/mcp") return refuse(res, 404, "The server is at /mcp");
    // A website must not reach a server on this computer through the reader's browser.
    if (!hosts.has(nameOf(req.headers.host) ?? ""))
      return refuse(res, 403, "This host name is not allowed. Start the server with --allow-host");
    const { origin } = req.headers;
    if (origin !== undefined && !origins.has(origin))
      return refuse(res, 403, "This website is not allowed. Start the server with --allow-origin");
    if (origin !== undefined) {
      res.setHeader("access-control-allow-origin", origin);
      res.setHeader("vary", "origin");
      if (req.method === "OPTIONS") {
        res.writeHead(204, {
          "access-control-allow-methods": "POST",
          "access-control-allow-headers":
            "authorization, content-type, accept, mcp-protocol-version",
        });
        res.end();
        return;
      }
    }
    const sent = /^Bearer (.+)$/i.exec(req.headers.authorization ?? "")?.[1] ?? "";
    if (token && !timingSafeEqual(digest(sent), token))
      return refuse(res, 401, "Send the token as: Authorization: Bearer ...");
    if (req.method !== "POST") return refuse(res, 405, "Use POST");

    const chunks: Buffer[] = [];
    let size = 0;
    req.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size <= MOST_BYTES) chunks.push(chunk);
      else if (!res.headersSent) refuse(res, 413, "The request is larger than 5 MB");
    });
    req.on("end", () => {
      if (res.headersSent) return;
      let body: unknown;
      try {
        body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      } catch {
        return refuse(res, 400, "The request is not JSON");
      }
      const server = createServer({ only: opts.only });
      const transport = new StreamableHTTPServerTransport({
        sessionIdGenerator: undefined,
        enableJsonResponse: true,
      });
      res.on("close", () => void server.close());
      server
        .connect(transport as Parameters<typeof server.connect>[0])
        .then(() => transport.handleRequest(req, res, body))
        .catch((err: unknown) => {
          console.error(err);
          if (!res.headersSent) refuse(res, 500, "Something went wrong in the server");
        });
    });
  });
  app.requestTimeout = 30_000;
  return app;
}
