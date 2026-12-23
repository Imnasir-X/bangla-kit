// The Python, PHP and Java packages share one data file and one set of test cases with this library.
// Both are made here, from the TypeScript code, so the four versions cannot drift apart unnoticed.
//
//   npx vitest run spec -u    writes the files again after a change
//   npx vitest run spec       fails when they are out of date (this is what CI runs)

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import * as kit from "../packages/core/src/index.js";
import { convertOffice, isBijoyFont } from "../packages/core/src/office.js";
import { zipFiles } from "../packages/core/src/office.js";
import { BIJOY_OUTPUT_FIXES, BIJOY_TABLE } from "../packages/core/src/bijoy-data.js";
import { WORDS_0_99 } from "../packages/core/src/data.js";
import * as names from "../packages/core/src/names-data.js";
import { SMS_COMPACT, SMS_HIDDEN, SMS_PLAIN } from "../packages/core/src/sms-optimize.js";
import { readZip, unpack } from "../packages/core/src/internal/zip.js";

const file = (path: string): string => new URL(path, import.meta.url).pathname;
const text = (x: unknown): string => JSON.stringify(x, null, 1) + "\n";

const DATA = {
  words: WORDS_0_99,
  operators: kit.OPERATOR_PREFIXES,
  sms: {
    basic: kit.GSM7_BASIC,
    extended: kit.GSM7_EXTENDED,
    plain: SMS_PLAIN,
    hidden: SMS_HIDDEN,
    compact: SMS_COMPACT,
  },
  bijoy: {
    table: BIJOY_TABLE.map(([b, u, flag]) => [b, u.normalize("NFC"), flag ?? ""]),
    fixes: BIJOY_OUTPUT_FIXES,
  },
  names: {
    classes: names.NAME_CLASSES.map((c) => ({ ...c, forms: c.forms.split(" ") })),
    titles: names.NAME_TITLES.split(" "),
    late: names.NAME_LATE.split(" "),
    initialSets: names.NAME_INITIAL_SETS.split(" "),
    letterNames: names.LETTER_NAMES,
    bnSounds: names.BN_SOUNDS,
    latinSounds: names.LATIN_SOUNDS,
    soundCosts: names.SOUND_COSTS,
    accents: names.LATIN_ACCENTS,
    coarse: names.COARSE,
  },
};

describe("shared data", () => {
  it.each([
    "../packages/python/src/bangla_kit/data.json",
    "../packages/php/data/data.json",
    "../packages/java/src/main/resources/io/github/imnasirx/banglakit/data.json",
  ])("%s is up to date", async (path) => {
    await expect(text(DATA)).toMatchFileSnapshot(file(path));
  });
});

// ---------- cases ----------

let seed = 20260101;
const rnd = (n: number): number => {
  seed = (seed * 48271) % 2147483647;
  return seed % n;
};
const pick = <T>(list: readonly T[]): T => list[rnd(list.length)] as T;
const many = <T>(n: number, make: (i: number) => T): T[] =>
  Array.from({ length: n }, (_, i) => make(i));

type Case = { args: unknown[]; want?: unknown; error?: string };
const FUNCTIONS = {
  matchNames: kit.matchNames,
  nameKeys: kit.nameKeys,
  smsInfo: kit.smsInfo,
  optimizeSms: kit.optimizeSms,
  bijoyToUnicode: kit.bijoyToUnicode,
  unicodeToBijoy: kit.unicodeToBijoy,
  toBanglaDigits: kit.toBanglaDigits,
  toEnglishDigits: kit.toEnglishDigits,
  toWords: kit.toWords,
  toTaka: kit.toTaka,
  formatLakh: kit.formatLakh,
  parsePhone: kit.parsePhone,
  parseNid: kit.parseNid,
  isBijoyFont,
} as const;

