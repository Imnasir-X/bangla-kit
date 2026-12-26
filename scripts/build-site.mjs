// Puts the website together: node scripts/build-site.mjs <folder>. Build the library first.
// It also tells the BanglaDesk service worker which files to keep, so the desk opens without internet.
import { createHash } from "node:crypto";
import { cpSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const site = process.argv[2];
if (!site) throw new Error("Usage: node scripts/build-site.mjs <folder>");

const copyInto = (from, to, ending) => {
  mkdirSync(join(site, to), { recursive: true });
  for (const f of readdirSync(join(root, from)))
    if (f.endsWith(ending)) cpSync(join(root, from, f), join(site, to, f));
};
cpSync(join(root, "docs/playground"), site, { recursive: true });
copyInto("packages/core/dist", "lib", ".js");
cpSync(join(root, "packages/banglish/dist/index.js"), join(site, "lib/banglish-model.js"));
cpSync(join(root, "packages/banglish/model.bin.gz"), join(site, "lib/model.bin.gz"));
copyInto("packages/core/test/fixtures", "data", ".json");

/** The page and everything it imports, however deep. */
function withImports(file, seen = new Set()) {
  if (seen.has(file)) return seen;
  seen.add(file);
  const text = readFileSync(join(site, file), "utf8");
  for (const [, path] of text.matchAll(/(?:from|import)\s*["'](\.{1,2}\/[^"']+\.js)["']/g))
    withImports(join(file, "..", path), seen);
  return seen;
}
const files = [
  ...withImports("bijoy-to-unicode/index.html", withImports("application-desk/desk.js")),
  "application-desk/index.html",
  "application-desk/desk.css",
  "application-desk/app.webmanifest",
  "application-desk/icon-192.png",
  "application-desk/icon-512.png",
  "site.css",
  "fonts/anek.css",
  "fonts/anek-bangla-bengali.woff2",
  "fonts/anek-bangla-latin.woff2",
].sort();

const hash = createHash("sha256");
for (const f of files) hash.update(f).update(readFileSync(join(site, f)));
const worker = join(site, "desk-sw.js");
const source = readFileSync(worker, "utf8");
const filled = source
  .replace('"dev"', JSON.stringify(hash.digest("hex").slice(0, 12)))
  .replace(/const FILES = \[\];/, `const FILES = ${JSON.stringify(files)};`);
if (!filled.includes("desk.js")) throw new Error("desk-sw.js was not filled in");
writeFileSync(worker, filled);
console.log(`${files.length} files kept for BanglaDesk`);
