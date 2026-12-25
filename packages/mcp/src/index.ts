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
import pkg from "../package.json" with { type: "json" };

export const VERSION: string = pkg.version;

const READ_ONLY = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
} as const;

const json = (v: unknown) => JSON.stringify(v, null, 2);

const numeric = z
  .union([z.number(), z.string()])
  .describe(
    'A number, or a numeric string. Strings may use Bangla digits and commas, e.g. "১,২৫,০০০". Use a string for very large or exact decimal values.',
  );

type ToolResult = { content: { type: "text"; text: string }[]; isError?: boolean };

function ok(text: string): ToolResult {
  return { content: [{ type: "text", text }] };
}

function run(fn: () => string): ToolResult {
  try {
    return ok(fn());
  } catch (err) {
    return { content: [{ type: "text", text: `Error: ${(err as Error).message}` }], isError: true };
  }
}

/** 500 names against 500. */
const MAX_NAME_PAIRS = 250_000;

/** Every tool is in one group. Loading only the groups you need keeps the tool list short. */
export const GROUPS = {
  money: ["to_words", "to_taka", "from_words", "verify_amount", "parse_amount", "format_lakh"],
  numbers: ["compact_number", "to_ordinal", "convert_digits"],
  names: ["match_names", "find_same_names"],
  sms: ["sms_info", "optimize_sms"],
  bijoy: ["bijoy_to_unicode", "unicode_to_bijoy", "repair_bangla_text"],
  text: ["clean_text", "check_bangla", "normalize_bangla", "bangla_search_key", "sort_bangla"],
  speech: ["read_spoken_bangla", "write_for_speech"],
  roman: ["banglish_to_bangla", "romanize_bangla", "bangla_slug"],
  dates: ["bangla_date", "from_bangla_date", "format_bangla_datetime", "relative_time"],
  ids: ["bd_phone", "validate_bd_id", "bd_district"],
  units: ["convert_land", "convert_gold", "convert_weight", "gold_price"],
} as const satisfies Record<string, readonly string[]>;

function wantedTools(only: readonly string[]): Set<string> {
  const groups: Record<string, readonly string[]> = GROUPS;
  const all = Object.values(groups).flat();
  return new Set(
    only.flatMap((name) => {
      if (Object.hasOwn(groups, name)) return groups[name]!;
      if (all.includes(name)) return [name];
      throw new Error(
        `Unknown group or tool "${name}". Groups: ${Object.keys(groups).join(", ")}.`,
      );
    }),
  );
}

export interface ServerOptions {
  /** Load only these groups or tools, for example ["names", "sms", "to_taka"]. Default: all. */
  only?: readonly string[];
}

