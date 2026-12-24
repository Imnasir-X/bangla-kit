// Job 4: receipts, bills, quotations and a list of papers, ready to print.
import { formatGregorianDate, formatLakh, toBanglaDigits, toTaka } from "../lib/index.js";
import { readDate } from "../lib/papers.js";
import { $, choices, el, num, printSheet, slashes, today, val } from "./dom.js";

const KINDS = [
  ["receipt", "রশিদ"],
  ["bill", "বিল"],
  ["quote", "কোটেশন"],
  ["list", "কাগজের তালিকা"],
];
const COMMON = [
  "এনআইডির ফটোকপি",
  "জন্ম সনদ",
  "পাসপোর্ট সাইজের ছবি",
  "স্বাক্ষর",
  "এসএসসি সনদ",
  "এইচএসসি সনদ",
  "নাগরিকত্ব সনদ",
  "পিতার এনআইডির ফটোকপি",
  "মাতার এনআইডির ফটোকপি",
  "মোবাইল নম্বর",
];
const KEEP = "bangla-kit-shop";
const SHOP = ["s-name", "s-phone", "s-place"];
let kind = "receipt";
let items = [];
let papers = [];
let sheet = [];
let nextId = 0;

const title = () => KINDS.find(([id]) => id === kind)[1];
const poisha = (n) => Math.round(n * 100);
const taka = (p) =>
  formatLakh((p / 100).toFixed(2), { digits: "bn", fractionDigits: p % 100 ? 2 : 0 });

function input(label, value, change, props = {}) {
  const id = `i-${nextId++}`;
  const box = el("input", { id, value, maxLength: 120, ...props });
  box.addEventListener("input", () => {
    change(box.value);
    show();
  });
  return el("div", {}, el("label", { htmlFor: id }, label), box);
}
function remove(list, item, name) {
  const b = el("button", { type: "button", textContent: "✕" });
  b.setAttribute("aria-label", `${name || "এটা"} বাদ দিন`);
  b.addEventListener("click", () => {
    list.splice(list.indexOf(item), 1);
    rows();
    show();
  });
  return b;
}
function rows() {
  $("items").replaceChildren(
    ...(kind === "list"
      ? papers.map((p) => {
          const box = el("input", { type: "checkbox", checked: p.have });
          box.addEventListener("change", () => {
            p.have = box.checked;
            show();
          });
          const name = el("input", { value: p.name, maxLength: 120, ariaLabel: "কাগজের নাম" });
          name.addEventListener("input", () => {
            p.name = name.value;
            show();
          });
          const label = el("label", { className: "check" }, box, "আছে");
          return el(
            "div",
            { className: "item one" },
            el("div", {}, name, label),
            remove(papers, p, p.name),
          );
        })
      : items.map((it) => {
          const row = el(
            "div",
            { className: "item" },
            input("কাজ বা জিনিস", it.name, (v) => (it.name = v)),
            input("কয়টা", it.count, (v) => (it.count = v), { inputMode: "decimal" }),
            input("দর (টাকা)", it.price, (v) => (it.price = v), { inputMode: "decimal" }),
          );
          const cut = remove(items, it, it.name);
          row.append(cut);
          return row;
        })),
  );
}

function head() {
  const shop = [val("s-place"), val("s-phone") && `মোবাইল: ${toBanglaDigits(val("s-phone"))}`];
  const iso = readDate(val("b-date"));
  const date = iso ? formatGregorianDate(iso) : val("b-date");
  const no = kind === "list" ? "" : val("b-no");
  const who = [val("b-name"), toBanglaDigits(val("b-phone"))].filter(Boolean).join(", ");
  return [
    el(
      "header",
      {},
      ...(val("s-name") ? [el("h1", {}, val("s-name"))] : []),
      ...shop.filter(Boolean).map((t) => el("p", {}, t)),
      el("h2", {}, kind === "list" ? "যেসব কাগজ লাগবে" : title()),
    ),
    el(
      "div",
      { className: "ends" },
      el("span", {}, no ? `নম্বর: ${toBanglaDigits(no)}` : ""),
      el("span", {}, date ? `তারিখ: ${date}` : ""),
    ),
    ...(who ? [el("p", {}, `গ্রাহক: ${who}`)] : []),
  ];
}
const signs = (...names) =>
  el("div", { className: "ends sign keep" }, ...names.map((n) => el("span", {}, n)));

