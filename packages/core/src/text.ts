export interface CleanTextOptions {
  /** Convert digits: "bn" to Bangla, "en" to ASCII. Default leaves digits alone. */
  digits?: "bn" | "en";
  /** Replace a pipe "|" used as a full stop after Bangla text with the dari "।". Default true. */
  fixDari?: boolean;
}

// Zero-width space, word joiner, BOM, soft hyphen. ZWJ and ZWNJ are kept: Bangla needs them (র‍্যাব).
const INVISIBLE = /[\u200B\u2060\uFEFF\u00AD]/g;
const BN_CHAR = "[\u0980-\u09FF]";
const GLUED_PIPE = new RegExp(`${BN_CHAR}\\|(?:\\s|$)`);
const PIPE_AFTER_BN = new RegExp(`(${BN_CHAR})\\s*\\|`, "g");
// A Markdown table separator row: --- | :---: | ---
const TABLE_SEPARATOR = /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?\s*$/;

/** Mark every line that belongs to a Markdown table, so its pipes are left alone. */
function tableLines(lines: string[]): boolean[] {
  const flags = lines.map((line) => {
    const trimmed = line.trim();
    if (trimmed.startsWith("|")) return true;
    // "আমি খাই| সে যায়|" is two sentences: a pipe right after a letter stands for a dari.
    return (trimmed.match(/\|/g) ?? []).length >= 2 && !GLUED_PIPE.test(trimmed);
  });
  for (let i = 0; i < lines.length; i++) {
    if (!TABLE_SEPARATOR.test((lines[i] as string).trim())) continue;
    flags[i] = true;
    for (let j = i - 1; j >= 0 && (lines[j] as string).includes("|"); j--) flags[j] = true;
    for (let j = i + 1; j < lines.length && (lines[j] as string).includes("|"); j++)
      flags[j] = true;
  }
  return flags;
}

/**
 * Clean Bangla text: Unicode NFC, invisible characters removed, spaces collapsed,
 * spacing around the dari "।" fixed, and stray pipes turned into dari.
 *
 * Markdown tables keep their pipes: lines that start with "|", lines with two or more
 * spaced pipes, and rows next to a separator row.
 */
export function cleanText(input: string, opts: CleanTextOptions = {}): string {
  if (typeof input !== "string") throw new TypeError("cleanText expects a string");
  let s = input.normalize("NFC").replace(INVISIBLE, "");
  s = s.replace(/\r\n?/g, "\n");

  const lines = s.split("\n");
  const inTable = tableLines(lines);
  const fixDari = opts.fixDari ?? true;
  for (let i = 0; i < lines.length; i++) {
    if (inTable[i]) continue;
    let line = lines[i] as string;
    if (fixDari) line = line.replace(PIPE_AFTER_BN, "$1।");
    lines[i] = line.replace(/[ \t\u00A0]*।[ \t\u00A0]*/g, "। ");
  }
  s = lines.join("\n");

  s = s.replace(/[ \t\u00A0]+/g, " ");
  s = s.replace(/ +([,!?;:])/g, "$1");
  s = s
    .split("\n")
    .map((line) => line.trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  if (opts.digits === "bn") s = s.replace(/[0-9]/g, (d) => "০১২৩৪৫৬৭৮৯"[Number(d)] as string);
  if (opts.digits === "en") s = s.replace(/[০-৯]/g, (d) => String("০১২৩৪৫৬৭৮৯".indexOf(d)));
  return s;
}
