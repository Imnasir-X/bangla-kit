import { open, readFile, realpath, stat } from "node:fs/promises";
import { basename, dirname, extname, join, relative, resolve, sep } from "node:path";
import { convertOffice, OFFICE_NOTES } from "bangla-kit/office";

const MOST = 50 * 1024 * 1024;

/** Convert one file inside `root` and save the result beside it, under a name nothing has yet. */
export async function convertBijoyFile(root: string, path: string): Promise<object> {
  const base = await realpath(root);
  // realpath also follows links, so a link cannot lead out of the folder.
  const file = await realpath(resolve(base, path)).catch(() => {
    throw new Error(`There is no file "${path}" in the allowed folder`);
  });
  if (!file.startsWith(base.endsWith(sep) ? base : base + sep))
    throw new Error("This file is outside the folder the user allowed");
  const info = await stat(file);
  if (!info.isFile()) throw new Error(`"${path}" is not a file`);
  if (info.size > MOST) throw new Error("The file is larger than 50 MB");
  const done = await convertOffice(await readFile(file));
  const result = {
    kind: done.kind,
    words: done.words,
    fonts: done.fonts,
    check: done.check,
    notes: done.notes.map(({ code, count }) => `${count} ${OFFICE_NOTES[code]}`),
    preview: done.text.slice(0, 1000),
  };
  if (done.words === 0)
    throw new Error("No Bijoy text was found in this file, so nothing was saved");
  const end = extname(file);
  const stem = join(dirname(file), basename(file, end));
  for (let n = 1; ; n++) {
    const to = `${stem}-unicode${n > 1 ? `-${n}` : ""}${end}`;
    try {
      const out = await open(to, "wx"); // fails when the file exists
      await out.writeFile(done.file).finally(() => out.close());
      return { saved: relative(base, to), ...result };
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== "EEXIST") throw err;
    }
  }
}