/** Build the bangla-kit MCP server with one tool per core function. */
export function createServer({ only }: ServerOptions = {}): McpServer {
  const server = new McpServer({ name: "bangla-kit", version: VERSION });
  if (only) {
    const wanted = wantedTools(only);
    const register = server.registerTool.bind(server) as (...args: unknown[]) => RegisteredTool;
    server.registerTool = ((name: string, ...rest: unknown[]) => {
      const tool = register(name, ...rest);
      if (!wanted.has(name)) tool.remove();
      return tool;
    }) as typeof server.registerTool;
  }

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
        text: z.string().describe("Text containing digits."),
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
        text: z.string().describe("Text to clean."),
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
    async ({ date }) => run(() => JSON.stringify(toBanglaDate(date ?? new Date()), null, 2)),
  );

  server.registerTool(
    "from_words",
    {
      title: "Bangla words to number",
      description:
        "Read Bangla number words back into a number, e.g. from a cheque, form or transcript. Accepts common spelling variants, লাখ or লক্ষ, একশো or এক শত, negatives and দশমিক decimals. Returns the exact value as a string.",
      inputSchema: {
        text: z.string().describe("Bangla number words, e.g. বারো লক্ষ পঞ্চাশ হাজার."),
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
      inputSchema: { number: z.string().describe("The phone number as written.") },
      annotations: READ_ONLY,
    },
    async ({ number }) => {
      try {
        const info = parsePhone(number);
        return ok(
          json({
            valid: true,
            ...info,
            display: formatPhone(number),
            displayInternational: formatPhone(number, { style: "international" }),
            displayBangla: formatPhone(number, { digits: "bn" }),
          }),
        );
      } catch (err) {
        return ok(json({ valid: false, reason: (err as Error).message }));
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
        result = nid ? { valid: true, ...nid } : { valid: false };
      } else if (kind === "tin") result = { valid: isValidTin(value) };
      else if (kind === "bin") result = { valid: isValidBin(value) };
      else if (kind === "postcode") result = { valid: isValidPostcode(value) };
      else result = { valid: isValidWalletNumber(value, kind) };
      return ok(json({ kind, ...result, note: "Format check only." }));
    },
  );

  server.registerTool(
    "bd_district",
    {
      title: "Bangladesh districts and divisions",
      description:
        "Look up a district of Bangladesh by English name, Bangla name or old spelling (Comilla, Bogra, Jessore, কুমিল্লা) and get its official English name, Bangla name and division. Or pass a division to list its districts. Pass nothing to list all 8 divisions.",
      inputSchema: {
        district: z.string().optional().describe("District name to look up."),
        division: z.string().optional().describe("Division whose districts to list."),
      },
      annotations: READ_ONLY,
    },
    async ({ district, division }) =>
      run(() => {
        if (district) {
          const found = findDistrict(district);
          if (!found) throw new RangeError(`No district matches "${district}"`);
          return json(found);
        }
        if (division) return json(districtsOf(division));
        return json(DIVISIONS);
      }),
  );

  server.registerTool(
    "from_bangla_date",
    {
      title: "Bangla calendar date to Gregorian",
      description:
        "Convert a Bangladesh national calendar date (Bangabda, 2019 revision) to Gregorian. Pass text like ২২ কার্তিক ১৪৩৩, or year, month (1 = বৈশাখ) and day. Returns JSON with the ISO date, weekday and the date written in Bangla.",
      inputSchema: {
        text: z.string().optional().describe("e.g. ১ বৈশাখ ১৪৩৩ or ২২ কার্তিক ১৪৩৩ বঙ্গাব্দ."),
        year: z.number().int().optional().describe("Bangabda year, with month and day."),
        month: z.number().int().optional().describe("1 (বৈশাখ) to 12 (চৈত্র)."),
        day: z.number().int().optional(),
      },
      annotations: READ_ONLY,
    },
    async ({ text, year, month, day }) =>
      run(() => {
        if (text) return json(fromBanglaDate(text));
        if (year === undefined || month === undefined || day === undefined) {
          throw new TypeError("Pass text, or year, month and day");
        }
        return json(fromBanglaDate({ year, month, day }));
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
        datetime: z.string().describe("ISO date-time, e.g. 2026-12-14T10:30:00+06:00."),
        base: z.string().optional().describe("Compare with this instead of now."),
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
      inputSchema: { text: z.string().describe("The amount as written.") },
      annotations: READ_ONLY,
    },
    async ({ text }) => run(() => parseAmount(text).value),
  );

  server.registerTool(
    "check_bangla",
    {
      title: "Find hidden problems in Bangla text",
      description:
        "Find hidden problems in Bangla text that break search, sorting and rendering: invisible characters, misplaced ZWJ/ZWNJ, vowel signs in the wrong order (from PDFs), mixed nukta forms (ড় vs ড়), old khanda-ta, mixed digits. Returns JSON with positions, severity and suggested fixes.",
      inputSchema: { text: z.string().describe("The Bangla text to check.") },
      annotations: READ_ONLY,
    },
    async ({ text }) => run(() => json(checkBangla(text))),
  );

  server.registerTool(
    "normalize_bangla",
    {
      title: "Repair Bangla text",
      description:
        "Repair Bangla text: remove invisible characters, put vowel signs after their consonant, fix doubled signs, write ৎ properly, turn a pipe into the dari (।) and apply Unicode NFC. Safe to run twice. Optionally convert digits.",
      inputSchema: {
        text: z.string().describe("The text to repair."),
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
        text: z.string(),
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
        items: z.array(z.string()).max(1000).describe("Up to 1000 strings to sort."),
      },
      annotations: READ_ONLY,
    },
    async ({ items }) => run(() => json([...items].sort(compareBangla))),
  );

  server.registerTool(
    "sms_info",
    {
      title: "Count SMS segments and cost",
      description:
        "Count SMS segments and cost for a message: GSM-7 (160 per SMS, 153 when split) vs UCS-2 (70 per SMS, 67 when split; all Bangla text), emoji as 2 units, and which characters forced Unicode. Use before sending bulk or OTP SMS in Bangladesh. Gateways differ, so treat the result as the standard 3GPP count.",
      inputSchema: {
        text: z.string().describe("The message."),
        costPerSegment: numeric
          .optional()
          .describe("Price of one segment in taka, to get the total cost."),
        recipients: z.number().int().min(1).optional().describe("Number of recipients. Default 1."),
        encoding: z.enum(["auto", "gsm7", "ucs2"]).optional().describe("Default auto."),
      },
      annotations: READ_ONLY,
    },
    async ({ text, costPerSegment, recipients, encoding }) =>
      run(() => json(smsInfo(text, { costPerSegment, recipients, encoding }))),
  );

  server.registerTool(
    "optimize_sms",
    {
      title: "Make an SMS cheaper",
      description:
        "Rewrite an SMS so that it needs fewer segments, without changing its words: curly quotes, long dashes and ৳ (which cut an English message from 160 characters to 70) are replaced, and hidden characters and extra spaces are removed. The text only changes when that saves money. Returns the counts before and after, every change, and how many units to cut by hand for the next saving.",
      inputSchema: {
        text: z.string().describe("The message."),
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
        return json(optimizeSms(text, { costPerSegment: prices, recipients }));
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
    async ({ a, b }) => run(() => json(matchNames(a, b))),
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
        return json({
          total: pairs.length,
          pairs: pairs.slice(0, limit ?? 100).map(({ a, b, match }) => ({
            a,
            b,
            nameA: names[a],
            nameB: (other ?? names)[b],
            score: match.score,
            verdict: match.verdict,
          })),
        });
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
        to: z.string().describe("Unit to convert to."),
        profile: z
          .enum(["standard", "decimal33", "chattogram"])
          .optional()
          .describe("Default standard."),
        fractionDigits: z.number().int().min(0).max(12).optional().describe("Default 4."),
      },
      annotations: READ_ONLY,
    },
    async ({ value, from, to, profile, fractionDigits }) =>
      run(() => json({ ...convertLand(value, from, to, { profile, fractionDigits }) })),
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
        to: z.string().describe("Unit to convert to."),
        profile: z.enum(["bajus", "tola"]).optional().describe("Default bajus."),
        fractionDigits: z.number().int().min(0).max(12).optional().describe("Default 4."),
      },
      annotations: READ_ONLY,
    },
    async ({ value, from, to, profile, fractionDigits }) =>
      run(() => json({ ...convertGold(value, from, to, { profile, fractionDigits }) })),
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
        to: z.string().describe("Unit to convert to."),
        profile: z.enum(["standard", "market"]).optional().describe("Default standard."),
        fractionDigits: z.number().int().min(0).max(12).optional().describe("Default 4."),
      },
      annotations: READ_ONLY,
    },
    async ({ value, from, to, profile, fractionDigits }) =>
      run(() => json({ ...convertWeight(value, from, to, { profile, fractionDigits }) })),
  );

  server.registerTool(
    "gold_price",
    {
      title: "Price a piece of gold",
      description:
        "Price gold jewellery from its weight: metal price, making charge (মজুরি) and VAT, all exact to the paisa. You must supply the price per ভরি; there is no default price and no default VAT, so ask the user for the current rate rather than guessing.",
      inputSchema: {
        weight: z.string().describe('Weight with units, e.g. "১ ভরি ৮ আনা".'),
        pricePerVori: numeric.describe("Price of one ভরি in taka."),
        makingChargePercent: numeric.optional().describe("Making charge percent. Default 0."),
        vatPercent: numeric.optional().describe("VAT percent. Default 0."),
        profile: z.enum(["bajus", "tola"]).optional().describe("Default bajus."),
      },
      annotations: READ_ONLY,
    },
    async ({ weight, ...opts }) => run(() => json(goldPrice(weight, opts))),
  );

  server.registerTool(
    "romanize_bangla",
    {
      title: "Write Bangla in Latin letters",
      description:
        "Romanise Bangla text. scheme simple (default) is a readable Bangladeshi ASCII spelling with official district and division names; it is heuristic, not pronunciation-perfect. scheme iso is a strict transliteration based on ISO 15919 that keeps every inherent vowel.",
      inputSchema: {
        text: z.string().describe("Bangla text."),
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
    async ({ text, today }) => run(() => json(fromSpeech(text, { today }))),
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
        'Turn Bangla typed in English letters (Banglish) into Bangla script: "taka kete nise keno" becomes টাকা কেটে নিছে কেন. Works from a word list, so the same text always gives the same answer. Returns { text, check }: check lists the words it was not sure of, with other words each could be. Pick by the meaning of the sentence. English sentences, links and codes are left as they are.',
      inputSchema: {
        text: z.string().max(20_000).describe("The Banglish text."),
        words: z
          .record(z.string(), z.string())
          .optional()
          .describe('Names and products to write your way, e.g. { "robi": "রবি" }.'),
        english: z
          .enum(["bangla", "keep"])
          .optional()
          .describe("bangla (default) writes balance as ব্যালেন্স. keep leaves it in English."),
      },
      annotations: READ_ONLY,
    },
    async ({ text, words, english }) =>
      run(() => {
        const r = banglishToBangla(text, { words, english });
        const check = r.words
          .filter((w) => !w.sure)
          .map(({ input, output, others }) => ({ input, output, others }));
        return json({ text: r.text, check });
      }),
  );

  server.registerTool(
    "bangla_slug",
    {
      title: "Make a URL slug",
      description:
        'Make a URL-safe slug from Bangla or mixed text: "আমার সোনার বাংলা" becomes amar-sonar-bangla. With keepBangla the Bangla letters are kept for Unicode URLs. Pass existing slugs to get a free one (-2, -3 ...). Fails when the text has no letters or digits.',
      inputSchema: {
        text: z.string().describe("Title or any text."),
        maxLength: z.number().int().min(1).max(500).optional().describe("Default 80."),
        keepBangla: z.boolean().optional().describe("Keep Bangla letters. Default false."),
        existing: z.array(z.string()).optional().describe("Slugs already taken."),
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
        text: z.string().describe("Bijoy text."),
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
        text: z.string().describe("Unicode Bangla."),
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
        text: z.string().describe("The pasted text."),
        mode: z.enum(["auto", "bijoy", "visual-order"]).optional().describe("Default auto."),
      },
      annotations: READ_ONLY,
    },
    async ({ text, mode }) => run(() => json(repairBanglaText(text, { mode }))),
  );

  server.registerTool(
    "verify_amount",
    {
      title: "Verify Bangla amount words against a figure",
      description:
        "Check that the Bangla words for an amount match the figure. Strips ৳, Tk, BDT, টাকা, /= and /-, accepts Bangla or English digits, and compares exact poisha. Returns JSON with status match, mismatch or unreadable, both values and the expected words.",
      inputSchema: {
        figure: z.string().describe("The amount as a figure, for example ৳1,250.50."),
        words: z.string().describe("The amount in Bangla words, exactly as written."),
      },
      annotations: READ_ONLY,
    },
    async ({ figure, words }) => run(() => json(verifyAmount(figure, words))),
  );

  return server;
}
