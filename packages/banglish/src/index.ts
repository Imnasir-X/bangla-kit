import type { BanglishModel } from "bangla-kit/banglish";
import { readModel } from "./model.js";
import { SentenceReader } from "./reader.js";

export type { BanglishModel } from "bangla-kit/banglish";

/** Makes a model from the bytes of model.bin.gz, unpacked or not. */
export async function createBanglish(bytes: Uint8Array): Promise<BanglishModel> {
  const packed = bytes[0] === 0x1f && bytes[1] === 0x8b;
  return new SentenceReader(readModel(packed ? await gunzip(bytes) : bytes));
}

/**
 * Loads the model that comes with this package. Do it once and keep the result: it takes about a third
 * of a second. In a browser, pass the address where you put model.bin.gz.
 * @example
 * const model = await loadBanglish();
 * banglishToBangla("boi pore ghumabo", { model }).text;
 */
export async function loadBanglish(
  from: string | URL = new URL("../model.bin.gz", import.meta.url),
): Promise<BanglishModel> {
  if (typeof from !== "string" && from.protocol === "file:") {
    const { readFile } = await import("node:fs/promises");
    return createBanglish(await readFile(from));
  }
  const answer = await fetch(from);
  if (!answer.ok) throw new Error(`The Banglish model could not be loaded (${answer.status}).`);
  return createBanglish(new Uint8Array(await answer.arrayBuffer()));
}

async function gunzip(bytes: Uint8Array): Promise<Uint8Array> {
  const plain = new Blob([bytes as Uint8Array<ArrayBuffer>])
    .stream()
    .pipeThrough(new DecompressionStream("gzip"));
  return new Uint8Array(await new Response(plain).arrayBuffer());
}
