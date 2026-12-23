// Reads and writes the zip container of Office files with the platform's own deflate.

export interface ZipEntry {
  name: string;
  flags: number;
  method: number;
  time: number;
  crc: number;
  /** Size after unpacking. */
  size: number;
  data: Uint8Array<ArrayBuffer>;
}

// Node 20.0 to 20.11 and older browsers know gzip but not "deflate-raw", the form inside a zip.
// Gzip is the same data between this fixed head and an 8-byte tail.
const GZIP_HEAD = new Uint8Array([0x1f, 0x8b, 8, 0, 0, 0, 0, 0, 0, 0xff]);
const GZIP_TAIL = 8;

/** Largest single part that will be unpacked. A tiny file can claim to hold gigabytes. */
const MAX_PART = 256 * 1024 * 1024;

const CRC = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of bytes) c = (CRC[(c ^ b) & 255] as number) ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

class TooLarge extends Error {}

async function pipe(
  input: (Uint8Array<ArrayBuffer> | DataView<ArrayBuffer>)[],
  stream: CompressionStream | DecompressionStream,
): Promise<Uint8Array<ArrayBuffer>> {
  const reader = new Blob(input).stream().pipeThrough(stream).getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > MAX_PART) {
      await reader.cancel();
      throw new TooLarge("This file is too large to convert");
    }
    parts.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

export function readZip(bytes: Uint8Array<ArrayBuffer>): ZipEntry[] {
  const damaged = new Error("This is not an Office file, or it is damaged");
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = bytes.length - 22;
  const stop = Math.max(0, end - 65535);
  while (end >= stop && v.getUint32(end, true) !== 0x06054b50) end--;
  if (end < stop) throw damaged;
  const count = v.getUint16(end + 10, true);
  let p = v.getUint32(end + 16, true);
  if (count === 0xffff || p === 0xffffffff) throw new Error("This file is too large to convert");
  const entries: ZipEntry[] = [];
  try {
    for (let i = 0; i < count; i++) {
      if (v.getUint32(p, true) !== 0x02014b50) throw damaged;
      const nameLen = v.getUint16(p + 28, true);
      const local = v.getUint32(p + 42, true);
      const start = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
      const packed = v.getUint32(p + 20, true);
      if (start + packed > bytes.length) throw damaged;
      entries.push({
        name: new TextDecoder().decode(bytes.subarray(p + 46, p + 46 + nameLen)),
        flags: v.getUint16(p + 8, true),
        method: v.getUint16(p + 10, true),
        time: v.getUint32(p + 12, true),
        crc: v.getUint32(p + 16, true),
        size: v.getUint32(p + 24, true),
        data: bytes.subarray(start, start + packed),
      });
      p += 46 + nameLen + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
    }
  } catch {
    throw damaged; // a DataView read outside the file
  }
  return entries;
}

export async function unpack(e: ZipEntry): Promise<Uint8Array<ArrayBuffer>> {
  if (e.flags & 1) throw new Error("This file is password protected");
  if (e.method === 0) return e.data;
  if (e.method !== 8) throw new Error("This file uses a compression that is not supported");
  // The zip already holds the checksum and size that end a gzip file, so this also checks the data.
  const tail = new DataView(new ArrayBuffer(8));
  tail.setUint32(0, e.crc, true);
  tail.setUint32(4, e.size, true);
  try {
    return await pipe([GZIP_HEAD, e.data, tail], new DecompressionStream("gzip"));
  } catch (err) {
    throw err instanceof TooLarge ? err : new Error("This file is damaged");
  }
}

export async function pack(
  name: string,
  bytes: Uint8Array<ArrayBuffer>,
  time = 0x00210000, // 1 January 1980, so the same input gives the same file
): Promise<ZipEntry> {
  const gzip = await pipe([bytes], new CompressionStream("gzip"));
  return {
    name,
    flags: 0x800, // the name is UTF-8
    method: 8,
    time,
    crc: crc32(bytes),
    size: bytes.length,
    data: gzip.subarray(GZIP_HEAD.length, gzip.length - GZIP_TAIL),
  };
}

export function writeZip(entries: readonly ZipEntry[]): Uint8Array<ArrayBuffer> {
  const names = entries.map((e) => new TextEncoder().encode(e.name));
  const total = entries.reduce(
    (n, e, i) => n + 76 + 2 * (names[i] as Uint8Array).length + e.data.length,
    22,
  );
  const out = new Uint8Array(total);
  const v = new DataView(out.buffer);
  const central: [ZipEntry, Uint8Array, number][] = [];
  let at = 0;
  const common = (e: ZipEntry, name: Uint8Array): void => {
    v.setUint16(at, 20, true);
    v.setUint16(at + 2, e.flags & ~8, true); // sizes are in the header, so no data descriptor
    v.setUint16(at + 4, e.method, true);
    v.setUint32(at + 6, e.time, true);
    v.setUint32(at + 10, e.crc, true);
    v.setUint32(at + 14, e.data.length, true);
    v.setUint32(at + 18, e.size, true);
    v.setUint16(at + 22, name.length, true);
    at += 26;
  };
  entries.forEach((e, i) => {
    const name = names[i] as Uint8Array;
    central.push([e, name, at]);
    v.setUint32(at, 0x04034b50, true);
    at += 4;
    common(e, name);
    out.set(name, at);
    out.set(e.data, at + name.length);
    at += name.length + e.data.length;
  });
  const dir = at;
  for (const [e, name, local] of central) {
    v.setUint32(at, 0x02014b50, true);
    v.setUint16(at + 4, 20, true);
    at += 6;
    common(e, name);
    v.setUint32(at + 10, local, true);
    out.set(name, at + 14);
    at += 14 + name.length;
  }
  v.setUint32(at, 0x06054b50, true);
  v.setUint16(at + 8, entries.length, true);
  v.setUint16(at + 10, entries.length, true);
  v.setUint32(at + 12, at - dir, true);
  v.setUint32(at + 16, dir, true);
  return out;
}