const FIRST =
  "রহিম Rahim Raheem করিম Karim করিমা Karima নাসির Nasir Nazir রফিকুল Rafiqul Rafikul শফিকুল Shafiqul জসিম Jashim Jasim ফাতেমা Fatema Fatima শিরিন Shirin Shireen সুমাইয়া Sumaiya Sumaya আনোয়ার Anwar Anower জাহাঙ্গীর Jahangir Zahangir মিজানুর Mizanur ওয়াহিদ Wahid Waheed ইউনুস Yunus Eunus ইয়াসমিন Yasmin Easmin নুরুদ্দিন Nuruddin রায়হান Raihan Rayhan শান্তা Shanta সুব্রত Subrata লক্ষ্মী Lakshmi ক্ষিতীশ Kshitish জ্ঞানেন্দ্র Gyanendra সংগীতা Sangeeta বিজয় Bijoy Vijay অনন্যা Ananya হৃদয় Hridoy আয়েশা Ayesha Aysha মাহবুবুর Mahbubur Mahbub জিয়াউর Ziaur রেজাউল Rezaul Raushan রওশন Rawshan ঐশী Oishi Oyshee আইভি Ivy জেবি Zebi উম্মে Umme খালেদা Khaleda ঝর্ণা Jharna Jhorna বড়ুয়া Barua মৃণাল Mrinal অ্যান্ড্রু Andrew Phillip Schultz Jacqueline Xavier ৎসাং Quader কাদের Mackenzie".split(
    " ",
  );
const PREFIX = [
  "",
  "",
  "",
  "মোঃ",
  "মো:",
  "Md.",
  "MD",
  "Mohammad",
  "Mst.",
  "মোসাঃ",
  "Dr.",
  "ডাঃ",
  "Late",
  "মরহুম",
  "এ কে এম",
  "A.K.M.",
  "AKM",
  "একেএম",
  "M",
  "শেখ",
  "Sk.",
  "S.M.",
];
const LAST = [
  ...names.NAME_CLASSES.slice(4)
    .map((c) => c.forms.split(" "))
    .flat(),
  "",
  "",
  "",
];
const joiners = [" ", " ", " ", "  ", "-", ". ", " \u200B"];
const name = (): string =>
  [pick(PREFIX), pick(FIRST), rnd(3) === 0 ? pick(FIRST) : "", pick(LAST)]
    .filter(Boolean)
    .join(pick(joiners));
const twist = (s: string): string => {
  const w = s.split(" ");
  switch (rnd(8)) {
    case 0:
      return [w[w.length - 1], ...w.slice(0, -1)].join(" ");
    case 1:
      return w.slice(1).join(" ") || s;
    case 2:
      return s.toUpperCase();
    case 3:
      return s.normalize("NFD");
    case 4: {
      const i = rnd(s.length + 1);
      return s.slice(0, i) + s.slice(i + 1);
    }
    case 5: {
      const i = rnd(s.length + 1);
      return s.slice(0, i) + pick([..."aeiosznrtlhkআইনরলস"]) + s.slice(i + 1);
    }
    case 6:
      return `${s} ${pick(LAST) || pick(FIRST)}`;
    default:
      return w.join("");
  }
};

const BN_LETTERS = [
  ..."কখগঙচছজঞটডণতথদধনপফবভমযরলশষসহড়ঢ়য়ৎািীুূৃেৈোৌ্্্ঁংঃঅআইউএওঐ১৫।",
  "\u200D",
  "\u200C",
  "র্",
  "্র",
  "্য",
  "ক্ষ",
  "র\u200D্য",
];
const bangla = (n: number): string =>
  many(n, () => (rnd(7) === 0 ? " " : pick(BN_LETTERS))).join("");
const BIJOY_KEYS = BIJOY_TABLE.map((e) => e[0]);
const GOLDEN = JSON.parse(
  readFileSync(file("../packages/core/test/fixtures/bijoy-golden.json"), "utf8"),
) as unknown;
const strings = (x: unknown): string[] =>
  typeof x === "string" ? [x] : x && typeof x === "object" ? Object.values(x).flatMap(strings) : [];

