// Job 1: do the names and the birth date agree on every paper?
import { formatGregorianDate, toBanglaDigits } from "../lib/index.js";
import { comparePapers } from "../lib/papers.js";
import { $, choices, el, printSheet } from "./dom.js";

const FIELDS = {
  name: ["নাম (ইংরেজি)", "name"],
  nameBn: ["নাম (বাংলা)", "name"],
  father: ["পিতার নাম", "name"],
  mother: ["মাতার নাম", "name"],
  born: ["জন্ম তারিখ", "date"],
};
const ALL = Object.keys(FIELDS);
const ENGLISH = ALL.filter((f) => f !== "nameBn");
const PAPERS = {
  nid: ["এনআইডি", ALL],
  birth: ["জন্ম সনদ", ALL],
  ssc: ["এসএসসি সনদ", ENGLISH],
  passport: ["পাসপোর্ট", ENGLISH],
  other: ["অন্য কাগজ", ALL],
};
const SAYS = {
  same: "সব কাগজে এক",
  marks: "শুধু ডট, হাইফেন বা ফাঁকা জায়গা আলাদা",
  spelling: "একই নাম, কিন্তু আলাদাভাবে লেখা",
  check: "একই নাম হতে পারে, ভালো করে দেখুন",
  different: "নাম আলাদা, গ্রাহককে জিজ্ঞেস করুন",
  unreadable: "তারিখটা পড়া যায়নি। দিন/মাস/বছর এভাবে লিখুন: ১২/০৩/১৯৯৯",
};
const SAMPLE = {
  nid: ["MD. ABDUL KARIM", "মোঃ আব্দুল করিম", "মোঃ আব্দুর রহিম", "ফাতেমা বেগম", "12 Mar 1999"],
  ssc: ["MOHAMMAD ABDUL KARIM", "MD. ABDUR RAHIM", "FATEMA KHATUN", "12/03/1999"],
};
const START = ["nid", "ssc"];

let on = new Set(START);
let problems = [];
const box = (paper, field) => $(`${paper}-${field}`);
const read = (paper, field) =>
  on.has(paper) && PAPERS[paper][1].includes(field) ? box(paper, field).value : "";

$("cards").append(
  ...Object.entries(PAPERS).map(([paper, [title, fields]]) =>
    el(
      "div",
      { className: "card", id: `card-${paper}` },
      el("h3", {}, title),
      ...fields.flatMap((field) => [
        el("label", { htmlFor: `${paper}-${field}` }, FIELDS[field][0]),
        el("input", {
          id: `${paper}-${field}`,
          maxLength: 120,
          spellcheck: false,
          autocomplete: "off",
          placeholder: field === "born" ? "দিন/মাস/বছর" : "",
        }),
      ]),
    ),
  ),
);
const drawWhich = choices(
  $("which"),
  Object.entries(PAPERS).map(([id, [title]]) => [id, title]),
  (id) => on.has(id),
  (id) => {
    if (!on.delete(id)) on.add(id);
    cards();
  },
);
function cards() {
  for (const paper of Object.keys(PAPERS)) $(`card-${paper}`).hidden = !on.has(paper);
  $("found").hidden = true;
}

/** A table of the papers with their value, and what differs marked. */
function table(check) {
  const names = Object.values(PAPERS).map(([title]) => title);
  return el(
    "table",
    {},
    ...check.values.flatMap((v, i) =>
      v.parts.length
        ? [
            el(
              "tr",
              {},
              el("th", {}, names[i]),
              el(
                "td",
                {},
                ...v.parts.map((p) => (p.differs ? el("mark", {}, p.text) : p.text)),
                ...(v.missing.length ? [el("small", {}, ` (নেই: ${v.missing.join(" ")})`)] : []),
                ...(v.iso ? [el("small", {}, ` (${formatGregorianDate(v.iso)})`)] : []),
              ),
            ),
          ]
        : [],
    ),
  );
}

