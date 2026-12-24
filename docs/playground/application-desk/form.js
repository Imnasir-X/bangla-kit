// Job 2: exact age, and every field of a form ready to copy.
import {
  DISTRICTS,
  DIVISIONS,
  cleanText,
  formatGregorianDate,
  formatPhone,
  isValidPostcode,
  parseNid,
  parsePhone,
  toBanglaDigits,
  toEnglishDigits,
} from "../lib/index.js";
import { ageOn, readDate } from "../lib/papers.js";
import { findUpazila, upazilasOf } from "../lib/upazilas.js";
import { $, copyRow, el, num, slashes, today, val } from "./dom.js";

const MONTHS = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
const bn = (n) => toBanglaDigits(n);

$("f-district").append(
  el("option", { value: "" }, "বেছে নিন"),
  ...[...DISTRICTS]
    .sort((a, b) => a.bn.localeCompare(b.bn, "bn"))
    .map((d) => el("option", { value: d.en }, `${d.bn} (${d.en})`)),
);
function listUpazilas() {
  const district = val("f-district");
  $("upazilas").replaceChildren(
    ...(district ? upazilasOf(district) : []).map((u) => el("option", { value: u.bn }, u.en)),
  );
}

function showAge(born) {
  const on = readDate(val("f-on"));
  const limit = num(val("f-limit"));
  const typed = val("f-born") !== "";
  $("age").hidden = !typed;
  $("ageLimit").hidden = true;
  $("age").className = "sum warn";
  if (!typed) return;
  if (!born || !on) {
    $("age").textContent =
      `${born ? "যে তারিখে বয়স চান সেটা" : "জন্ম তারিখটা"} পড়া যায়নি। দিন/মাস/বছর এভাবে লিখুন: ১২/০৩/১৯৯৯`;
    return;
  }
  if (born > on) {
    $("age").textContent = "জন্ম তারিখটা পরে হয়ে গেছে। তারিখ দুটি দেখুন।";
    return;
  }
  const { years, months, days } = ageOn(born, on);
  $("age").className = "sum";
  $("age").textContent = `${bn(years)} বছর ${bn(months)} মাস ${bn(days)} দিন`;
  if (limit === null) return;
  $("ageLimit").hidden = false;
  if (!Number.isInteger(limit) || limit < 1 || limit > 120) {
    $("ageLimit").textContent = "বয়সসীমা শুধু সংখ্যায় লিখুন, যেমন ৩০।";
    return;
  }
  const [y, m, d] = born.split("-").map(Number);
  // 29 February becomes 1 March in an ordinary year, as in ageOn.
  const turns = new Date(Date.UTC(y + limit, m - 1, d)).toISOString().slice(0, 10);
  $("ageLimit").textContent =
    `${bn(limit)} বছর পূর্ণ ${turns <= on ? "হয়েছে" : "হবে"}: ${formatGregorianDate(turns)}`;
}

function show() {
  const born = readDate(val("f-born"));
  showAge(born);
  const rows = [];
  const add = (label, text) => text && rows.push([label, text]);
  const name = (id) => {
    const text = cleanText(val(id));
    return /[a-z]/i.test(text) ? text.toUpperCase() : text;
  };
  add("নাম (ইংরেজি)", name("f-name"));
  add("নাম (বাংলা)", name("f-nameBn"));
  add("পিতার নাম", name("f-father"));
  add("মাতার নাম", name("f-mother"));
  if (born) {
    const [y, m, d] = born.split("-");
    add("জন্ম তারিখ", slashes(born));
    add("জন্ম তারিখ, মাসের নামসহ", `${d} ${MONTHS[m - 1]} ${y}`);
    add("জন্ম তারিখ, বছর আগে", born);
  }
  const wrong = [];
  if (val("f-phone")) {
    try {
      add("মোবাইল", parsePhone(val("f-phone")).national);
      add("মোবাইল, দেশের কোডসহ", formatPhone(val("f-phone"), { style: "e164" }));
    } catch {
      wrong.push("মোবাইল নম্বরটা ঠিক নেই। ০১ দিয়ে শুরু ১১ সংখ্যা হবে।");
    }
  }
  if (val("f-nid")) {
    const nid = parseNid(val("f-nid"));
    if (nid) add("এনআইডি নম্বর", nid.digits);
    else wrong.push("এনআইডি নম্বর ১০, ১৩ বা ১৭ সংখ্যার হয়।");
  }
  const code = toEnglishDigits(val("f-code"));
  if (code && !isValidPostcode(code)) wrong.push("পোস্ট কোড ৪ সংখ্যার হয়।");
  const district = DISTRICTS.find((d) => d.en === val("f-district"));
  const upazila = val("f-upazila");
  const known = upazila && district ? findUpazila(upazila, district.en)[0] : undefined;
  const village = cleanText(val("f-village"));
  const post = cleanText(val("f-post"));
  add("গ্রাম, বাড়ি, রাস্তা", village);
  add("ডাকঘর", post);
  add("পোস্ট কোড", isValidPostcode(code) ? code : "");
  add("উপজেলা বা থানা", known ? known.bn : cleanText(upazila));
  if (known) add("উপজেলা (ইংরেজি)", known.en);
  if (district) {
    const division = DIVISIONS.find((d) => d.en === district.division);
    add("জেলা", district.bn);
    add("জেলা (ইংরেজি)", district.en);
    add("বিভাগ", division.bn);
    add("বিভাগ (ইংরেজি)", division.en);
  }
  if (village && district) {
    const postLine = [post, isValidPostcode(code) ? bn(code) : ""].filter(Boolean).join("-");
    add(
      "পুরো ঠিকানা এক লাইনে",
      [village, postLine && `ডাকঘর: ${postLine}`, known?.bn ?? cleanText(upazila), district.bn]
        .filter(Boolean)
        .join(", "),
    );
  }
  $("copies").replaceChildren(
    ...wrong.map((text) => el("li", { className: "bad" }, text)),
    ...rows.map(([label, text]) => copyRow(label, text)),
  );
  $("copyHint").hidden = rows.length + wrong.length > 0;
}

$("f-district").addEventListener("input", () => {
  $("f-upazila").value = "";
  listUpazilas();
});
// Only on "input": "change" comes when someone presses a copy button, and would redraw it mid-press.
$("details").addEventListener("input", show);
$("details").addEventListener("submit", (e) => e.preventDefault());

const PERSON = ["name", "nameBn", "father", "mother", "born"];
/** Fill the person from the papers, if nothing is typed here yet. */
export function fill(person, force = false) {
  if (force || PERSON.every((f) => !val(`f-${f}`)))
    for (const f of PERSON) if (person[f]) $(`f-${f}`).value = person[f];
  show();
}
export const customer = () => ({
  name: val("f-nameBn") || val("f-name"),
  phone: val("f-phone"),
});
export function reset() {
  $("details").reset();
  $("f-on").value = slashes(today());
  listUpazilas();
  show();
}
reset();
