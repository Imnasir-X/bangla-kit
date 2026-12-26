/** Gregorian month names in English and Bangla, as the start of the word. */
export const MONTHS: readonly string[] = [
  "jan|জানুয়ারি|জানুয়ারী",
  "feb|ফেব্রুয়ারি|ফেব্রুয়ারী",
  "mar|মার্চ",
  "apr|এপ্রিল",
  "may|মে",
  "jun|জুন",
  "jul|জুলাই",
  "aug|আগস্ট|আগষ্ট|অগাস্ট",
  "sep|সেপ্টেম্বর",
  "oct|অক্টোবর",
  "nov|নভেম্বর",
  "dec|ডিসেম্বর",
].map((m) => m.normalize("NFC"));

/** 1 to 12, or 0. */
export const monthOf = (word: string): number =>
  MONTHS.findIndex((m) => m.split("|").includes(word)) + 1;

/** The same, as people write them in a sentence: জানু., জানুয়ারির, januarir. "5 marks" is not March. */
const WRITTEN = [
  "jan(?:uar[a-z]*)?|জানু(?:য়ার[িী])?",
  "feb(?:ruar[a-z]*)?|ফেব্রু(?:য়ার[িী])?",
  "mar(?:ch[a-z]*)?|মার্চ",
  "apr(?:il[a-z]*)?|এপ্রিল",
  "may(?:er)?|মে",
  "jun(?:er?)?|জুন",
  "jul(?:y[a-z]*)?|জুলাই",
  "aug(?:ust[a-z]*)?|আগ[সষ]্ট|অগা?[সষ]্ট",
  "sep(?:t(?:ember[a-z]*)?)?|সেপ্টে(?:ম্বর)?",
  "oct(?:ober[a-z]*)?|অক্টো(?:বর)?",
  "nov(?:ember[a-z]*)?|নভে(?:ম্বর)?",
  "dec(?:ember[a-z]*)?|ডিসে(?:ম্বর)?",
].map((m) => m.normalize("NFC"));
const EACH = WRITTEN.map((m) => new RegExp(`^(?:${m})$`));

/** A month in a sentence, for a pattern. Its group is the name without the Bangla ending. */
export const MONTH_WORD =
  `(${WRITTEN.join("|")})(?:[-'’]?(?:এর|য়ের|ের|র)ই?|তেই?|য়েই?|েই?|ই|ও)?`.normalize("NFC");

/** 1 to 12, for what the group of MONTH_WORD found. */
export const writtenMonth = (word: string): number => EACH.findIndex((m) => m.test(word)) + 1;
