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