const SMS_BITS = [
  "Dear customer, ",
  "your bill is ",
  "৳",
  "৳ 500",
  "1,250",
  " – ",
  "“",
  "”",
  "’s ",
  "…",
  "\u00A0",
  "\u200B",
  "  ",
  "\n\n\n",
  "\r\n",
  "€",
  "[x]",
  "pay by Sunday. ",
  "Thank you ",
  "🎉",
  "আপনার বিল ",
  "য\u09BC",
  "ধন্যবাদ ",
  "কে\u09BE",
  "\u00AD",
  "é",
  "1",
  "\t",
  "|",
];
const sms = (): string => many(rnd(22), () => pick(SMS_BITS)).join("");
const NUMBERS = [
  "0",
  "-0",
  "0.00",
  "7",
  "19",
  "99",
  "100",
  "101",
  "1000",
  "12.05",
  "-5",
  "1250000",
  "১২,৫০,০০০.৫০",
  "99999999",
  "10000000000000000000",
  "0.005",
  "0.994",
  "0.995",
  "1.999",
  "+3",
  " 42 ",
  "123456789.125",
];
const number = (): string => {
  const i = many(1 + rnd(16), () => String(rnd(10))).join("");
  return (
    (rnd(5) === 0 ? "-" : "") +
    i +
    (rnd(2) ? "." + many(1 + rnd(4), () => String(rnd(10))).join("") : "")
  );
};

