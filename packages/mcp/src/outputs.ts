import { z } from "zod";

/**
 * What each tool returns, so that a program can use the answer without reading text. A tool that
 * writes one text returns it as `result`.
 */
const s = z.string();
const n = z.number();
const int = z.number().int();
const b = z.boolean();
const o = z.looseObject;

const result = { result: s };
const measure = {
  value: s.describe("Exact decimal."),
  number: n,
  unit: s,
  unitBn: s,
  text: s,
  profile: s.describe("Which regional sizes were used."),
  verified: b.describe("False when the size has no official source."),
};
const sms = o({
  encoding: z.enum(["GSM-7", "UCS-2"]),
  characters: int,
  units: int,
  segments: int.describe("What the operator charges for."),
  perSegment: int,
  remaining: int,
  nonGsmChars: z.array(s),
  cost: s.optional(),
});
const change = o({ code: s, from: s, to: s, count: int });
const figure = o({ text: s, value: s, kind: s });
const district = o({ en: s, bn: s, division: s, aliases: z.array(s) });
const upazila = o({ en: s, bn: s, district: s, aliases: z.array(s) });

export const OUTPUTS: Record<string, z.ZodRawShape> = {
  to_words: result,
  to_taka: result,
  from_words: result,
  parse_amount: result,
  format_lakh: result,
  verify_amount: {
    status: z.enum(["match", "mismatch", "unreadable"]),
    figureValue: s.optional(),
    wordsValue: s.optional(),
    expectedWords: s.optional(),
    reason: s.optional(),
  },
  compact_number: result,
  to_ordinal: result,
  convert_digits: result,
  match_names: {
    score: n.describe("0 to 100. It ranks pairs and is not a probability."),
    verdict: z.enum(["match", "review", "different"]),
    reasons: z.array(o({ code: s })),
  },
  find_same_names: {
    total: int.describe("All pairs found. `pairs` can be shorter."),
    pairs: z.array(o({ a: int, b: int, nameA: s, nameB: s, score: n, verdict: s })),
  },
  sms_info: sms.shape,
  optimize_sms: {
    before: sms,
    text: s.describe("The message to send."),
    after: sms,
    changes: z.array(change),
    savedSegments: int,
    unitsToNextSaving: int,
    blockers: z.array(s),
  },
  check_sms_campaign: {
    counts: o({ total: int, send: int, wrong: int, repeat: int, empty: int }),
    sameNumber: int,
    segments: o({ before: int, after: int }),
    cost: o({ before: s, after: s, saved: s, savedPercent: s }).describe("Taka."),
    operators: z.record(s, int),
    groups: z.array(o({ pattern: s, count: int, exampleAfter: s, saved: s })),
    problems: z
      .array(o({ row: int, status: s, reason: s.optional(), sameAsRow: int.optional() }))
      .describe("Rows not to send, from 0. At most 100."),
  },
  bijoy_to_unicode: result,
  unicode_to_bijoy: result,
  repair_bangla_text: { text: s, mode: s, changed: b },
  convert_bijoy_file: {
    saved: s.describe("The new file."),
    kind: s,
    words: int.describe("Words that changed. 0 means the file had no Bijoy text."),
    fonts: z.array(s),
    check: z.array(s).describe("Words that a person should compare with the original."),
    notes: z.array(s),
    preview: s,
  },
  clean_text: result,
  check_bangla: {
    ok: b,
    total: int,
    issues: z.array(
      o({ code: s, severity: s, index: int, length: int, text: s, message: s, fix: s.optional() }),
    ),
    stats: o({}),
  },
  normalize_bangla: result,
  bangla_search_key: result,
  sort_bangla: { items: z.array(s) },
  read_spoken_bangla: {
    text: s,
    values: z.array(
      o({
        kind: s,
        said: s,
        value: s,
        to: s.optional(),
        sure: b.describe("When false, ask the person."),
        others: z.array(s),
      }),
    ),
  },
  write_for_speech: result,
  banglish_to_bangla: {
    text: s,
    check: z.array(o({ input: s, output: s, others: z.array(s) })),
  },
  romanize_bangla: result,
  bangla_slug: result,
  bangla_date: {
    year: int,
    month: int,
    day: int,
    monthName: s,
    season: s,
    weekday: s,
    gregorian: s,
    formatted: s,
  },
  from_bangla_date: { year: int, month: int, day: int, iso: s, weekday: s, formatted: s },
  format_bangla_datetime: result,
  relative_time: result,
  exact_age: { years: int, months: int, days: int },
  bd_phone: {
    valid: b,
    reason: s.optional(),
    national: s.optional(),
    e164: s.optional(),
    prefix: s.optional(),
    operator: s.optional().describe("From the prefix. The number may have moved."),
    display: s.optional(),
    displayInternational: s.optional(),
    displayBangla: s.optional(),
  },
  validate_bd_id: {
    kind: s,
    valid: b.describe("The format is right. It does not say that the number is registered."),
    digits: s.optional(),
    nidKind: s.optional(),
    birthYear: int.optional(),
    note: s,
  },
  bd_district: {
    district: district.optional(),
    districts: z.array(district).optional(),
    divisions: z.array(o({ en: s, bn: s, aliases: z.array(s) })).optional(),
  },
  bd_upazila: { upazilas: z.array(upazila), asOf: s.describe("When the list was last checked.") },
  compare_papers: {
    verdict: s,
    swapped: b.describe("Day and month changed places."),
    values: z.array(o({ input: s, missing: z.array(s), iso: s.optional() })),
  },
  check_answer: {
    ok: b.describe("True when every figure in the answer is in the source."),
    figures: z.array(o({ ...figure.shape, status: s, nearest: figure.optional() })),
  },
  check_exam_answers: {
    right: int,
    wrong: int,
    unsure: int.describe("A person must look at these."),
    results: z.array(o({ row: int, result: s, why: s, note: s })),
  },
  check_reaction: {
    balanced: b,
    atoms: z.array(o({ element: s, left: n, right: n })),
  },
  hide_private_details: {
    text: s,
    hidden: z.array(o({ label: s, kind: s })),
  },
  read_customer_messages: {
    counts: o({ total: int, problem: int, praise: int, unread: int, empty: int }),
    topics: z.array(
      o({ id: s, label: s, labelBn: s, count: int, percent: s, examples: z.array(s) }),
    ),
    unread: z.array(s).describe("Up to 20 messages that no topic fits. Read these yourself."),
    unreadWords: z.array(o({ word: s, count: int })),
    byMessage: z
      .array(z.array(s))
      .optional()
      .describe("The topic ids of each message, in order. Only for 200 messages or fewer."),
  },
  convert_land: measure,
  convert_gold: measure,
  convert_weight: measure,
  gold_price: { vori: s, base: s, making: s, vat: s, total: s, totalText: s },
};
