import { describe, expect, it, beforeAll } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createServer, GROUPS, VERSION } from "../src/index.js";
import pkg from "../package.json";
import server from "../server.json";

let client: Client;

beforeAll(async () => {
  const [clientT, serverT] = InMemoryTransport.createLinkedPair();
  await createServer().connect(serverT);
  client = new Client({ name: "test", version: "0.0.0" });
  await client.connect(clientT);
});

async function call(name: string, args: Record<string, unknown>) {
  const res = (await client.callTool({ name, arguments: args })) as {
    content: { type: string; text: string }[];
    isError?: boolean;
  };
  return { text: res.content[0]?.text ?? "", isError: res.isError ?? false };
}

describe("bangla-kit MCP server", () => {
  it("lists one tool per function, each with a description and schema", async () => {
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual([
      "bangla_date",
      "bangla_search_key",
      "bangla_slug",
      "banglish_to_bangla",
      "bd_district",
      "bd_phone",
      "bd_upazila",
      "bijoy_to_unicode",
      "check_answer",
      "check_bangla",
      "check_exam_answers",
      "check_reaction",
      "check_sms_campaign",
      "clean_text",
      "compact_number",
      "compare_papers",
      "convert_digits",
      "convert_gold",
      "convert_land",
      "convert_weight",
      "exact_age",
      "find_same_names",
      "format_bangla_datetime",
      "format_lakh",
      "from_bangla_date",
      "from_words",
      "gold_price",
      "hide_private_details",
      "match_names",
      "normalize_bangla",
      "optimize_sms",
      "parse_amount",
      "read_customer_messages",
      "read_spoken_bangla",
      "relative_time",
      "repair_bangla_text",
      "romanize_bangla",
      "sms_info",
      "sort_bangla",
      "to_ordinal",
      "to_taka",
      "to_words",
      "unicode_to_bijoy",
      "validate_bd_id",
      "verify_amount",
      "write_for_speech",
    ]);
    for (const t of tools) {
      expect(t.description?.length).toBeGreaterThan(30);
      expect(t.inputSchema.type).toBe("object");
      expect(t.annotations?.readOnlyHint).toBe(true);
    }
  });
  it("to_words", async () => {
    expect((await call("to_words", { number: 1250000 })).text).toBe("বারো লক্ষ পঞ্চাশ হাজার");
    expect((await call("to_words", { number: "১০০", hundred: "colloquial" })).text).toBe("একশো");
    expect((await call("to_words", { number: "0.123456", maxFractionDigits: 2 })).text).toBe(
      "শূন্য দশমিক এক দুই",
    );
  });
  it("to_taka", async () => {
    expect((await call("to_taka", { amount: "1250.50" })).text).toBe(
      "এক হাজার দুই শত পঞ্চাশ টাকা পঞ্চাশ পয়সা মাত্র",
    );
  });
  it("format_lakh", async () => {
    expect((await call("format_lakh", { number: 1234567, digits: "bn" })).text).toBe("১২,৩৪,৫৬৭");
  });
  it("convert_digits", async () => {
    expect((await call("convert_digits", { text: "২০২৬", to: "en" })).text).toBe("2026");
  });
  it("clean_text", async () => {
    expect((await call("clean_text", { text: "আমি  ভাত খাই ।" })).text).toBe("আমি ভাত খাই।");
  });
  it("bangla_date", async () => {
    const d = JSON.parse((await call("bangla_date", { date: "2026-11-07" })).text);
    expect(d.formatted).toBe("২২ কার্তিক ১৪৩৩");
    const today = JSON.parse((await call("bangla_date", {})).text);
    expect(today.year).toBeGreaterThan(1430);
  });
  it("from_words", async () => {
    expect((await call("from_words", { text: "বারো লক্ষ পঞ্চাশ হাজার" })).text).toBe("1250000");
  });
  it("to_ordinal", async () => {
    expect((await call("to_ordinal", { n: 4, style: "short" })).text).toBe("৪র্থ");
  });
  it("verify_amount reports match", async () => {
    const r = JSON.parse(
      (
        await call("verify_amount", {
          figure: "৳1,250.50",
          words: "এক হাজার দুই শত পঞ্চাশ টাকা পঞ্চাশ পয়সা মাত্র",
        })
      ).text,
    );
    expect(r.status).toBe("match");
    expect(r.figureValue).toBe("1250.50");
    expect(r.wordsValue).toBe("1250.50");
  });
  it("verify_amount reports mismatch with expected words", async () => {
    const r = JSON.parse(
      (
        await call("verify_amount", {
          figure: "1250",
          words: "এক হাজার দুই শত ষাট টাকা মাত্র",
        })
      ).text,
    );
    expect(r.status).toBe("mismatch");
    expect(r.expectedWords).toContain("পঞ্চাশ");
  });
  it("verify_amount reports unreadable", async () => {
    const r = JSON.parse(
      (await call("verify_amount", { figure: "12.345", words: "বারো টাকা" })).text,
    );
    expect(r.status).toBe("unreadable");
    expect(r.reason).toContain("two decimal places");
  });
  it("reports its version from package.json", () => {
    expect(VERSION).toMatch(/^\d+\.\d+\.\d+$/);
  });
  it("returns a tool error for bad input instead of crashing", async () => {
    const r = await call("to_words", { number: "abc" });
    expect(r.isError).toBe(true);
    expect(r.text).toMatch(/^Error:/);
  });

  it("bd_phone normalises and names the operator", async () => {
    const r = JSON.parse((await call("bd_phone", { number: "০১৭১২-৩৪৫৬৭৮" })).text);
    expect(r).toMatchObject({
      valid: true,
      e164: "+8801712345678",
      operator: "Grameenphone",
      display: "01712-345678",
      displayInternational: "+880 1712-345678",
      displayBangla: "০১৭১২-৩৪৫৬৭৮",
    });
    const bad = JSON.parse((await call("bd_phone", { number: "01212345678" })).text);
    expect(bad.valid).toBe(false);
    expect(bad.reason).toMatch(/Not a valid/);
  });

  it("validate_bd_id checks each kind", async () => {
    const v = async (kind: string, value: string) =>
      JSON.parse((await call("validate_bd_id", { kind, value })).text);
    expect(await v("nid", "19902691234567890")).toMatchObject({ valid: true, birthYear: 1990 });
    expect((await v("nid", "123")).valid).toBe(false);
    expect((await v("tin", "123456789012")).valid).toBe(true);
    expect((await v("bin", "000123456")).valid).toBe(true);
    expect((await v("postcode", "0123")).valid).toBe(false);
    expect((await v("bkash", "01812345678")).valid).toBe(true);
    expect((await v("rocket", "01812345678")).valid).toBe(false);
  });

  it("bd_district looks up districts and divisions", async () => {
    expect(
      JSON.parse((await call("bd_district", { district: "Comilla" })).text).district,
    ).toMatchObject({
      en: "Cumilla",
      bn: "কুমিল্লা",
      division: "Chattogram",
    });
    expect(
      JSON.parse((await call("bd_district", { division: "Sylhet" })).text).districts,
    ).toHaveLength(4);
    expect(JSON.parse((await call("bd_district", {})).text).divisions).toHaveLength(8);
    const miss = await call("bd_district", { district: "Atlantis" });
    expect(miss.isError).toBe(true);
  });

  it("from_bangla_date reads text or parts", async () => {
    expect(JSON.parse((await call("from_bangla_date", { text: "২২ কার্তিক ১৪৩৩" })).text).iso).toBe(
      "2026-11-07",
    );
    const parts = await call("from_bangla_date", { year: 1433, month: 1, day: 1 });
    expect(JSON.parse(parts.text).iso).toBe("2026-04-14");
    expect((await call("from_bangla_date", { year: 1433 })).isError).toBe(true);
  });

  it("format_bangla_datetime writes dates and times", async () => {
    const f = async (a: Record<string, unknown>) => (await call("format_bangla_datetime", a)).text;
    expect(await f({ datetime: "2026-12-16" })).toBe("বুধবার, ১৬ ডিসেম্বর ২০২৬");
    expect(await f({ datetime: "2026-12-16", weekday: false })).toBe("১৬ ডিসেম্বর ২০২৬");
    expect(await f({ datetime: "2026-12-14T16:30:00+06:00" })).toBe(
      "সোমবার, ১৪ ডিসেম্বর ২০২৬, বিকাল ৪:৩০",
    );
    expect(await f({ datetime: "2026-12-14T16:30:00+06:00", timeStyle: "none" })).toBe(
      "সোমবার, ১৪ ডিসেম্বর ২০২৬",
    );
    expect(await f({ datetime: "07:00", timeStyle: "words" })).toBe("সকাল ৭টা");
    expect(await f({ datetime: "19:45" })).toBe("সন্ধ্যা ৭:৪৫");
    expect(await f({})).toMatch(/,/);
  });

  it("relative_time, compact_number and parse_amount", async () => {
    expect(
      (
        await call("relative_time", {
          datetime: "2026-12-11T12:00:00Z",
          base: "2026-12-14T12:00:00Z",
        })
      ).text,
    ).toBe("৩ দিন আগে");
    expect((await call("relative_time", { datetime: new Date().toISOString() })).text).toBe(
      "এইমাত্র",
    );
    expect((await call("compact_number", { number: 12500000 })).text).toBe("১.৩ কোটি");
    expect(
      (await call("compact_number", { number: "15000000", digits: "en", units: "en" })).text,
    ).toBe("1.5 crore");
    expect((await call("parse_amount", { text: "১২ লাখ ৫০ হাজার টাকা" })).text).toBe("1250000");
    expect((await call("parse_amount", { text: "5 apples" })).isError).toBe(true);
  });

  it("check_bangla reports problems with positions", async () => {
    const r = JSON.parse((await call("check_bangla", { text: "বা\u200Bংলা" })).text);
    expect(r.ok).toBe(false);
    expect(r.issues[0]).toMatchObject({ code: "INVISIBLE_CHAR", index: 2, fix: "" });
    expect(JSON.parse((await call("check_bangla", { text: "বাংলা" })).text).ok).toBe(true);
  });

  it("normalize_bangla repairs text", async () => {
    expect((await call("normalize_bangla", { text: "র্যাব\u200B বাড়ি" })).text).toBe(
      "র\u200D্যাব বাড়ি",
    );
    expect((await call("normalize_bangla", { text: "১2৩", digits: "bn" })).text).toBe("১২৩");
    expect((await call("normalize_bangla", { text: "হঠাত্", khandaTa: "fix-all" })).text).toBe(
      "হঠাৎ",
    );
  });

  it("bangla_search_key matches look-alike text", async () => {
    const a = (await call("bangla_search_key", { text: "বাড়ি\u200B" })).text;
    expect(a).toBe((await call("bangla_search_key", { text: "বাড়ি" })).text);
    const x = (await call("bangla_search_key", { text: "শ্রেণী", loose: true })).text;
    expect(x).toBe((await call("bangla_search_key", { text: "শ্রেণি", loose: true })).text);
  });

  it("sort_bangla sorts in dictionary order", async () => {
    const r = JSON.parse(
      (await call("sort_bangla", { items: ["কৌ", "কা", "কখন", "কং", "অ"] })).text,
    );
    expect(r.items).toEqual(["অ", "কং", "কখন", "কা", "কৌ"]);
  });

  it("sms_info counts segments and cost", async () => {
    const r = JSON.parse(
      (await call("sms_info", { text: "ক".repeat(71), costPerSegment: "0.25", recipients: 1000 }))
        .text,
    );
    expect(r).toMatchObject({ encoding: "UCS-2", segments: 2, perSegment: 67, cost: "500.00" });
    expect(JSON.parse((await call("sms_info", { text: "Your OTP is 1234" })).text).encoding).toBe(
      "GSM-7",
    );
    expect((await call("sms_info", { text: "আ", encoding: "gsm7" })).isError).toBe(true);
  });

  it("optimize_sms saves money and keeps the words", async () => {
    const text =
      "Your bill is ৳1,250 – please pay by 25 December to avoid a late fee of ৳50. Thanks.";
    const plan = async (args: object) =>
      JSON.parse((await call("optimize_sms", { text, ...args })).text);
    expect(await plan({ costPerSegment: "0.35", recipients: 1000 })).toMatchObject({
      text: "Your bill is Tk 1,250 - please pay by 25 December to avoid a late fee of Tk 50. Thanks.",
      before: { cost: "700.00" },
      after: { cost: "350.00" },
      savedSegments: 1,
    });
    // One English SMS at 0.50 costs the same as two Bangla ones at 0.25, so nothing changes.
    expect((await plan({ costPerSegment: "0.50", banglaCostPerSegment: "0.25" })).text).toBe(text);
    expect((await plan({})).savedSegments).toBe(1);
  });

  it("match_names and find_same_names work across scripts", async () => {
    const names = ["মোঃ রফিকুল ইসলাম", "Salma Khatun", "Mohammad Rafiqul Islam"];
    const one = JSON.parse((await call("match_names", { a: names[0], b: names[2] })).text);
    expect(one).toMatchObject({ verdict: "match", score: 99 });
    const inside = JSON.parse((await call("find_same_names", { names })).text);
    expect(inside).toEqual({
      total: 1,
      pairs: [{ a: 0, b: 2, nameA: names[0], nameB: names[2], score: 99, verdict: "match" }],
    });
    const other = ["সালমা খাতুন"];
    const between = JSON.parse((await call("find_same_names", { names, other, limit: 5 })).text);
    expect(between.pairs).toMatchObject([{ a: 1, b: 0, nameB: other[0] }]);
  });

  it("refuses lists that would take all the memory", async () => {
    const names = Array.from({ length: 501 }, () => "Md Rahim Uddin");
    const r = await call("find_same_names", { names, other: names, limit: 1 });
    expect(r.isError).toBe(true);
    expect(r.text).toContain("at most 500 names");
    const fits = names.slice(0, 60);
    const ok = JSON.parse((await call("find_same_names", { names: fits, limit: 1 })).text);
    expect(ok.total).toBe((60 * 59) / 2);
  });

  it("converts land, gold and weight", async () => {
    const land = JSON.parse(
      (await call("convert_land", { value: 5, from: "কাঠা", to: "sqft" })).text,
    );
    expect(land).toMatchObject({ value: "3600", profile: "standard", verified: false });
    const text = JSON.parse(
      (await call("convert_land", { value: "২ বিঘা ৫ কাঠা", to: "কাঠা" })).text,
    );
    expect(text.value).toBe("45");
    expect(
      JSON.parse((await call("convert_gold", { value: 1, from: "vori", to: "gram" })).text).value,
    ).toBe("11.664");
    expect(
      JSON.parse((await call("convert_weight", { value: 1, from: "মণ", to: "সের" })).text).value,
    ).toBe("40");
    expect((await call("convert_land", { value: 1, from: "nope", to: "sqft" })).isError).toBe(true);
  });

  it("gold_price needs the price and adds no default VAT", async () => {
    const r = JSON.parse(
      (
        await call("gold_price", {
          weight: "১ ভরি ৮ আনা",
          pricePerVori: "150000",
          makingChargePercent: 10,
          vatPercent: 5,
        })
      ).text,
    );
    expect(r).toMatchObject({
      base: "225000.00",
      making: "22500.00",
      vat: "12375.00",
      total: "259875.00",
    });
    expect(
      JSON.parse((await call("gold_price", { weight: "1 vori", pricePerVori: 100 })).text).vat,
    ).toBe("0.00");
  });

  it("reads spoken Bangla, and writes Bangla to be spoken", async () => {
    const r = JSON.parse(
      (await call("read_spoken_bangla", { text: "কাল দেড় হাজার টাকা দিবো", today: "2026-12-25" }))
        .text,
    );
    expect(r.values).toMatchObject([
      { kind: "date", value: "2026-12-26", sure: false, others: ["2026-12-24"] },
      { kind: "money", value: "1500", sure: true },
    ]);
    expect((await call("write_for_speech", { text: "৳৫০০" })).text).toBe("পাঁচশো টাকা");
  });

  it("turns Banglish into Bangla and says what to check", async () => {
    const r = JSON.parse(
      (await call("banglish_to_bangla", { text: "robi net pore dekhbo", words: { robi: "রবি" } }))
        .text,
    );
    expect(r.text).toBe("রবি নেট পরে দেখবো");
    expect(r.check).toMatchObject([{ input: "pore", output: "পরে" }]);
    const kept = await call("banglish_to_bangla", { text: "amar balance", english: "keep" });
    expect(JSON.parse(kept.text).text).toBe("আমার balance");
  });

  it("romanises and slugs", async () => {
    expect((await call("romanize_bangla", { text: "কুমিল্লা" })).text).toBe("Cumilla");
    expect((await call("romanize_bangla", { text: "বাংলাদেশ", scheme: "iso" })).text).toBe(
      "bāṁlādēśa",
    );
    expect((await call("romanize_bangla", { text: "আমার বাংলা", capitalize: "words" })).text).toBe(
      "Amar Bangla",
    );
    expect((await call("bangla_slug", { text: "আমার সোনার বাংলা" })).text).toBe(
      "amar-sonar-bangla",
    );
    expect((await call("bangla_slug", { text: "a b", existing: ["a-b"] })).text).toBe("a-b-2");
    expect((await call("bangla_slug", { text: "!!!" })).isError).toBe(true);
  });

  it("converts Bijoy both ways and repairs pasted text", async () => {
    expect((await call("bijoy_to_unicode", { text: "Avgvi †mvbvi evsjv" })).text).toBe(
      "আমার সোনার বাংলা",
    );
    expect((await call("unicode_to_bijoy", { text: "আমার সোনার বাংলা" })).text).toBe(
      "Avgvi †mvbvi evsjv",
    );
    expect((await call("unicode_to_bijoy", { text: "abc", latin: "error" })).isError).toBe(true);
    expect((await call("bijoy_to_unicode", { text: "w", strict: true })).isError).toBe(true);
    const r = JSON.parse((await call("repair_bangla_text", { text: "evsjv‡`k wkÿv" })).text);
    expect(r).toEqual({ text: "বাংলাদেশ শিক্ষা", mode: "bijoy", changed: true });
  });

  it("puts every tool in exactly one group", async () => {
    const { tools } = await client.listTools();
    const names = Object.values(GROUPS).flat().sort();
    // The file tool needs a folder first.
    expect(names.filter((n) => n !== "convert_bijoy_file")).toEqual(
      tools.map((t) => t.name).sort(),
    );
  });

  it("loads only the groups and tools asked for", async () => {
    const small = new Client({ name: "test", version: "1" });
    const [a, b] = InMemoryTransport.createLinkedPair();
    await Promise.all([createServer({ only: ["names", "to_taka"] }).connect(a), small.connect(b)]);
    const { tools } = await small.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual(["find_same_names", "match_names", "to_taka"]);
    expect(() => createServer({ only: ["nmaes"] })).toThrow(/Unknown group or tool "nmaes"/);
    await small.close();
  });

  it("server.json is accepted by the MCP registry", () => {
    expect(server.description.length).toBeLessThanOrEqual(100);
    expect(server.name).toBe(pkg.mcpName);
    expect(server.packages[0]?.identifier).toBe(pkg.name);
    expect([server.version, server.packages[0]?.version]).toEqual([VERSION, VERSION]);
  });
});