function check() {
  problems = [];
  const rows = [];
  let small = 0;
  for (const [field, [title, kind]] of Object.entries(FIELDS)) {
    const values = Object.keys(PAPERS).map((paper) => read(paper, field));
    const result = comparePapers(kind, values);
    const { verdict } = result;
    if (verdict === "too-few") continue;
    let says = SAYS[verdict];
    if (kind === "date" && verdict === "different")
      says = result.swapped
        ? "তারিখ আলাদা। দিন আর মাস উল্টে গেছে কি না দেখুন"
        : "তারিখ আলাদা, গ্রাহককে জিজ্ঞেস করুন";
    const both = values.some((v) => /[অ-হ]/.test(v)) && values.some((v) => /[a-z]/i.test(v));
    if (kind === "name" && verdict === "same" && both) says = "বাংলা আর ইংরেজিতে একই নাম";
    const bad = verdict !== "same" && verdict !== "marks";
    if (verdict === "marks") small++;
    if (bad) problems.push({ title, says, result });
    rows.push({ title, says, bad, result: verdict === "same" ? null : result });
  }
  // The English and the Bangla name should be one name.
  const first = (field) =>
    Object.keys(PAPERS)
      .map((paper) => read(paper, field))
      .find((v) => v.trim()) ?? "";
  const cross = comparePapers("name", [first("name"), first("nameBn")]);
  if (cross.verdict === "check" || cross.verdict === "different") {
    const row = { title: "ইংরেজি আর বাংলা নাম", says: "দুটি নাম মিলছে না বলে মনে হচ্ছে" };
    problems.push(row);
    rows.push({ ...row, bad: true });
  }
  rows.sort((a, b) => b.bad - a.bad);
  $("lines").replaceChildren(
    ...rows.map(({ title, says, bad, result }) =>
      el(
        "li",
        {},
        el("h3", {}, title),
        el("p", { className: bad ? "bad" : "ok" }, `${bad ? "✗" : "✓"} ${says}`),
        ...(result ? [table(result)] : []),
      ),
    ),
  );
  $("summary").className = problems.length || !rows.length ? "sum warn" : "sum";
  $("summary").textContent = problems.length
    ? `জমা দেওয়ার আগে ${toBanglaDigits(problems.length)}টি বিষয় ঠিক করুন`
    : !rows.length
      ? "মেলানোর মতো কিছু নেই। অন্তত দুটি কাগজের একই তথ্য লিখুন।"
      : small
        ? "বড় কোনো অমিল পাওয়া যায়নি। ছোট অমিলগুলো দেখে নিন।"
        : "যা লিখেছেন, তাতে কোনো অমিল পাওয়া যায়নি";
  $("printFound").hidden = !problems.length;
  $("found").hidden = false;
  $("summary").focus({ preventScroll: true });
  $("found").scrollIntoView({ block: "start" });
}

$("paperForm").addEventListener("submit", (e) => {
  e.preventDefault();
  check();
});
// An answer that no longer fits what is typed is worse than none.
$("paperForm").addEventListener("input", () => ($("found").hidden = true));
$("sample").addEventListener("click", () => {
  reset();
  for (const [paper, values] of Object.entries(SAMPLE))
    values.forEach((v, i) => (box(paper, PAPERS[paper][1][i]).value = v));
  check();
});
$("printFound").addEventListener("click", () =>
  printSheet(
    el("h1", {}, "আবেদনের আগে যা ঠিক করতে হবে"),
    el("p", {}, `তারিখ: ${formatGregorianDate()}`),
    ...problems.map(({ title, says, result }) =>
      el(
        "div",
        { className: "keep" },
        el("h2", {}, title),
        el("p", {}, says),
        ...(result ? [table(result)] : []),
      ),
    ),
    el("p", {}, "কোন কাগজ ঠিক, তা গ্রাহক আর অফিস ঠিক করবে।"),
  ),
);

/** What the papers say about the customer: the first paper that has each field. */
export const fromPapers = () =>
  Object.fromEntries(
    ALL.map((field) => [
      field,
      Object.keys(PAPERS)
        .map((paper) => read(paper, field).trim())
        .find(Boolean) ?? "",
    ]),
  );

export function reset() {
  $("paperForm").reset();
  on = new Set(START);
  problems = [];
  $("lines").replaceChildren();
  drawWhich();
  cards();
}
cards();
