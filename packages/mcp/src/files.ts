import { constants } from "node:fs";
import { open, realpath, stat, type FileHandle } from "node:fs/promises";
import { basename, dirname, extname, join, relative, resolve, sep } from "node:path";
import { convertOffice, OFFICE_NOTES } from "bangla-kit/office";

const MOST = 50 * 1024 * 1024;
const OUTSIDE = "This file is outside the folder the user allowed";

/**
 * Open a file and make sure that the opened file, not only its name, is inside `base`. Another program
 * could put a link in its place between a check and the opening. `base` must be a real path.
 */
export async function openInside(base: string, file: string, flags: number): Promise<FileHandle> {
  const handle = await open(file, flags);
  try {
    const real = await realpath(file);
    const [opened, named] = await Promise.all([
      handle.stat({ bigint: true }),
      stat(real, { bigint: true }),
    ]);
    const inside = real.startsWith(base.endsWith(sep) ? base : base + sep);
    if (!inside || opened.ino !== named.ino || opened.dev !== named.dev) throw new Error(OUTSIDE);
    return handle;
  } catch (err) {
    await handle.close();
    throw err;
  }
}

/** Convert one file inside `root` and save the result beside it, under a name nothing has yet. */
export async function convertBijoyFile(root: string, path: string): Promise<object> {
  const base = await realpath(root).catch(() => {
    throw new Error(`The allowed folder "${root}" is not there. Ask the user to choose it again`);
  });
  const file = await realpath(resolve(base, path)).catch(() => {
    throw new Error(`There is no file "${path}" in the allowed folder`);
  });
  if (!file.startsWith(base.endsWith(sep) ? base : base + sep)) throw new Error(OUTSIDE);
  if (!(await stat(file)).isFile()) throw new Error(`"${path}" is not a file`);
  // Windows has neither flag. Without O_NONBLOCK, a pipe put in its place would hang the server.
  const { O_RDONLY, O_NOFOLLOW = 0, O_NONBLOCK = 0 } = constants;
  const input = await openInside(base, file, O_RDONLY | O_NOFOLLOW | O_NONBLOCK);
  const data = await (async () => {
    if ((await input.stat()).size > MOST) throw new Error("The file is larger than 50 MB");
    return input.readFile();
  })().finally(() => input.close());

  const done = await convertOffice(data);
  if (done.words === 0)
    throw new Error("No Bijoy text was found in this file, so nothing was saved");
  const end = extname(file);
  const stem = join(dirname(file), basename(file, end));
  for (let n = 1; ; n++) {
    const to = `${stem}-unicode${n > 1 ? `-${n}` : ""}${end}`;
    try {
      // O_EXCL fails when the file exists.
      const { O_WRONLY, O_CREAT, O_EXCL } = constants;
      const out = await openInside(base, to, O_WRONLY | O_CREAT | O_EXCL);
      await out.writeFile(done.file).finally(() => out.close());
      return {
        saved: relative(base, to),
        kind: done.kind,
        words: done.words,
        fonts: done.fonts,
        check: done.check,
        notes: done.notes.map(({ code, count }) => `${count} ${OFFICE_NOTES[code]}`),
        preview: done.text.slice(0, 1000),
      };
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== "EEXIST") throw err;
    }
  }
}