const INPUTS: Record<keyof typeof FUNCTIONS, unknown[][]> = {
  matchNames: [
    ["", ""],
    ["a", "b", { match: 50, review: 60 }],
    ["a".repeat(301), "a"],
    ["নাসির আহমেদ", "Nazir Ahmed", { match: 95, review: 80 }],
    ["ক্ষ ".repeat(40), "kkh ".repeat(40)],
    ["মোঃ করিম", "Mst Karima"],
    ["Uddin Nur", "Nuruddin"],
    ["নুর উদ্দিন খান", "Khan, Nuruddin"],
    ["Khan, Nuruddin", "নুর উদ্দিন খান"],
    ...many(1100, () => {
      const a = name();
      return [a, rnd(2) ? twist(a) : name()];
    }),
    ...names.NAME_CLASSES.flatMap((c) => {
      const f = c.forms.split(" ");
      return many(5, () => [`${pick(f)} ${pick(FIRST)}`, `${pick(FIRST)} ${pick(f)}`]);
    }),
  ],
  nameKeys: [[""], ["মোঃ"], ["ইও"], ["a".repeat(301)], ...many(200, () => [name()])],
  smsInfo: [
    [""],
    ["a", { encoding: "x" }],
    ["৳", { encoding: "gsm7" }],
    ["a", { encoding: "ucs2", costPerSegment: "0.35", recipients: 3, parts: true }],
    ["a", { recipients: 0 }],
    ["a", { limits: { "GSM-7": { single: 0, multi: 2 } } }],
    ["a".repeat(100), { limits: { "GSM-7": { single: 60, multi: 50 } }, parts: true }],
    ["🎉".repeat(90), { parts: true }],
    ["a".repeat(152) + "€€", { parts: true }],
    ...many(150, () => [
      sms(),
      { parts: true, costPerSegment: pick(["0.25", "0.5", "১.২৫"]), recipients: 1 + rnd(5000) },
    ]),
  ],
  optimizeSms: [
    [""],
    ["Offer – call now", { costPerSegment: { "GSM-7": "0.20", "UCS-2": "0.30" } }],
    ["Offer – call now", { costPerSegment: { "UCS-2": "0.30" } }],
    ["a".repeat(104), { limits: { "GSM-7": { single: 100, multi: 90 } } }],
    ...many(300, () => [
      sms() + (rnd(3) === 0 ? "x".repeat(rnd(150)) : ""),
      pick([
        {},
        { costPerSegment: "0.35", recipients: 100 },
        { costPerSegment: { "GSM-7": "0.5", "UCS-2": "0.25" } },
      ]),
    ]),
  ],
  bijoyToUnicode: [
    ...strings(GOLDEN).map((s) => [s]),
    ...many(400, () => [many(1 + rnd(12), () => (rnd(8) === 0 ? " " : pick(BIJOY_KEYS))).join("")]),
    ["\u0086mvbvi \u0085"],
    ["w", { strict: true }],
    ["©", { strict: true }],
    ["é", { strict: true }],
    ["Avgvi", { strict: true }],
  ],
  unicodeToBijoy: [
    ...strings(GOLDEN).map((s) => [s]),
    ...many(400, () => [bangla(1 + rnd(14))]),
    ["Hello বাংলা"],
    ["Hello", { latin: "error" }],
    ["Hello", { latin: "zz" }],
    ["ৠ", { strict: true }],
    ["বাংলা ৳৫", { strict: true }],
    ["\u09FA", { strict: true }],
  ],
  toBanglaDigits: [["Tk 1,250.50"], [""]],
  toEnglishDigits: [["৳১,২৫০.৫০ 7"], [""]],
  toWords: [
    ...NUMBERS.map((n) => [n]),
    ["abc"],
    [""],
    ["1.2.3"],
    ["1,2,3"],
    ["12,34"],
    ["1,234.5,6"],
    ["1,234,567"],
    ["100", { hundred: "colloquial" }],
    ["-150000.5", { lakh: "লাখ", negativeWord: "মাইনাস", pointWord: "পয়েন্ট" }],
    ...many(100, () => [number()]),
  ],
  toTaka: [
    ...NUMBERS.map((n) => [n]),
    ["x"],
    ["100", { only: false, hundred: "colloquial" }],
    ...many(100, () => [number()]),
  ],
  formatLakh: [
    ...NUMBERS.map((n) => [n]),
    ["1234567.5", { digits: "bn", fractionDigits: 2 }],
    ["-0.004", { fractionDigits: 2 }],
    ["1", { fractionDigits: 21 }],
    ...many(100, () => [
      number(),
      pick([{}, { fractionDigits: 0 }, { fractionDigits: 3, digits: "bn" }]),
    ]),
  ],
  parsePhone: [
    "01712345678",
    "০১৭১২-৩৪৫৬৭৮",
    "+880 1712 345678",
    "8801812345678",
    "00880(19)12345678",
    "1612345678",
    "01212345678",
    "0171234567",
    "",
    "+8801712345678x",
    " 01512.345.678 ",
  ].map((s) => [s]),
  parseNid: [
    "1234567890",
    "১২৩৪৫৬৭৮৯০",
    "1234567890123",
    "19901234567890123",
    "18991234567890123",
    "123",
    "12 34-567890",
    "abc",
    "",
  ].map((s) => [s]),
  isBijoyFont: ["SutonnyMJ", " SulekhaMJ ", "SutonnyOMJ", "Arial", "sutonnymj", ""].map((s) => [s]),
};

function run(fn: keyof typeof FUNCTIONS, args: unknown[]): Case {
  try {
    const want = (FUNCTIONS[fn] as (...a: unknown[]) => unknown)(...args);
    return { args, want: want === undefined ? null : JSON.parse(JSON.stringify(want)) };
  } catch (e) {
    return { args, error: (e as Error).name };
  }
}

describe("shared cases", () => {
  it.each(Object.keys(FUNCTIONS) as (keyof typeof FUNCTIONS)[])("%s", async (fn) => {
    const cases = INPUTS[fn].map((args) => run(fn, args));
    const lines = cases.map((c) => JSON.stringify(c)).join(",\n");
    await expect(`[\n${lines}\n]\n`).toMatchFileSnapshot(file(`cases/${fn}.json`));
  });

  it("covers every verdict and both outcomes", () => {
    const verdicts = INPUTS.matchNames.map((a) => run("matchNames", a).want as { verdict: string });
    for (const v of ["match", "review", "different"])
      expect(verdicts.filter((w) => w?.verdict === v).length).toBeGreaterThan(40);
  });
});

