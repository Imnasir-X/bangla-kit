// Job 5: land units, with the size of a bigha and a kani as the area counts them.
import {
  LAND_PROFILES,
  convertLand,
  formatLakh,
  formatMeasure,
  toEnglishDigits,
} from "../lib/index.js";
import { $, copyRow, num, val } from "./dom.js";

const SQFT = 435.6; // one decimal (শতক), exactly
const UNITS = ["decimal", "katha", "bigha", "acre", "sqft", "sqm", "chhatak"];

/** Sizes as fractions, so nothing is rounded on the way. */
function profile(bigha, kani) {
  const { sqft, sqm, sqyd, hectare, acre, decimal, ojutangsho } = LAND_PROFILES.standard.units;
  const b = (bigha * SQFT).toFixed(5);
  const k = kani && (kani * SQFT).toFixed(5);
  return {
    name: "area",
    description: "",
    verified: false,
    source: "",
    units: {
      ...{ sqft, sqm, sqyd, hectare, acre, decimal, ojutangsho },
      ...{ bigha: b, katha: `${b}/20`, chhatak: `${b}/320` },
      ...(k ? { kani: k, ganda: `${k}/20` } : {}),
    },
  };
}

function show() {
  const bigha = num(val("l-bigha"));
  const kani = num(val("l-kani"));
  const unit = val("l-unit");
  const text = val("l-value");
  const say = (message) => {
    $("landMain").className = "sum warn";
    $("landMain").textContent = message;
    $("landRows").replaceChildren();
  };
  if (!text) return say("জমির পরিমাণ লিখুন।");
  if (!bigha) return say("১ বিঘা কত শতক, লিখুন।");
  if (Number.isNaN(kani)) return say("১ কানি কত শতক, শুধু সংখ্যায় লিখুন।");
  if (!kani && (unit === "kani" || unit === "ganda" || /কানি|গণ্ডা|গন্ডা/.test(text)))
    return say("আপনার এলাকায় ১ কানি কত শতক, সেটা লিখুন।");
  const area = profile(bigha, kani);
  const plain = num(text);
  if (Number.isNaN(plain) && /^[\d.,\s-]*$/.test(toEnglishDigits(text)))
    return say("পরিমাণটা পড়া যায়নি। যেমন লিখুন: ৫ বা ২ বিঘা ৫ কাঠা");
  let rows;
  let main;
  try {
    const to = (u) =>
      convertLand(
        Number.isNaN(plain) ? text : String(plain),
        Number.isNaN(plain) ? undefined : unit,
        u,
        {
          profile: area,
          fractionDigits: u === "sqft" || u === "sqm" ? 2 : 4,
        },
      );
    rows = [...UNITS, ...(kani ? ["kani", "ganda"] : [])].map((u) => to(u));
    const inSqft = convertLand(
      Number.isNaN(plain) ? text : String(plain),
      Number.isNaN(plain) ? undefined : unit,
      "sqft",
      { profile: area, fractionDigits: 12 },
    );
    main = formatMeasure(inSqft.value, "sqft", {
      kind: "land",
      into: ["bigha", "katha", "chhatak"],
      profile: area,
    }).text;
  } catch {
    return say("পরিমাণটা পড়া যায়নি। যেমন লিখুন: ৫ বা ২ বিঘা ৫ কাঠা");
  }
  $("landMain").className = "sum";
  $("landMain").textContent = main;
  $("landRows").replaceChildren(
    ...rows.map((r) => copyRow(r.unitBn, formatLakh(r.value, { digits: "bn" }))),
  );
}
for (const id of ["l-value", "l-unit", "l-bigha", "l-kani"]) $(id).addEventListener("input", show);
show();
