// Makes desktop/dist/bangla-kit.mcpb, the file that installs the server in Claude Desktop with a double click,
// and then runs what is in it the way Claude does. Run "pnpm build" first.
import assert from "node:assert/strict";
import { cp, mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, sep } from "node:path";
import { fileURLToPath } from "node:url";
import {
  getMcpConfigForManifest,
  packExtension,
  unpackExtension,
  validateManifest,
} from "@anthropic-ai/mcpb";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { build } from "tsup";
import { createServer } from "../dist/index.js";

const root = fileURLToPath(new URL("..", import.meta.url));
const stage = join(root, "desktop/dist/bangla-kit");
const out = join(root, "desktop/dist/bangla-kit.mcpb");

// 1. One file with everything in it, so that there is nothing to install.
await rm(stage, { recursive: true, force: true });
await mkdir(stage, { recursive: true });
await build({
  config: false,
  silent: true,
  entry: { index: join(root, "src/desktop.ts") },
  outDir: join(stage, "server"),
  format: ["cjs"],
  target: "node20",
  noExternal: [/.*/],
  splitting: false,
  shims: true, // gives import.meta.url in this format, which is how the Banglish model finds its file
  minify: true,
  metafile: true,
  esbuildOptions: (o) => {
    o.charset = "utf8";
  },
});

// 2. The licence of every package that is now in that file.
const metafile = join(stage, "server", "metafile-cjs.json");
const { inputs } = JSON.parse(await readFile(metafile, "utf8"));
await rm(metafile);
const folders = new Set(
  Object.keys(inputs)
    .map((file) => /^.*node_modules\/(?:@[^/]+\/)?[^/]+/.exec(file)?.[0])
    .filter(Boolean),
);
const licences = [];
for (const folder of [...folders].sort()) {
  const { name, version, license } = JSON.parse(
    await readFile(join(folder, "package.json"), "utf8"),
  );
  const file = (await readdir(folder)).find((f) => /^licen[cs]e/i.test(f));
  assert(file, `${name} has no licence file`);
  licences.push(`${name} ${version} (${license})\n\n${await readFile(join(folder, file), "utf8")}`);
}
const line = `\n\n${"-".repeat(80)}\n\n`;
await writeFile(join(stage, "THIRD_PARTY_LICENSES.txt"), licences.join(line));
await cp(join(root, "../core/THIRD_PARTY.md"), join(stage, "THIRD_PARTY.md"));
await cp(join(root, "../banglish/model.bin.gz"), join(stage, "model.bin.gz"));
await cp(join(root, "../banglish/THIRD_PARTY.md"), join(stage, "THIRD_PARTY_BANGLISH.md"));
await cp(join(root, "LICENSE"), join(stage, "LICENSE"));
await cp(join(root, "desktop/icon.png"), join(stage, "icon.png"));

// 3. The manifest, with the version and the tools that the server really has.
const manifest = JSON.parse(await readFile(join(root, "desktop/manifest.json"), "utf8"));
manifest.version = JSON.parse(await readFile(join(root, "package.json"), "utf8")).version;

async function talkTo(transport, work) {
  const client = new Client({ name: "bundle", version: "1" });
  await client.connect(transport);
  try {
    return await work(client);
  } finally {
    await client.close();
  }
}
const { InMemoryTransport } = await import("@modelcontextprotocol/sdk/inMemory.js");
const [mine, its] = InMemoryTransport.createLinkedPair();
await createServer({ files: "." }).connect(its);
manifest.tools = await talkTo(mine, async (client) =>
  (await client.listTools()).tools.map(({ name, title }) => ({ name, description: title })),
);
manifest.prompts_generated = true;
await writeFile(join(stage, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);

await rm(out, { force: true });
assert(validateManifest(join(stage, "manifest.json")), "The manifest is not valid");
assert(await packExtension({ extensionPath: stage, outputPath: out, silent: true }));

// 4. Unpack it in a folder with a space and Bangla in its name, and start it as Claude Desktop does.
const place = await mkdtemp(join(tmpdir(), "bangla kit বাংলা "));
try {
  const installed = join(place, "extension");
  assert(await unpackExtension({ mcpbPath: out, outputDir: installed, silent: true }));
  const start = async (userConfig, work) => {
    const config = await getMcpConfigForManifest({
      manifest: JSON.parse(await readFile(join(installed, "manifest.json"), "utf8")),
      extensionPath: installed,
      systemDirs: {},
      userConfig,
      pathSeparator: sep,
    });
    const command = config.command === "node" ? process.execPath : config.command;
    const transport = new StdioClientTransport({ ...config, command, cwd: place, stderr: "pipe" });
    return talkTo(transport, work);
  };
  const names = async (client) => (await client.listTools()).tools.map((t) => t.name);

  // Nothing filled in: every tool but the one for files.
  await start({}, async (client) => {
    assert.equal(client.getServerVersion().version, manifest.version);
    assert.equal((await names(client)).length, manifest.tools.length - 1);
    const r = await client.callTool({ name: "to_taka", arguments: { amount: "1250.50" } });
    assert.equal(
      r.structuredContent.result.normalize("NFC"),
      "এক হাজার দুই শত পঞ্চাশ টাকা পঞ্চাশ পয়সা মাত্র".normalize("NFC"),
    );
    const b = await client.callTool({
      name: "banglish_to_bangla",
      arguments: { text: "ami boi pore ghumabo" },
    });
    // Without the model this is পরে, "after".
    assert.match(b.structuredContent.text, /পড়ে|প\u09DCে/);
  });
  // A folder and a kind of work, one of them with a typing mistake.
  await mkdir(join(place, "আমার ফাইল"));
  await start({ folder: join(place, "আমার ফাইল"), work: "Shop" }, async (client) => {
    const list = await names(client);
    assert(list.includes("convert_bijoy_file") && !list.includes("match_names"));
    const r = await client.callTool({ name: "convert_bijoy_file", arguments: { path: "x.docx" } });
    assert.match(r.content[0].text, /There is no file/);
  });
  await start({ work: "shoop" }, async (client) =>
    assert.equal((await names(client)).length, manifest.tools.length - 1),
  );
} finally {
  await rm(place, { recursive: true, force: true });
}
const kb = Math.round((await stat(out)).size / 1024);
console.log(
  `${out.slice(dirname(dirname(root)).length + 1)}: ${kb} KB, ${manifest.tools.length} tools`,
);
