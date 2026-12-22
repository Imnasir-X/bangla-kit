// A small XML reader and writer for Office files. It keeps everything it does not understand exactly
// as it was, which matters more here than being a complete parser. No entity is ever fetched.

export interface El {
  tag: string;
  /** Values stay escaped, as in the file. */
  attrs: [string, string][];
  /** Text, comments and processing instructions are kept as raw strings. */
  kids: (El | string)[];
  parent: El | undefined;
}

export const isEl = (k: El | string): k is El => typeof k !== "string";
const TAG = /<([^\s/>!?]+)((?:\s+[^\s=/>]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>/y;
const ATTR = /([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;

export function parseXml(xml: string): El {
  const damaged = (): Error => new Error("This file is damaged: its XML cannot be read");
  const root: El = { tag: "", attrs: [], kids: [], parent: undefined };
  let at = root;
  let i = 0;
  const raw = (end: number): void => {
    if (end > i) at.kids.push(xml.slice(i, end));
    i = end;
  };
  const past = (mark: string): number => {
    const end = xml.indexOf(mark, i);
    if (end < 0) throw damaged();
    return end + mark.length;
  };
  while (i < xml.length) {
    const open = xml.indexOf("<", i);
    if (open < 0) {
      raw(xml.length);
      break;
    }
    raw(open);
    if (xml.startsWith("<!--", i)) raw(past("-->"));
    else if (xml.startsWith("<![CDATA[", i)) raw(past("]]>"));
    else if (xml.startsWith("<?", i)) raw(past("?>"));
    else if (xml.startsWith("</", i)) {
      const end = past(">");
      if (at.parent === undefined || xml.slice(i + 2, end - 1).trim() !== at.tag) throw damaged();
      at = at.parent;
      i = end;
    } else {
      TAG.lastIndex = i;
      const m = TAG.exec(xml);
      if (!m) throw damaged(); // also refuses <!DOCTYPE, which Office files never have
      const el: El = {
        tag: m[1] as string,
        attrs: [...(m[2] as string).matchAll(ATTR)].map((a) => [
          a[1] as string,
          a[2] ?? (a[3] as string).replace(/"/g, "&quot;"),
        ]),
        kids: [],
        parent: at,
      };
      at.kids.push(el);
      if (m[3] === "") at = el;
      i = TAG.lastIndex;
    }
  }
  if (at !== root) throw damaged();
  return root;
}

export function writeXml(root: El): string {
  const out: string[] = [];
  const walk = (el: El): void => {
    for (const k of el.kids) {
      if (!isEl(k)) {
        out.push(k);
        continue;
      }
      out.push("<", k.tag);
      for (const [n, v] of k.attrs) out.push(" ", n, '="', v, '"');
      if (k.kids.length === 0) out.push("/>");
      else {
        out.push(">");
        walk(k);
        out.push("</", k.tag, ">");
      }
    }
  };
  walk(root);
  return out.join("");
}

const NAMED: Record<string, string> = { lt: "<", gt: ">", amp: "&", quot: '"', apos: "'" };
export const unescapeXml = (s: string): string =>
  s.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(\w+));/gi, (all, hex, dec, name) => {
    if (name !== undefined) return NAMED[name as string] ?? (all as string);
    const n = hex !== undefined ? parseInt(hex as string, 16) : Number(dec);
    return n <= 0x10ffff ? String.fromCodePoint(n) : (all as string);
  });
export const escapeXml = (s: string): string =>
  s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c] ?? "&quot;");

export function textOf(el: El): string {
  let out = "";
  for (const k of el.kids) {
    if (isEl(k)) out += textOf(k);
    else if (k.startsWith("<![CDATA[")) out += k.slice(9, -3);
    else if (!k.startsWith("<")) out += unescapeXml(k);
  }
  return out;
}
export function setText(el: El, text: string): void {
  el.kids = text === "" ? [] : [escapeXml(text)];
  setAttr(el, "xml:space", "preserve");
}

export function attr(el: El | undefined, name: string): string | undefined {
  const hit = el?.attrs.find((a) => a[0] === name);
  return hit && unescapeXml(hit[1]);
}
export function setAttr(el: El, name: string, value: string | undefined): void {
  const i = el.attrs.findIndex((a) => a[0] === name);
  if (value === undefined) {
    if (i >= 0) el.attrs.splice(i, 1);
  } else if (i >= 0) (el.attrs[i] as [string, string])[1] = escapeXml(value);
  else el.attrs.push([name, escapeXml(value)]);
}

export const child = (el: El | undefined, tag: string): El | undefined =>
  el?.kids.find((k): k is El => isEl(k) && k.tag === tag);
export const children = (el: El | undefined, tag?: string): El[] =>
  (el?.kids ?? []).filter((k): k is El => isEl(k) && (tag === undefined || k.tag === tag));
/** Every element with one of these tags, in document order. */
export function all(el: El, ...tags: string[]): El[] {
  const out: El[] = [];
  const walk = (e: El): void => {
    for (const k of e.kids)
      if (isEl(k)) {
        if (tags.includes(k.tag)) out.push(k);
        walk(k);
      }
  };
  walk(el);
  return out;
}
export function ancestor(el: El, tag: string): El | undefined {
  let p = el.parent;
  while (p && p.tag !== tag) p = p.parent;
  return p;
}
/** The prefix, with its colon, that the file uses for a namespace. "" for the default one. */
export function prefixFor(root: El, uris: readonly string[]): string | undefined {
  for (const el of children(root))
    for (const [n, v] of el.attrs)
      if (uris.includes(v)) {
        if (n === "xmlns") return "";
        if (n.startsWith("xmlns:")) return n.slice(6) + ":";
      }
  return undefined;
}
export function copyEl(el: El, parent: El): El {
  const out: El = { tag: el.tag, attrs: el.attrs.map((a) => [...a]), kids: [], parent };
  out.kids = el.kids.map((k) => (isEl(k) ? copyEl(k, out) : k));
  return out;
}
export const newEl = (tag: string, parent: El): El => ({ tag, attrs: [], kids: [], parent });