// ---------- whole documents ----------

const xmlParts = async (bytes: Uint8Array<ArrayBuffer>): Promise<Record<string, string>> => {
  const out: Record<string, string> = {};
  for (const e of readZip(bytes))
    if (/\.(xml|rels)$/.test(e.name)) out[e.name] = new TextDecoder().decode(await unpack(e));
  return out;
};
async function convertCase(bytes: Uint8Array<ArrayBuffer>, opts: object) {
  const before = await xmlParts(bytes);
  const { file: out, ...want } = await convertOffice(bytes, opts);
  const after = await xmlParts(out);
  const changed = Object.fromEntries(Object.entries(after).filter(([n, s]) => s !== before[n]));
  return { ...want, changed };
}

const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const X = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"';
const A = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"';
const mj = '<w:rFonts w:ascii="SutonnyMJ" w:hAnsi="SutonnyMJ"/>';
const r = (t: string, p = mj): string => `<w:r><w:rPr>${p}</w:rPr><w:t>${t}</w:t></w:r>`;
const PACKAGES: { parts: Record<string, string>; opts: object }[] = [
  {
    opts: {},
    parts: {
      "word/document.xml": `<?xml version='1.0' encoding='UTF-8'?>\n<w:document ${W}><w:body><w:p w:rsid='a "b"'><!-- n -->${r("Avgvi †")}${r("mvbvi evsjv", `${mj}<w:b/><w:sz w:val="28"/>`)}${r(" &amp; evsjv", '<w:rFonts w:ascii="Arial"/>')}</w:p><w:p><w:pPr><w:pStyle w:val="Sub"/></w:pPr><w:r><w:t>evsjv</w:t><w:tab/><w:t>bvg x€x</w:t></w:r><w:r><w:rPr>${mj}</w:rPr><w:sym w:font="SutonnyMJ" w:char="F086"/><w:t>mvbvi</w:t><w:br/><w:sym w:font="SutonnyMJ" w:char="0001"/></w:r></w:p><w:p><w:del>${r("evsjv").replace(/w:t>/g, "w:delText>")}</w:del><w:ins>${r("evsjv")}</w:ins>${r("&#x986;মি")}</w:p></w:body></w:document>`,
      "word/styles.xml": `<w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:asciiTheme="minorHAnsi"/></w:rPr></w:rPrDefault></w:docDefaults><w:style w:type="paragraph" w:styleId="Base"><w:rPr>${mj}<w:i/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Sub"><w:basedOn w:val="Base"/></w:style></w:styles>`,
      "word/header1.xml": `<w:hdr ${W}><w:p>${r("evsjv")}</w:p></w:hdr>`,
      "word/numbering.xml": `<w:numbering ${W}><w:abstractNum><w:lvl><w:lvlText w:val="%1|"/><w:rPr>${mj}</w:rPr></w:lvl></w:abstractNum></w:numbering>`,
    },
  },
  {
    opts: { font: 'A & "B"', bijoyFonts: ["Old Font"] },
    parts: {
      "word/document.xml": `<w:document ${W}><w:body><w:p>${r("evsjv", '<w:rFonts w:ascii="old font"/>')}</w:p></w:body></w:document>`,
    },
  },
  {
    opts: {},
    parts: {
      "xl/workbook.xml": `<workbook ${X}/>`,
      "xl/styles.xml": `<styleSheet ${X}><fonts><font><name val="Calibri"/></font><font><name val="SutonnyMJ"/></font></fonts><cellXfs><xf fontId="0"/><xf fontId="1"/></cellXfs></styleSheet>`,
      "xl/sharedStrings.xml": `<sst ${X} count="9" uniqueCount="3"><si><t>evsjv</t></si><si><t>bvg</t></si><si><r><rPr><rFont val="SutonnyMJ"/></rPr><t>evs</t></r><r><rPr><rFont val="SutonnyMJ"/></rPr><t>jv</t></r><r><t> bvg</t></r></si></sst>`,
      "xl/worksheets/sheet1.xml": `<worksheet ${X}><sheetData><row><c r="Z1" s="1" t="s"><v>0</v></c><c r="AA1" t="s"><v>0</v></c><c r="AB1" s="1" t="inlineStr"><is><t>evsjv</t></is></c></row><row><c r="Z2" s="1"><v>12</v></c><c r="AA2" t="s"><v>2</v></c><c r="AB2" s="1" t="str"><f>IF(T1[evsjv]="bvg","evsjv","")</f><v>evsjv</v></c></row><row><c r="Z3" s="1" t="s"><v>1</v></c></row></sheetData><headerFooter><oddHeader>&amp;L&amp;"SutonnyMJ,Bold"&amp;14evsjv &amp;P&amp;Revsjv</oddHeader></headerFooter></worksheet>`,
      "xl/worksheets/_rels/sheet1.xml.rels": `<Relationships xmlns="r"><Relationship Type="http://x/table" Target="../tables/table1.xml"/></Relationships>`,
      "xl/tables/table1.xml": `<table ${X} ref="Z1:AA2"><tableColumns><tableColumn name="evsjv"/><tableColumn name="evsjv2"/></tableColumns></table>`,
      "xl/comments1.xml": `<comments ${X}><commentList><comment><text><r><rPr><rFont val="SutonnyMJ"/></rPr><t>evsjv</t></r></text></comment></commentList></comments>`,
      "xl/drawings/drawing1.xml": `<xdr:wsDr xmlns:xdr="x" ${A}><xdr:txBody><a:p><a:r><a:rPr><a:latin typeface="SutonnyMJ"/></a:rPr><a:t>evsjv</a:t></a:r></a:p></xdr:txBody></xdr:wsDr>`,
    },
  },
  {
    opts: {},
    parts: {
      "ppt/presentation.xml": "<x/>",
      "ppt/theme/theme1.xml": `<a:theme ${A}><a:minorFont><a:latin typeface="SutonnyMJ"/></a:minorFont></a:theme>`,
      "ppt/slides/slide10.xml": `<p:sld xmlns:p="p" ${A}><p:txBody><a:p><a:r><a:t>bvg</a:t></a:r></a:p></p:txBody></p:sld>`,
      "ppt/slides/slide2.xml": `<p:sld xmlns:p="p" ${A}><p:txBody><a:lstStyle><a:lvl2pPr><a:defRPr><a:latin typeface="SulekhaMJ" pitchFamily="2"/></a:defRPr></a:lvl2pPr></a:lstStyle><a:p><a:pPr lvl="1"/><a:r><a:rPr><a:solidFill/><a:hlinkClick/></a:rPr><a:t>evsjv</a:t></a:r><a:br/><a:r><a:rPr><a:latin typeface="Arial"/></a:rPr><a:t>evsjv</a:t></a:r></a:p></p:txBody></p:sld>`,
    },
  },
];

describe("shared documents", () => {
  it("made in Word, Excel and PowerPoint format", async () => {
    const files = [];
    for (const name of ["in.docx", "in.xlsx", "in.pptx"]) {
      const bytes = new Uint8Array(readFileSync(file(`files/${name}`)));
      files.push({ file: name, opts: {}, want: await convertCase(bytes, {}) });
    }
    const packages = [];
    for (const p of PACKAGES) {
      const bytes = await zipFiles(
        Object.entries(p.parts).map(([name, s]) => ({ name, data: new TextEncoder().encode(s) })),
      );
      packages.push({ ...p, want: await convertCase(bytes, p.opts) });
    }
    await expect(text({ files, packages })).toMatchFileSnapshot(file("cases/office.json"));
  });
});
