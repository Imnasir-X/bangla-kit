import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { extname, join } from "node:path";
import { test as base, expect } from "@playwright/test";

const TYPES: Record<string, string> = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".webmanifest": "application/manifest+json",
};

interface Site {
  url: string;
  /** Like pulling out the internet cable. */
  stop(): Promise<void>;
}

/** Each worker builds the site once. Each test gets its own server, so it can switch it off. */
export const test = base.extend<{ site: Site; clean: void }, { folder: string }>({
  folder: [
    // eslint-disable-next-line no-empty-pattern
    async ({}, use) => {
      const folder = mkdtempSync(join(tmpdir(), "bangla-kit-site-"));
      execFileSync("node", ["scripts/build-site.mjs", folder]);
      await use(folder);
      rmSync(folder, { recursive: true });
    },
    { scope: "worker" },
  ],
  site: async ({ folder }, use) => {
    const server = createServer((req, res) => {
      const path = new URL(req.url ?? "/", "http://x").pathname.replace(/\/$/, "/index.html");
      try {
        const body = readFileSync(join(folder, path));
        res.writeHead(200, { "content-type": TYPES[extname(path)] ?? "application/octet-stream" });
        res.end(body);
      } catch {
        res.writeHead(404).end();
      }
    });
    await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
    const stop = () =>
      new Promise<void>((done) => {
        server.close(() => done());
        server.closeAllConnections();
      });
    await use({ url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/`, stop });
    if (server.listening) await stop();
  },
  /** No test may cause a page error or a request to another site: nothing is uploaded. */
  clean: [
    async ({ context, site }, use) => {
      const bad: string[] = [];
      context.on("weberror", (e) => bad.push(String(e.error())));
      context.on("request", (r) => {
        if (!/^(blob|data):/.test(r.url()) && !r.url().startsWith(site.url)) bad.push(r.url());
      });
      await use();
      expect(bad).toEqual([]);
    },
    { auto: true },
  ],
});
export { expect };