function show() {
  let error = "";
  const body = [];
  if (kind === "list") {
    const named = papers.filter((p) => p.name.trim());
    if (val("b-job")) body.push(el("p", {}, `আবেদন: ${val("b-job")}`));
    body.push(
      el(
        "table",
        {},
        ...named.map((p) =>
          el(
            "tr",
            {},
            el("td", {}, `${p.have ? "☑" : "☐"} ${p.name}`),
            el("td", {}, p.have ? "আছে" : "আনতে হবে"),
          ),
        ),
      ),
    );
    if (!named.length) error = "অন্তত একটা কাগজের নাম লিখুন।";
  } else {
    const filled = items.filter((it) => it.name.trim() || it.price.trim());
    let total = 0;
    const lines = filled.map((it) => {
      const count = num(it.count) ?? 1;
      const price = num(it.price) ?? 0;
      if (Number.isNaN(count) || Number.isNaN(price)) error = "সংখ্যার ঘরে শুধু সংখ্যা লিখুন।";
      const sum = Math.round(count * poisha(price)) || 0;
      total += sum;
      return el(
        "tr",
        {},
        el("td", {}, it.name),
        el("td", { className: "num" }, toBanglaDigits(it.count.trim() || "1")),
        el("td", { className: "num" }, taka(poisha(price) || 0)),
        el("td", { className: "num" }, taka(sum)),
      );
    });
    const less = num(val("b-less"));
    const paid = kind === "quote" ? null : num(val("b-paid"));
    if (Number.isNaN(less) || Number.isNaN(paid)) error = "সংখ্যার ঘরে শুধু সংখ্যা লিখুন।";
    const net = total - poisha(less || 0);
    const due = net - poisha(paid || 0);
    if (!filled.length) error = "অন্তত একটা কাজ আর তার দর লিখুন।";
    else if (!error && net < 0) error = "ছাড় মোট টাকার চেয়ে বেশি হয়ে গেছে।";
    const line = (name, p) =>
      el(
        "tr",
        {},
        el("th", { colSpan: 3, className: "num" }, name),
        el("td", { className: "num" }, taka(p)),
      );
    body.push(
      el(
        "table",
        {},
        el("tr", {}, ...["বিবরণ", "কয়টা", "দর", "টাকা"].map((t) => el("th", {}, t))),
        ...lines,
        line("মোট", total),
        ...(less ? [line("ছাড়", poisha(less)), line("ছাড়ের পরে", net)] : []),
        ...(paid !== null
          ? [line("জমা", poisha(paid)), line(due < 0 ? "ফেরত" : "বাকি", Math.abs(due))]
          : []),
      ),
      ...(error ? [] : [el("p", {}, `কথায়: ${toTaka((net / 100).toFixed(2))}`)]),
      kind === "receipt" ? signs("গ্রাহকের স্বাক্ষর", "দোকানের স্বাক্ষর") : signs("", "স্বাক্ষর"),
    );
  }
  sheet = [...head(), ...body];
  $("preview").replaceChildren(...sheet);
  $("billError").hidden = !error;
  $("billError").textContent = error;
  $("doPrint").disabled = Boolean(error);
}

function keepShop() {
  try {
    if ($("s-keep").checked) localStorage.setItem(KEEP, JSON.stringify(SHOP.map(val)));
    else localStorage.removeItem(KEEP);
  } catch {
    // Storage is off in this browser, so there is nothing to remember.
  }
}
try {
  const kept = JSON.parse(localStorage.getItem(KEEP) ?? "null");
  if (Array.isArray(kept)) {
    SHOP.forEach((id, i) => ($(id).value = String(kept[i] ?? "")));
    $("s-keep").checked = true;
    $("shop").open = false;
  }
} catch {
  // Nothing kept, or it cannot be read.
}

function setKind(id) {
  kind = id;
  for (const e of document.querySelectorAll("[data-for]"))
    e.hidden = !e.dataset.for.split(" ").includes(kind);
  $("itemsTitle").textContent = kind === "list" ? "যেসব কাগজ লাগবে" : "কাজ ও দাম";
  rows();
  show();
}
const drawKinds = choices($("kinds"), KINDS, (id) => id === kind, setKind);
$("common").append(
  ...COMMON.map((name) => {
    const b = el("button", { type: "button", textContent: `+ ${name}` });
    b.addEventListener("click", () => {
      if (papers.some((p) => p.name === name)) return;
      papers.push({ name, have: false });
      rows();
      show();
    });
    return b;
  }),
);
$("add").addEventListener("click", () => {
  if (kind === "list") papers.push({ name: "", have: false });
  else items.push({ name: "", count: "1", price: "" });
  rows();
  show();
  const last = $("items").lastElementChild;
  last.querySelector("input:not([type=checkbox])").focus();
});
$("bill").addEventListener("input", () => {
  keepShop();
  show();
});
$("bill").addEventListener("submit", (e) => e.preventDefault());
$("doPrint").addEventListener("click", () => {
  printSheet(...sheet);
  show(); // the sheet moved to the printer, so draw the preview again
});

/** Put in the customer, if nothing is typed here yet. */
export function fill({ name, phone }) {
  if (!val("b-name")) $("b-name").value = name;
  if (!val("b-phone")) $("b-phone").value = phone;
  show();
}
export function reset() {
  const shop = [...SHOP.map((id) => $(id).value), $("s-keep").checked];
  $("bill").reset();
  SHOP.forEach((id, i) => ($(id).value = shop[i]));
  $("s-keep").checked = shop.at(-1);
  $("b-date").value = slashes(today());
  items = [{ name: "", count: "1", price: "" }];
  papers = [];
  drawKinds();
  setKind(kind);
}
reset();
