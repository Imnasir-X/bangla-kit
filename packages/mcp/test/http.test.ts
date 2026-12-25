import type { AddressInfo } from "node:net";
import { request } from "node:http";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { createHttpApp, type HttpOptions } from "../src/http.js";

const open: ReturnType<typeof createHttpApp>[] = [];
afterEach(() => {
  for (const app of open.splice(0)) app.close();
});

async function start(opts?: HttpOptions): Promise<number> {
  const app = createHttpApp(opts);
  open.push(app);
  await new Promise<void>((done) => app.listen(0, "127.0.0.1", done));
  return (app.address() as AddressInfo).port;
}

/** fetch does not let a test choose the Host header. */
function send(
  port: number,
  path = "/mcp",
  { method = "POST", headers = {}, body = "{}" }: Record<string, never> | Sent = {},
): Promise<{ status: number; headers: Record<string, unknown>; text: string }> {
  return new Promise((done, fail) => {
    const req = request({ port, host: "127.0.0.1", path, method, headers }, (res) => {
      let text = "";
      res.on("data", (d) => (text += d));
      res.on("end", () => done({ status: res.statusCode as number, headers: res.headers, text }));
    });
    req.on("error", fail);
    req.end(method === "POST" ? body : undefined);
  });
}
interface Sent {
  method?: string;
  headers?: Record<string, string>;
  body?: string;
}

describe("over HTTP", () => {
  it("serves many people at once", async () => {
    const port = await start({ only: ["money"] });
    const answers = await Promise.all(
      ["1250", "99", "500000"].map(async (number) => {
        const client = new Client({ name: "test", version: "1" });
        await client.connect(
          new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${port}/mcp`)),
        );
        expect((await client.listTools()).tools).toHaveLength(6);
        const r = await client.callTool({ name: "to_words", arguments: { number } });
        await client.close();
        return r.structuredContent;
      }),
    );
    expect(answers).toEqual([
      { result: "এক হাজার দুই শত পঞ্চাশ" },
      { result: "নিরানব্বই" },
      { result: "পাঁচ লক্ষ" },
    ]);
  });

  it("answers a health check and refuses other paths and methods", async () => {
    const port = await start();
    expect(JSON.parse((await send(port, "/health", { method: "GET" })).text).status).toBe("ok");
    expect((await send(port, "/")).status).toBe(404);
    const get = await send(port, "/mcp", { method: "GET" });
    expect([get.status, get.headers.allow]).toEqual([405, "POST"]);
  });

  it("refuses other websites and host names", async () => {
    const port = await start({
      allowedHosts: ["bangla.example.com"],
      allowedOrigins: ["https://example.com"],
    });
    const status = async (headers: Record<string, string>, method = "POST") =>
      (await send(port, "/mcp", { headers, method })).status;
    expect(await status({ host: "evil.example" })).toBe(403);
    expect(await status({ host: "a b" })).toBe(403);
    expect(await status({ origin: "https://evil.example" })).toBe(403);
    expect(await status({ origin: "https://evil.example" }, "OPTIONS")).toBe(403);
    // Allowed, and refused only because {} is not a real request.
    expect(await status({ host: "bangla.example.com:443" })).not.toBe(403);
    const pre = await send(port, "/mcp", {
      method: "OPTIONS",
      headers: { origin: "https://example.com" },
    });
    expect([pre.status, pre.headers["access-control-allow-origin"]]).toEqual([
      204,
      "https://example.com",
    ]);
  });

  it("wants the token when there is one", async () => {
    const token = "a-long-test-token-1234";
    const port = await start({ token });
    expect((await send(port)).status).toBe(401);
    expect((await send(port, "/mcp", { headers: { authorization: "Bearer no" } })).status).toBe(
      401,
    );
    const right = await send(port, "/mcp", { headers: { authorization: `Bearer ${token}` } });
    expect(right.status).not.toBe(401);
  });

  it("does not open to the network without a good token", () => {
    expect(() => createHttpApp({ host: "0.0.0.0" })).toThrow(/BANGLA_KIT_TOKEN/);
    expect(() => createHttpApp({ host: "0.0.0.0", token: "short" })).toThrow(/16 characters/);
    expect(() => createHttpApp({ only: ["nmaes"] })).toThrow(/Unknown group/);
    expect(() => createHttpApp({ host: "0.0.0.0", token: "a-long-test-token-1234" })).not.toThrow();
  });

  it("refuses bodies that are not JSON or too large", async () => {
    const port = await start();
    expect((await send(port, "/mcp", { body: "{" })).status).toBe(400);
    const big = await send(port, "/mcp", { body: "x".repeat(6 * 1024 * 1024) }).catch(() => null);
    // The connection can close while the client is still sending.
    if (big) expect(big.status).toBe(413);
    expect((await send(port, "/health", { method: "GET" })).status).toBe(200);
  });

  it("does not tell a caller what broke inside", async () => {
    const port = await start();
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const broken = vi
      .spyOn(StreamableHTTPServerTransport.prototype, "handleRequest")
      .mockRejectedValue(new Error("secret path"));
    const r = await send(port);
    expect(r.status).toBe(500);
    expect(r.text).not.toContain("secret");
    expect(log).toHaveBeenCalled();
    broken.mockRestore();
    log.mockRestore();
  });
});
