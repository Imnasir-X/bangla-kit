import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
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
} from "bangla-kit";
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

/** Build the bangla-kit MCP server with one tool per core function. */
export function createServer(): McpServer {
  const server = new McpServer({ name: "bangla-kit", version: VERSION });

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
      },
      annotations: READ_ONLY,
    },
    async ({ number, hundred, lakh }) => run(() => toWords(number, { hundred, lakh })),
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

  return server;
}
