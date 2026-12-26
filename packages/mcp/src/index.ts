import { McpServer, type RegisteredTool } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import {
  toWords,
  toTaka,
  formatLakh,
  convertDigits,
  cleanText,
  toBanglaDate,
  fromWords,
  toOrdinal,
  parsePhone,
  formatPhone,
  parseNid,
  isValidTin,
  isValidBin,
  isValidPostcode,
  isValidWalletNumber,
  findDistrict,
  districtsOf,
  DIVISIONS,
  fromBanglaDate,
  formatGregorianDate,
  formatTime,
  relativeTime,
  compactNumber,
  parseAmount,
  checkBangla,
  normalizeBangla,
  banglaSearchKey,
  compareBangla,
  smsInfo,
  convertLand,
  convertGold,
  convertWeight,
  goldPrice,
  romanize,
  slugify,
  bijoyToUnicode,
  unicodeToBijoy,
  repairBanglaText,
  matchNames,
  findNamePairs,
  optimizeSms,
  verifyAmount,
} from "bangla-kit";
import { banglishToBangla } from "bangla-kit/banglish";
import { fromSpeech, toSpeech } from "bangla-kit/voice";
import { checkCampaign, WRONG_NUMBER_REASONS } from "bangla-kit/campaign";
import { checkExamAnswer, checkReaction } from "bangla-kit/exam";
import { checkAnswer, hideDetails } from "bangla-kit/guard";
import { readMessages, TELCO_PACK } from "bangla-kit/messages";
import { ageOn, comparePapers, readDate } from "bangla-kit/papers";
import { findUpazila, UPAZILAS_AS_OF, upazilasOf } from "bangla-kit/upazilas";
import { convertBijoyFile } from "./files.js";
import { instructions } from "./guidance.js";
import { OUTPUTS } from "./outputs.js";
import { registerPrompts } from "./prompts.js";
import { sentenceModel } from "./sentences.js";
import pkg from "../package.json" with { type: "json" };

export const VERSION: string = pkg.version;

const READ_ONLY = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
} as const;

const numeric = z
  .union([z.number(), z.string().max(400)])
  .describe('A number, or text such as "১,২৫,০০০". Use text for very large or exact values.');

type ToolResult = {
  content: { type: "text"; text: string }[];
  structuredContent?: Record<string, unknown>;
  isError?: boolean;
};

/** A text for the assistant, and the same answer as data for a program. */
function ok(value: string | object): ToolResult {
  if (typeof value === "string")
    return { content: [{ type: "text", text: value }], structuredContent: { result: value } };
  return {
    content: [{ type: "text", text: JSON.stringify(value) }],
    structuredContent: value as Record<string, unknown>,
  };
}

/** What to do about an error, so that the assistant can correct itself. */
const HINTS: readonly [RegExp, string][] = [
  [
    /^Not a valid number/,
    'Send it like 1250.50, "1,25,000" or "১২৫০". For words such as "১২ লাখ", use parse_amount first.',
  ],
  [/^Not a valid date/, "Write it as 2026-12-25."],
  [
    /^Unknown word|^Cannot read "/,
    "Send only the amount or the number words, without the rest of the sentence.",
  ],
  [
    /^Cannot read a \w+ measure/,
    'Write the units, such as "২ বিঘা ৫ কাঠা" or "১ ভরি ৮ আনা", or send a number with its unit in from.',
  ],
  [
    /^No district matches|^Unknown district/,
    "Call bd_district with a division to see its districts.",
  ],
  [/^Unknown division/, "Call bd_district with nothing to see the 8 divisions."],
];

const failed = (err: unknown): ToolResult => {
  const { message } = err as Error;
  const hint = HINTS.find(([about]) => about.test(message))?.[1];
  return {
    content: [{ type: "text", text: `Error: ${message}${hint ? `. ${hint}` : ""}` }],
    isError: true,
  };
};

function run(fn: () => string | object): ToolResult {
  try {
    return ok(fn());
  } catch (err) {
    return failed(err);
  }
}

/** 500 names against 500. */
const MAX_NAME_PAIRS = 250_000;

/** Ready-made choices for one kind of work. */
export const SETS = {
  telco: ["sms", "guard", "speech", "bd_phone", "parse_amount", "banglish_to_bangla"],
  bank: ["money", "guard", "names", "ids", "papers", "speech"],
  office: ["bijoy", "text", "dates", "to_taka", "verify_amount", "papers"],
  school: ["exam", "bijoy", "text", "speech"],
  shop: ["money", "units", "sms", "bd_phone", "bangla_date"],
} as const satisfies Record<string, readonly string[]>;

/** Every tool is in one group. Loading only the groups you need keeps the tool list short. */
export const GROUPS = {
  money: ["to_words", "to_taka", "from_words", "verify_amount", "parse_amount", "format_lakh"],
  numbers: ["compact_number", "to_ordinal", "convert_digits"],
  names: ["match_names", "find_same_names"],
  sms: ["sms_info", "optimize_sms", "check_sms_campaign"],
  bijoy: ["bijoy_to_unicode", "unicode_to_bijoy", "repair_bangla_text", "convert_bijoy_file"],
  text: ["clean_text", "check_bangla", "normalize_bangla", "bangla_search_key", "sort_bangla"],
  speech: ["read_spoken_bangla", "write_for_speech"],
  roman: ["banglish_to_bangla", "romanize_bangla", "bangla_slug"],
  dates: ["bangla_date", "from_bangla_date", "format_bangla_datetime", "relative_time"],
  ids: ["bd_phone", "validate_bd_id", "bd_district", "bd_upazila"],
  papers: ["compare_papers", "exact_age"],
  guard: ["check_answer", "hide_private_details", "read_customer_messages"],
  exam: ["check_exam_answers", "check_reaction"],
  units: ["convert_land", "convert_gold", "convert_weight", "gold_price"],
} as const satisfies Record<string, readonly string[]>;

function wantedTools(only: readonly string[]): Set<string> {
  const groups: Record<string, readonly string[]> = GROUPS;
  const sets: Record<string, readonly string[]> = SETS;
  const all = Object.values(groups).flat();
  const open = (name: string): readonly string[] => {
    if (Object.hasOwn(sets, name)) return sets[name]!.flatMap(open);
    if (Object.hasOwn(groups, name)) return groups[name]!;
    if (all.includes(name)) return [name];
    throw new Error(
      `Unknown group or tool "${name}". Sets: ${Object.keys(sets).join(", ")}. Groups: ${Object.keys(groups).join(", ")}.`,
    );
  };
  return new Set(only.flatMap(open));
}

export interface ServerOptions {
  /** Load only these groups or tools, for example ["names", "sms", "to_taka"]. Default: all. */
  only?: readonly string[];
  /** The one folder in which convert_bijoy_file may read and write. Without it, there is no such tool. */
  files?: string;
}

/** Build the bangla-kit MCP server with one tool per core function. */
export function createServer({ only, files }: ServerOptions = {}): McpServer {
  const all: string[] = Object.values(GROUPS).flat();
  const wanted = only ? wantedTools(only) : new Set(all);
  if (files === undefined) wanted.delete("convert_bijoy_file");
  const has = (tool: string): boolean => wanted.has(tool);
  const server = new McpServer(
    { name: "bangla-kit", title: "Bangla Kit", version: VERSION, websiteUrl: pkg.homepage },
    { instructions: instructions(has) },
  );
  const register = server.registerTool.bind(server) as (...args: unknown[]) => RegisteredTool;
  server.registerTool = ((name: string, config: object, handler: unknown) => {
    const tool = register(name, { ...config, outputSchema: OUTPUTS[name] }, handler);
    if (!has(name)) tool.remove();
    return tool;
  }) as typeof server.registerTool;
  registerPrompts(server, has);

  server.registerTool(
    "to_words",
    {
      title: "Number to Bangla words",
      description:
        "Write a number in Bangla words using the Bangladeshi system (হাজার, লক্ষ, কোটি). Use this instead of writing Bangla number words yourself. Example: 1250000 gives বারো লক্ষ পঞ্চাশ হাজার.",
      inputSchema: {
        number: numeric,
        hundred: z
          .enum(["formal", "colloquial"])
          .optional()
          .describe("formal: এক শত (default). colloquial: একশো."),
        lakh: z.enum(["লক্ষ", "লাখ"]).optional().describe("Word for 100,000. Default লক্ষ."),
        maxFractionDigits: z
          .number()
          .int()
          .min(0)
          .max(20)
          .optional()
          .describe(
            "Round the decimal part to this many places. Default 10 for numbers, unlimited for strings.",
          ),
      },
      annotations: READ_ONLY,
    },
    async ({ number, hundred, lakh, maxFractionDigits }) =>
      run(() => toWords(number, { hundred, lakh, maxFractionDigits })),
  );

  server.registerTool(
    "to_taka",
    {
      title: "Amount to taka words (cheque style)",
      description:
        "Write a money amount as Bangla taka and poisha words, as on a cheque, ending in মাত্র. Poisha round half up to 2 places. Example: 1250.50 gives এক হাজার দুই শত পঞ্চাশ টাকা পঞ্চাশ পয়সা মাত্র.",
      inputSchema: {
        amount: numeric,
        only: z.boolean().optional().describe("Append মাত্র. Default true."),
      },
      annotations: READ_ONLY,
    },
    async ({ amount, only }) => run(() => toTaka(amount, { only })),
  );

  server.registerTool(
    "format_lakh",
    {
      title: "Lakh and crore number formatting",
      description:
        "Group a number with commas the South Asian way (12,34,56,789), optionally in Bangla digits.",
      inputSchema: {
        number: numeric,
        digits: z.enum(["en", "bn"]).optional().describe("Output digits. Default en."),
        fractionDigits: z
          .number()
          .int()
          .min(0)
          .max(20)
          .optional()
          .describe("Round to this many decimals."),
      },
      annotations: READ_ONLY,
    },
    async ({ number, digits, fractionDigits }) =>
      run(() => formatLakh(number, { digits, fractionDigits })),
  );

  server.registerTool(
    "convert_digits",
    {
      title: "Convert Bangla and English digits",
      description:
        "Convert every digit in a text between Bangla (০-৯) and English (0-9). Other characters are kept.",
      inputSchema: {
        text: z.string().max(100_000).describe("Text containing digits."),
        to: z.enum(["bn", "en"]).describe("bn for Bangla digits, en for English digits."),
      },
      annotations: READ_ONLY,
    },
    async ({ text, to }) => run(() => convertDigits(text, to)),
  );

  server.registerTool(
    "clean_text",
    {
      title: "Clean Bangla text",
      description:
        "Normalise Bangla text: Unicode NFC, invisible characters removed (ZWJ and ZWNJ kept), spaces collapsed, dari (।) spacing fixed, pipes after Bangla turned into dari.",
      inputSchema: {
        text: z.string().max(100_000).describe("Text to clean."),
        digits: z.enum(["bn", "en"]).optional().describe("Also convert digits."),
      },
      annotations: READ_ONLY,
    },
    async ({ text, digits }) => run(() => cleanText(text, { digits })),
  );

  server.registerTool(
    "bangla_date",
    {
      title: "Gregorian to Bangla calendar date",
      description:
        "Convert a Gregorian date to the Bangladesh national calendar (Bangabda, 2019 revision). Returns JSON with year, month, day, month name, season, weekday and a formatted Bangla string. Omit date for today in Bangladesh.",
      inputSchema: {
        date: z
          .string()
          .optional()
          .describe("YYYY-MM-DD, or any ISO date-time. Default today (Asia/Dhaka)."),
      },
      annotations: READ_ONLY,
    },
    async ({ date }) => run(() => toBanglaDate(date ?? new Date())),
  );

  server.registerTool(
    "from_words",
    {
      title: "Bangla words to number",
      description:
        "Read Bangla number words back into a number, e.g. from a cheque, form or transcript. Accepts common spelling variants, লাখ or লক্ষ, একশো or এক শত, negatives and দশমিক decimals. Returns the exact value as a string.",
      inputSchema: {
        text: z.string().max(100_000).describe("Bangla number words, e.g. বারো লক্ষ পঞ্চাশ হাজার."),
      },
      annotations: READ_ONLY,
    },
    async ({ text }) => run(() => fromWords(text).value),
  );

  server.registerTool(
    "to_ordinal",
    {
      title: "Bangla ordinal number",
      description:
        "Write an ordinal in Bangla: প্রথম, দ্বিতীয় ... বিংশ, then একুশতম and so on. Short style gives ১ম, ২য়, ৪র্থ, ২১তম.",
      inputSchema: {
        n: z.number().int().positive().describe("Position, 1 or more."),
        style: z.enum(["long", "short"]).optional().describe("long (default) or short."),
      },
      annotations: READ_ONLY,
    },
    async ({ n, style }) => run(() => toOrdinal(n, { style })),
  );

  server.registerTool(
    "bd_phone",
    {
      title: "Check and normalise a Bangladeshi mobile number",
      description:
        "Validate a Bangladeshi mobile number written in any format (01712-345678, +880 1712 345678, Bangla digits) and return JSON with valid, national, e164, display formats and the operator its prefix was issued to (Grameenphone, Robi, Airtel, Banglalink, Teletalk). Numbers can be ported between operators, so the operator is a hint.",
      inputSchema: { number: z.string().max(100_000).describe("The phone number as written.") },
      annotations: READ_ONLY,
    },
    async ({ number }) => {
      try {
        const info = parsePhone(number);
        return ok({
          valid: true,
          ...info,
          display: formatPhone(number),
          displayInternational: formatPhone(number, { style: "international" }),
          displayBangla: formatPhone(number, { digits: "bn" }),
        });
      } catch (err) {
        return ok({ valid: false, reason: (err as Error).message });
      }
    },
  );

  server.registerTool(
    "validate_bd_id",
    {
      title: "Check the format of a Bangladeshi ID or account number",
      description:
        "Check the format of a Bangladeshi identifier: nid (10, 13 or 17 digits), tin (12-digit e-TIN), bin (9-digit VAT BIN), postcode (4 digits), or a bkash, nagad, upay or rocket account. Returns JSON with valid and details. This checks format only, not whether the number is registered.",
      inputSchema: {
        kind: z
          .enum(["nid", "tin", "bin", "postcode", "bkash", "nagad", "upay", "rocket"])
          .describe("What kind of number it is."),
        value: z
          .string()
          .describe("The number as written. Bangla digits, spaces and hyphens are fine."),
      },
      annotations: READ_ONLY,
    },
    async ({ kind, value }) => {
      let result: Record<string, unknown>;
      if (kind === "nid") {
        const nid = parseNid(value);
        result = nid
          ? { valid: true, digits: nid.digits, nidKind: nid.kind, birthYear: nid.birthYear }
          : { valid: false };
      } else if (kind === "tin") result = { valid: isValidTin(value) };
      else if (kind === "bin") result = { valid: isValidBin(value) };
      else if (kind === "postcode") result = { valid: isValidPostcode(value) };
      else result = { valid: isValidWalletNumber(value, kind) };
      return ok({ kind, ...result, note: "Format check only." });
    },
  );

  server.registerTool(
    "bd_district",
    {
      title: "Bangladesh districts and divisions",
      description:
        "Look up a district of Bangladesh by English name, Bangla name or old spelling (Comilla, Bogra, Jessore, কুমিল্লা) and get its official English name, Bangla name and division. Or pass a division to list its districts. Pass nothing to list all 8 divisions.",
      inputSchema: {
        district: z.string().max(1000).optional().describe("District name to look up."),
        division: z.string().max(1000).optional().describe("Division whose districts to list."),
      },
      annotations: READ_ONLY,
    },
    async ({ district, division }) =>
      run(() => {
        if (district) {
          const found = findDistrict(district);
          if (!found) throw new RangeError(`No district matches "${district}"`);
          return { district: found };
        }
        if (division) return { districts: districtsOf(division) };
        return { divisions: DIVISIONS };
      }),
  );

  server.registerTool(
    "from_bangla_date",
    {
      title: "Bangla calendar date to Gregorian",
      description:
        "Convert a Bangladesh national calendar date (Bangabda, 2019 revision) to Gregorian. Pass text like ২২ কার্তিক ১৪৩৩, or year, month (1 = বৈশাখ) and day. Returns JSON with the ISO date, weekday and the date written in Bangla.",
      inputSchema: {
        text: z
          .string()
          .max(1000)
          .optional()
          .describe("e.g. ১ বৈশাখ ১৪৩৩ or ২২ কার্তিক ১৪৩৩ বঙ্গাব্দ."),
        year: z.number().int().optional().describe("Bangabda year, with month and day."),
        month: z.number().int().optional().describe("1 (বৈশাখ) to 12 (চৈত্র)."),
        day: z.number().int().optional().describe("Day of the month."),
      },
      annotations: READ_ONLY,
    },
    async ({ text, year, month, day }) =>
      run(() => {
        if (text) return fromBanglaDate(text);
        if (year === undefined || month === undefined || day === undefined) {
          throw new TypeError("Pass text, or year, month and day");
        }
        return fromBanglaDate({ year, month, day });
      }),
  );

  server.registerTool(
    "format_bangla_datetime",
    {
      title: "Write a Gregorian date and time in Bangla",
      description:
        "Write a Gregorian date and/or time the way it is written in Bangla: সোমবার, ১৪ ডিসেম্বর ২০২৬ and বিকাল ৪:৩০ (with ভোর, সকাল, দুপুর, বিকাল, সন্ধ্যা, রাত). Times are read in Bangladesh time. Omit datetime for now.",
      inputSchema: {
        datetime: z
          .string()
          .optional()
          .describe("YYYY-MM-DD, an ISO date-time, or HH:MM for a time only. Default now."),
        weekday: z.boolean().optional().describe("Start with the weekday. Default true."),
        timeStyle: z
          .enum(["clock", "words", "none"])
          .optional()
          .describe(
            "clock: বিকাল ৪:৩০ (default for date-times). words: বিকাল ৪টা ৩০ মিনিট. none: date only.",
          ),
      },
      annotations: READ_ONLY,
    },
    async ({ datetime, weekday, timeStyle }) =>
      run(() => {
        const input = datetime ?? new Date();
        if (typeof input === "string" && /^\d{1,2}:\d{2}$/.test(input.trim())) {
          return formatTime(input, { style: timeStyle === "words" ? "words" : "clock" });
        }
        const date = formatGregorianDate(input, { weekday: weekday ?? true });
        const dateOnly = typeof input === "string" && /^\d{4}-\d{2}-\d{2}$/.test(input.trim());
        if (dateOnly || timeStyle === "none") return date;
        return `${date}, ${formatTime(input, { style: timeStyle ?? "clock" })}`;
      }),
  );

  server.registerTool(
    "relative_time",
    {
      title: "Relative time in Bangla",
      description:
        "Say how long ago or how far ahead a time is, in Bangla: এইমাত্র, ৫ মিনিট আগে, গতকাল, ৩ দিন পরে, ২ বছর আগে. Compared with now unless base is given.",
      inputSchema: {
        datetime: z
          .string()
          .max(100_000)
          .describe("ISO date-time, e.g. 2026-12-14T10:30:00+06:00."),
        base: z.string().max(1000).optional().describe("Compare with this instead of now."),
      },
      annotations: READ_ONLY,
    },
    async ({ datetime, base }) => run(() => relativeTime(datetime, base ?? new Date())),
  );

  server.registerTool(
    "compact_number",
    {
      title: "Short Bangla number (হাজার, লক্ষ, কোটি)",
      description:
        "Shorten a number with হাজার, লক্ষ and কোটি, as in prices, dashboards and headlines: 12500000 gives ১.৩ কোটি, 1250000 gives ১২.৫ লক্ষ. Use units en for 1.5 crore style.",
      inputSchema: {
        number: numeric,
        fractionDigits: z
          .number()
          .int()
          .min(0)
          .max(6)
          .optional()
          .describe("Max decimals. Default 1."),
        digits: z.enum(["bn", "en"]).optional().describe("Output digits. Default bn."),
        units: z.enum(["bn", "en"]).optional().describe("bn: কোটি (default). en: crore."),
      },
      annotations: READ_ONLY,
    },
    async ({ number, fractionDigits, digits, units }) =>
      run(() => compactNumber(number, { fractionDigits, digits, units })),
  );

  server.registerTool(
    "parse_amount",
    {
      title: "Read an amount written with lakh, crore or Bangla words",
      description:
        "Read an amount the way people write it and return the exact number: ১২ লাখ ৫০ হাজার, 1.5 crore, ৳ ২.৫ কোটি টাকা, Tk 5 lakh, 12,50,000/-, or Bangla number words. Use this before doing arithmetic on such amounts.",
      inputSchema: { text: z.string().max(100_000).describe("The amount as written.") },
      annotations: READ_ONLY,
    },
    async ({ text }) => run(() => parseAmount(text).value),
  );

  server.registerTool(
    "check_bangla",
    {
      title: "Find hidden problems in Bangla text",
      description:
        "Find hidden problems in Bangla text that break search, sorting and rendering: invisible characters, misplaced ZWJ/ZWNJ, vowel signs in the wrong order (from PDFs), mixed nukta forms (ড় vs ড়), old khanda-ta, mixed digits. Returns the first 100 with positions, severity and suggested fixes, and the total.",
      inputSchema: { text: z.string().max(100_000).describe("The Bangla text to check.") },
      annotations: READ_ONLY,
    },
    async ({ text }) =>
      run(() => {
        const { ok, issues, stats } = checkBangla(text);
        // One bad paste can hold thousands, which would fill the chat.
        return { ok, total: issues.length, issues: issues.slice(0, 100), stats };
      }),
  );

  server.registerTool(
    "normalize_bangla",
    {
      title: "Repair Bangla text",
      description:
        "Repair Bangla text: remove invisible characters, put vowel signs after their consonant, fix doubled signs, write ৎ properly, turn a pipe into the dari (।) and apply Unicode NFC. Safe to run twice. Optionally convert digits.",
      inputSchema: {
        text: z.string().max(100_000).describe("The text to repair."),
        nukta: z
          .enum(["nfc", "precomposed"])
          .optional()
          .describe(
            "nfc (default) writes ড় as ড+nukta. precomposed writes the single code points.",
          ),
        khandaTa: z
          .enum(["fix-legacy", "fix-all"])
          .optional()
          .describe("fix-all also turns a word-final ত্ into ৎ."),
        digits: z.enum(["bn", "en"]).optional().describe("Convert all digits to this script."),
      },
      annotations: READ_ONLY,
    },
    async ({ text, nukta, khandaTa, digits }) =>
      run(() => normalizeBangla(text, { nukta, khandaTa, digits })),
  );

  server.registerTool(
    "bangla_search_key",
    {
      title: "Comparison key for Bangla text",
      description:
        "Make a comparison key so two spellings of the same Bangla text match: invisible characters and code point order are ignored, digits become ASCII, punctuation is dropped. Use loose to also match ই/ঈ, ন/ণ, শ/ষ/স and similar for fuzzy de-duplication.",
      inputSchema: {
        text: z.string().max(100_000).describe("Text or a name."),
        loose: z
          .boolean()
          .optional()
          .describe("Also fold commonly confused letters. Default false."),
      },
      annotations: READ_ONLY,
    },
    async ({ text, loose }) => run(() => banglaSearchKey(text, { loose })),
  );

  server.registerTool(
    "sort_bangla",
    {
      title: "Sort words in Bangla dictionary order",
      description:
        "Sort a list of words or names in Bangla dictionary order (ঁ ং ঃ, vowels, consonants, vowel signs, conjuncts). Gives the same result on every system. Returns a JSON array.",
      inputSchema: {
        items: z.array(z.string().max(1000)).max(1000).describe("Up to 1000 strings to sort."),
      },
      annotations: READ_ONLY,
    },
    async ({ items }) => run(() => ({ items: [...items].sort(compareBangla) })),
  );

  server.registerTool(
    "sms_info",
    {
      title: "Count SMS segments and cost",
      description:
        "Count SMS segments and cost for a message: GSM-7 (160 per SMS, 153 when split) vs UCS-2 (70 per SMS, 67 when split; all Bangla text), emoji as 2 units, and which characters forced Unicode. Use before sending bulk or OTP SMS in Bangladesh. Gateways differ, so treat the result as the standard 3GPP count.",
      inputSchema: {
        text: z.string().max(100_000).describe("The message."),
        costPerSegment: numeric
          .optional()
          .describe("Price of one segment in taka, to get the total cost."),
        recipients: z.number().int().min(1).optional().describe("Number of recipients. Default 1."),
        encoding: z.enum(["auto", "gsm7", "ucs2"]).optional().describe("Default auto."),
      },
      annotations: READ_ONLY,
    },
    async ({ text, costPerSegment, recipients, encoding }) =>
      run(() => smsInfo(text, { costPerSegment, recipients, encoding })),
  );

  server.registerTool(
    "optimize_sms",
    {
      title: "Make an SMS cheaper",
      description:
        "Rewrite an SMS so that it needs fewer segments, without changing its words: curly quotes, long dashes and ৳ (which cut an English message from 160 characters to 70) are replaced, and hidden characters and extra spaces are removed. The text only changes when that saves money. Returns the counts before and after, every change, and how many units to cut by hand for the next saving.",
      inputSchema: {
        text: z.string().max(100_000).describe("The message."),
        costPerSegment: numeric
          .optional()
          .describe("Price of one segment in taka. The same price for Bangla and English."),
        banglaCostPerSegment: numeric
          .optional()
          .describe("Price of one Unicode (Bangla) segment, when it differs from the English one."),
        recipients: z.number().int().min(1).optional().describe("Number of recipients. Default 1."),
      },
      annotations: READ_ONLY,
    },
    async ({ text, costPerSegment, banglaCostPerSegment, recipients }) =>
      run(() => {
        const unicode = banglaCostPerSegment ?? costPerSegment;
        const prices = {
          ...(costPerSegment !== undefined && { "GSM-7": costPerSegment }),
          ...(unicode !== undefined && { "UCS-2": unicode }),
        };
        return optimizeSms(text, { costPerSegment: prices, recipients });
      }),
  );

  const nameNote =
    " The score ranks pairs; it is not a probability. Two people can share a name, so never treat a match as proof of identity: tell the user to check another detail, such as a date of birth.";

  server.registerTool(
    "match_names",
    {
      title: "Compare two names",
      description:
        "Compare two names of people written in Bangla or English letters (মোঃ রফিকুল ইসলাম and Mohammad Rafiqul Islam). Knows Bangladeshi spellings, titles, initials and joined words. Returns a score from 0 to 100, a verdict (match, review or different) and the reason for every word." +
        nameNote,
      inputSchema: {
        a: z.string().max(300).describe("The first name."),
        b: z.string().max(300).describe("The second name."),
      },
      annotations: READ_ONLY,
    },
    async ({ a, b }) => run(() => matchNames(a, b)),
  );

  server.registerTool(
    "find_same_names",
    {
      title: "Find the same names in lists",
      description:
        "Find names that may be the same person inside one list, or between two lists, across Bangla and English letters. For cleaning duplicate records and joining two lists. Returns the best pairs with their place in the list (from 0). Send at most 500 names in each list." +
        nameNote,
      inputSchema: {
        names: z.array(z.string().max(300)).min(1).max(2000).describe("The list of names."),
        other: z
          .array(z.string().max(300))
          .max(2000)
          .optional()
          .describe("A second list. Omit to look for duplicates inside the first one."),
        limit: z.number().int().min(1).max(1000).optional().describe("Most pairs. Default 100."),
      },
      annotations: READ_ONLY,
    },
    async ({ names, other, limit }) =>
      run(() => {
        // Every name can match every other one, so this bounds the time and the memory.
        const most = other ? names.length * other.length : (names.length * names.length) / 2;
        if (most > MAX_NAME_PAIRS)
          throw new RangeError(
            "These lists are too long for one call. Send at most 500 names in each, or use the command line: npx bangla-kit names list.csv",
          );
        const pairs = findNamePairs(names, other);
        return {
          total: pairs.length,
          pairs: pairs.slice(0, limit ?? 100).map(({ a, b, match }) => ({
            a,
            b,
            nameA: names[a],
            nameB: (other ?? names)[b],
            score: match.score,
            verdict: match.verdict,
          })),
        };
      }),
  );

  const profileNote =
    " Local unit sizes differ by region: the result carries the profile used and whether it is verified, so tell the user which profile applied.";

  server.registerTool(
    "convert_land",
    {
      title: "Convert land units",
      description:
        'Convert Bangladeshi land units: কাঠা, বিঘা, শতক (decimal), একর, ছটাক, অযুতাংশ, বর্গফুট, বর্গমিটার, হেক্টর, and regional কানি/গণ্ডা/কড়া/ক্রান্তি. The value can be a number with a from unit, or text like "২ বিঘা ৫ কাঠা" (omit from).' +
        profileNote,
      inputSchema: {
        value: numeric.describe('A number, or text with units like "২ বিঘা ৫ কাঠা".'),
        from: z
          .string()
          .optional()
          .describe("Unit to convert from. Omit when value includes units."),
        to: z.string().max(100_000).describe("Unit to convert to."),
        profile: z
          .enum(["standard", "decimal33", "chattogram"])
          .optional()
          .describe("Default standard."),
        fractionDigits: z.number().int().min(0).max(12).optional().describe("Default 4."),
      },
      annotations: READ_ONLY,
    },
    async ({ value, from, to, profile, fractionDigits }) =>
      run(() => ({ ...convertLand(value, from, to, { profile, fractionDigits }) })),
  );

  server.registerTool(
    "convert_gold",
    {
      title: "Convert gold weights",
      description:
        "Convert gold weights: ভরি, আনা, রতি, পয়েন্ট, গ্রাম, মিলিগ্রাম. Profile bajus (default) uses 1 ভরি = 11.664 g; tola uses 11.6638038 g." +
        profileNote,
      inputSchema: {
        value: numeric.describe('A number, or text with units like "১ ভরি ৮ আনা".'),
        from: z
          .string()
          .optional()
          .describe("Unit to convert from. Omit when value includes units."),
        to: z.string().max(100_000).describe("Unit to convert to."),
        profile: z.enum(["bajus", "tola"]).optional().describe("Default bajus."),
        fractionDigits: z.number().int().min(0).max(12).optional().describe("Default 4."),
      },
      annotations: READ_ONLY,
    },
    async ({ value, from, to, profile, fractionDigits }) =>
      run(() => ({ ...convertGold(value, from, to, { profile, fractionDigits }) })),
  );

  server.registerTool(
    "convert_weight",
    {
      title: "Convert traditional weights",
      description:
        "Convert traditional weights: মণ, সের, পোয়া, ছটাক, তোলা, কেজি, গ্রাম. Profile standard (1 সের = 80 তোলা) or market (1 সের = 1 kg)." +
        profileNote,
      inputSchema: {
        value: numeric.describe('A number, or text with units like "২ মণ ১০ সের".'),
        from: z
          .string()
          .optional()
          .describe("Unit to convert from. Omit when value includes units."),
        to: z.string().max(100_000).describe("Unit to convert to."),
        profile: z.enum(["standard", "market"]).optional().describe("Default standard."),
        fractionDigits: z.number().int().min(0).max(12).optional().describe("Default 4."),
      },
      annotations: READ_ONLY,
    },
    async ({ value, from, to, profile, fractionDigits }) =>
      run(() => ({ ...convertWeight(value, from, to, { profile, fractionDigits }) })),
  );

  server.registerTool(
    "gold_price",
    {
      title: "Price a piece of gold",
      description:
        "Price gold jewellery from its weight: metal price, making charge (মজুরি) and VAT, all exact to the paisa. You must supply the price per ভরি; there is no default price and no default VAT, so ask the user for the current rate rather than guessing.",
      inputSchema: {
        weight: z.string().max(100_000).describe('Weight with units, e.g. "১ ভরি ৮ আনা".'),
        pricePerVori: numeric.describe("Price of one ভরি in taka."),
        makingChargePercent: numeric.optional().describe("Making charge percent. Default 0."),
        vatPercent: numeric.optional().describe("VAT percent. Default 0."),
        profile: z.enum(["bajus", "tola"]).optional().describe("Default bajus."),
      },
      annotations: READ_ONLY,
    },
    async ({ weight, ...opts }) => run(() => goldPrice(weight, opts)),
  );

  server.registerTool(
    "romanize_bangla",
    {
      title: "Write Bangla in Latin letters",
      description:
        "Romanise Bangla text. scheme simple (default) is a readable Bangladeshi ASCII spelling with official district and division names; it is heuristic, not pronunciation-perfect. scheme iso is a strict transliteration based on ISO 15919 that keeps every inherent vowel.",
      inputSchema: {
        text: z.string().max(100_000).describe("Bangla text."),
        scheme: z.enum(["simple", "iso"]).optional().describe("Default simple."),
        capitalize: z.enum(["none", "first", "words"]).optional().describe("Default none."),
      },
      annotations: READ_ONLY,
    },
    async ({ text, scheme, capitalize }) => run(() => romanize(text, { scheme, capitalize })),
  );

  server.registerTool(
    "read_spoken_bangla",
    {
      title: "Read spoken Bangla",
      description:
        "Get the exact values from Bangla that a person said, given the text from speech recognition: দেড় হাজার টাকা is 1500, আগামী রবিবার বিকাল চারটায় is a date and 16:00, and a phone number said digit by digit becomes digits. Returns { text, values }. A value with sure: false can mean something else, listed in others. Ask the person before you use it, above all for money.",
      inputSchema: {
        text: z.string().max(20_000).describe("The words that were said, in Bangla script."),
        today: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/)
          .optional()
          .describe("The day আজ is counted from, YYYY-MM-DD. Default today in Bangladesh."),
      },
      annotations: READ_ONLY,
    },
    async ({ text, today }) => run(() => fromSpeech(text, { today })),
  );

  server.registerTool(
    "write_for_speech",
    {
      title: "Write Bangla to be read aloud",
      description:
        "Turn the figures in a Bangla text into the words a person would say, for a text-to-speech voice or an IVR recording: ৳১,২৫০, 16/12/2026, 4:30 PM, 01712345678, *121#, 5GB, 15%. Links are left alone.",
      inputSchema: { text: z.string().max(20_000).describe("The text to be read aloud.") },
      annotations: READ_ONLY,
    },
    async ({ text }) => run(() => toSpeech(text)),
  );

  server.registerTool(
    "banglish_to_bangla",
    {
      title: "Banglish to Bangla",
      description:
        'Turn Bangla typed in English letters (Banglish) into Bangla script: "taka kete nise keno" becomes টাকা কেটে নিছে কেন. Chooses each word by the words around it. No AI is asked, so the same text always gives the same answer. Returns { text, check }: check lists the words it was not sure of, with other words each could be. Pick by the meaning of the sentence. English sentences, links and codes are left as they are.',
      inputSchema: {
        text: z.string().max(20_000).describe("The Banglish text."),
        words: z
          .record(z.string().max(100), z.string().max(300))
          .optional()
          .describe('Names and products to write your way, e.g. { "robi": "রবি" }.'),
        english: z
          .enum(["bangla", "keep"])
          .optional()
          .describe("bangla (default) writes balance as ব্যালেন্স. keep leaves it in English."),
      },
      annotations: READ_ONLY,
    },
    async ({ text, words, english }) => {
      const model = await sentenceModel();
      return run(() => {
        const r = banglishToBangla(text, { words, english, model });
        const check = r.words
          .filter((w) => !w.sure)
          .map(({ input, output, others }) => ({ input, output, others }));
        return { text: r.text, check };
      });
    },
  );

  server.registerTool(
    "bangla_slug",
    {
      title: "Make a URL slug",
      description:
        'Make a URL-safe slug from Bangla or mixed text: "আমার সোনার বাংলা" becomes amar-sonar-bangla. With keepBangla the Bangla letters are kept for Unicode URLs. Pass existing slugs to get a free one (-2, -3 ...). Fails when the text has no letters or digits.',
      inputSchema: {
        text: z.string().max(100_000).describe("Title or any text."),
        maxLength: z.number().int().min(1).max(500).optional().describe("Default 80."),
        keepBangla: z.boolean().optional().describe("Keep Bangla letters. Default false."),
        existing: z
          .array(z.string().max(1000))
          .max(1000)
          .optional()
          .describe("Slugs already taken."),
      },
      annotations: READ_ONLY,
    },
    async ({ text, maxLength, keepBangla, existing }) =>
      run(() => slugify(text, { maxLength, keepBangla, existing })),
  );

  server.registerTool(
    "bijoy_to_unicode",
    {
      title: "Bijoy (SutonnyMJ) to Unicode",
      description:
        'Convert text typed in Bijoy/SutonnyMJ (legacy ANSI Bangla, looks like "Avgvi †mvbvi evsjv") into proper Unicode Bangla. Use whenever Bangla text from old Word files, PDFs or print shops looks like Latin gibberish. Beta: the glyph table is not yet verified against the real font. ASCII letters are always read as Bijoy, so do not pass English text.',
      inputSchema: {
        text: z.string().max(100_000).describe("Bijoy text."),
        strict: z.boolean().optional().describe("Throw on dangling signs and unknown characters."),
      },
      annotations: READ_ONLY,
    },
    async ({ text, strict }) => run(() => bijoyToUnicode(text, { strict })),
  );

  server.registerTool(
    "unicode_to_bijoy",
    {
      title: "Unicode to Bijoy (SutonnyMJ)",
      description:
        "Convert Unicode Bangla to Bijoy/SutonnyMJ ANSI text, for print shops and workflows that still need the old font. Beta: conjuncts with no single glyph are written with a visible hasanta (&). Latin letters are kept as they are.",
      inputSchema: {
        text: z.string().max(100_000).describe("Unicode Bangla."),
        strict: z.boolean().optional().describe("Throw on characters that cannot be converted."),
        latin: z
          .enum(["keep", "error"])
          .optional()
          .describe("What to do with Latin letters. Default keep."),
      },
      annotations: READ_ONLY,
    },
    async ({ text, strict, latin }) => run(() => unicodeToBijoy(text, { strict, latin })),
  );

  server.registerTool(
    "repair_bangla_text",
    {
      title: "Repair pasted Bangla text",
      description:
        "Best-effort repair of Bangla pasted from PDFs and old documents: Bijoy gibberish becomes Unicode, and Unicode with vowel signs in the wrong order or hidden characters is normalised. Returns { text, mode, changed }. Always check the result.",
      inputSchema: {
        text: z.string().max(100_000).describe("The pasted text."),
        mode: z.enum(["auto", "bijoy", "visual-order"]).optional().describe("Default auto."),
      },
      annotations: READ_ONLY,
    },
    async ({ text, mode }) => run(() => repairBanglaText(text, { mode })),
  );

  server.registerTool(
    "verify_amount",
    {
      title: "Verify Bangla amount words against a figure",
      description:
        "Check that the Bangla words for an amount match the figure. Strips ৳, Tk, BDT, টাকা, /= and /-, accepts Bangla or English digits, and compares exact poisha. Returns JSON with status match, mismatch or unreadable, both values and the expected words.",
      inputSchema: {
        figure: z.string().max(100_000).describe("The amount as a figure, for example ৳1,250.50."),
        words: z.string().max(100_000).describe("The amount in Bangla words, exactly as written."),
      },
      annotations: READ_ONLY,
    },
    async ({ figure, words }) => run(() => verifyAmount(figure, words)),
  );

  server.registerTool(
    "check_sms_campaign",
    {
      title: "Check an SMS list before sending",
      description:
        "Check a bulk SMS list before money is spent: wrong numbers, repeats, empty messages, and cheaper wording that keeps every word. Returns the cost before and after in taka, the operators, the message groups and the rows not to send. Ask the user for their price for one SMS; do not guess it. For a longer list, use the command line: npx bangla-kit campaign list.csv",
      inputSchema: {
        rows: z
          .array(
            z.object({
              number: z.string().max(100).describe("As written in the list."),
              message: z.string().max(2000).describe("The message."),
            }),
          )
          .min(1)
          .max(2000)
          .describe("The list, in order."),
        costPerSegment: numeric.describe("Price of one SMS part in taka, for English."),
        banglaCostPerSegment: numeric
          .optional()
          .describe("Price of one Unicode (Bangla) part, when it differs."),
        chargeWrongNumbers: z
          .boolean()
          .optional()
          .describe("True when the provider also charges for wrong numbers. Default false."),
      },
      annotations: READ_ONLY,
    },
    async ({ rows, costPerSegment, banglaCostPerSegment, chargeWrongNumbers }) =>
      run(() => {
        const {
          rows: checked,
          groups,
          ...report
        } = checkCampaign(rows, {
          costPerSegment: {
            "GSM-7": costPerSegment,
            "UCS-2": banglaCostPerSegment ?? costPerSegment,
          },
          chargeWrongNumbers,
        });
        return {
          ...report,
          groups: groups.slice(0, 20),
          problems: checked
            .flatMap(({ status, wrong, repeatOf }, row) =>
              status === "send"
                ? []
                : [
                    {
                      row,
                      status,
                      ...(wrong && { reason: WRONG_NUMBER_REASONS[wrong] }),
                      ...(repeatOf !== undefined && { sameAsRow: repeatOf }),
                    },
                  ],
            )
            .slice(0, 100),
        };
      }),
  );

  server.registerTool(
    "check_answer",
    {
      title: "Check the figures in an answer",
      description:
        "Compare every amount, date, percentage and number in an answer with the source it came from, before it goes to a customer. Works across digits and Bangla words: ৳1,250 in a bill and এক হাজার পাঁচশত টাকা in the answer is found as wrong. A total that you added up is not in the source either, so look at each figure that is not found. It checks figures, not the words.",
      inputSchema: {
        source: z.string().max(100_000).describe("The bill, policy or record the answer is about."),
        answer: z.string().max(20_000).describe("The answer to check."),
      },
      annotations: READ_ONLY,
    },
    async ({ source, answer }) => run(() => checkAnswer(source, answer)),
  );

  server.registerTool(
    "check_exam_answers",
    {
      title: "Mark short exam answers",
      description:
        "Compare short final answers with the answer key, for maths, physics, chemistry, biology and other school subjects, in Bangla, English or a mix. It knows that ১/৩ is এক তৃতীয়াংশ, ৫ সেমি is 0.05 m, (x+1)² is x²+2x+1, C2H5OH is CH3CH2OH and সালোকসংশ্লেষণ is photosynthesis. The result is right, wrong or unsure. It says wrong only when it understood both answers. Look at every unsure answer yourself, and tell the person that you did. It does not judge reasoning, steps or long answers, and a wrong key gives wrong marks.",
      inputSchema: {
        answers: z
          .array(
            z.object({
              key: z.string().max(2000).describe("The right answer, from the answer key."),
              answer: z.string().max(2000).describe("What the student or the model answered."),
            }),
          )
          .min(1)
          .max(500)
          .describe("The answers, in order. Each result has the number of its row, from 0."),
        tolerance: z
          .number()
          .min(0)
          .max(0.5)
          .optional()
          .describe(
            "How far a number may be off and still be right: 0.01 is 1%. Only when a person set it.",
          ),
      },
      annotations: READ_ONLY,
    },
    async ({ answers, tolerance }) =>
      run(() => {
        const results = answers.map(({ key, answer }, row) => {
          const { result, why, note } = checkExamAnswer(key, answer, { tolerance });
          return { row, result, why, note };
        });
        const count = (r: string): number => results.filter((x) => x.result === r).length;
        return { right: count("right"), wrong: count("wrong"), unsure: count("unsure"), results };
      }),
  );

  server.registerTool(
    "check_reaction",
    {
      title: "Check a chemical reaction",
      description:
        "Say whether a chemical reaction is balanced, and count the atoms of each element on both sides. It reads H2SO4, H₂SO₄, Ca(OH)2, CuSO4·5H2O, ions such as SO4^2- and electrons. It does not say whether the reaction really happens.",
      inputSchema: {
        reaction: z.string().max(2000).describe('Such as "2H2 + O2 → 2H2O".'),
      },
      annotations: READ_ONLY,
    },
    async ({ reaction }) =>
      run(() => {
        const found = checkReaction(reaction);
        if (!found)
          throw new RangeError(`Not a reaction that can be read: "${reaction.slice(0, 80)}"`);
        return found;
      }),
  );

  server.registerTool(
    "hide_private_details",
    {
      title: "Hide private details in a text",
      description:
        "Replace phone numbers, NID, card and account numbers, emails, OTPs, PINs, passwords, passport and transaction numbers and birth dates with labels such as [PHONE_1], in Bangla and English text. Use it before you put a customer's message in a ticket, a report, a log or another tool. The text you pass in has already reached you, so this does not hide it from you. Names are hidden only when you list them. It can miss things.",
      inputSchema: {
        text: z.string().max(100_000).describe("The text."),
        names: z
          .array(z.string().max(300))
          .max(100)
          .optional()
          .describe("Names to hide too, in any spelling."),
      },
      annotations: READ_ONLY,
    },
    async ({ text, names }) =>
      run(() => {
        const r = hideDetails(text, { names });
        // The values stay out of the answer, or they would be in the chat a second time.
        return { text: r.text, hidden: r.found.map(({ label, kind }) => ({ label, kind })) };
      }),
  );

  server.registerTool(
    "read_customer_messages",
    {
      title: "Count what customers complain about",
      description:
        "Read many messages from mobile customers in Bangla, Banglish and English, and count the problems: money taken, no signal, slow data, unwanted service and more. The same messages always give the same counts. For mobile operators only. Messages that fit no topic are in unread: read some and say how many there are.",
      inputSchema: {
        messages: z
          .array(z.string().max(5000))
          .min(1)
          .max(5000)
          .describe("One customer message in each."),
      },
      annotations: READ_ONLY,
    },
    async ({ messages }) =>
      run(() => {
        const { readings, counts, topics, unread, unreadWords } = readMessages(
          messages,
          TELCO_PACK,
        );
        return {
          counts,
          topics: topics.filter((t) => t.count > 0),
          unread: unread.slice(0, 20),
          unreadWords: unreadWords.slice(0, 20),
          ...(messages.length <= 200 && {
            byMessage: readings.map((x) => x.topics.map((t) => t.id)),
          }),
        };
      }),
  );

  server.registerTool(
    "compare_papers",
    {
      title: "Compare a name or a date across papers",
      description:
        "Check that a person's name, or birth date, is the same on all their papers (NID, certificate, passport), across Bangla and English. The verdict is same, marks (only a dot or space differs), spelling, check, different, unreadable or too-few. It finds a day and a month that changed places. It does not prove whose papers they are.",
      inputSchema: {
        kind: z.enum(["name", "date"]).describe("What to compare."),
        values: z
          .array(z.string().max(300))
          .min(2)
          .max(20)
          .describe("The value on each paper, as written. Empty when a paper does not have it."),
      },
      annotations: READ_ONLY,
    },
    async ({ kind, values }) => run(() => comparePapers(kind, values)),
  );

  server.registerTool(
    "exact_age",
    {
      title: "Exact age on a date",
      description:
        "The exact age in years, months and days on a given date, as Bangladeshi job and admission forms ask for it. Dates can be written as on the papers: 12/03/1999 (day first), ১২ মার্চ ১৯৯৯ or 1999-03-12.",
      inputSchema: {
        birth: z.string().max(100).describe("Date of birth."),
        on: z
          .string()
          .max(100)
          .describe("The date the form or circular names, not today unless it says so."),
      },
      annotations: READ_ONLY,
    },
    async ({ birth, on }) =>
      run(() => {
        const iso = (text: string): string => {
          const date = readDate(text);
          if (!date)
            throw new RangeError(`Cannot read the date "${text}". Write it like 12/03/1999`);
          return date;
        };
        return ageOn(iso(birth), iso(on));
      }),
  );

  server.registerTool(
    "bd_upazila",
    {
      title: "Upazilas of Bangladesh",
      description:
        "Look up an upazila by its English, Bangla or old name, or list those of a district. Several districts have an upazila of the same name, so there can be more than one result. City thanas are not included.",
      inputSchema: {
        name: z.string().max(100).optional().describe("Upazila name."),
        district: z.string().max(100).optional().describe("District, in any known spelling."),
      },
      annotations: READ_ONLY,
    },
    async ({ name, district }) =>
      run(() => {
        if (!name && !district) throw new TypeError("Pass a name, a district, or both");
        const upazilas = name ? findUpazila(name, district) : upazilasOf(district as string);
        if (upazilas.length === 0)
          throw new RangeError(
            `No upazila matches "${name}". Pass only the district to list its upazilas`,
          );
        return { upazilas, asOf: UPAZILAS_AS_OF };
      }),
  );

  server.registerTool(
    "convert_bijoy_file",
    {
      title: "Convert a Bijoy Word, Excel or PowerPoint file",
      description:
        "Convert the Bijoy (SutonnyMJ) text in a .docx, .xlsx or .pptx file to Unicode and keep the layout. Writes a new file beside it and never changes or replaces the original. Works only inside the folder the user allowed. Beta: tell the user to compare the words in check with the original.",
      inputSchema: {
        path: z
          .string()
          .max(1000)
          .describe("The file, from the allowed folder, for example letters/2009.docx."),
      },
      annotations: { ...READ_ONLY, readOnlyHint: false, idempotentHint: false },
    },
    async ({ path }) => {
      try {
        return ok(await convertBijoyFile(files as string, path));
      } catch (err) {
        return failed(err);
      }
    },
  );

  return server;
}
