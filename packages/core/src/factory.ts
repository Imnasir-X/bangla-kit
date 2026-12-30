import { toBanglaDigits, toEnglishDigits } from "./digits.js";
import { formatLakh } from "./format.js";
import { oneScript, soundGap, soundsOf } from "./internal/hearing.js";
import { Roster, type HeardName, type Worker } from "./internal/heard-names.js";
import {
  heardNumber,
  isNumberWord,
  numberGap,
  splitNumber,
  SURE,
  SURE_NUMBER,
  type Atom,
  type HeardNumber,
} from "./internal/heard-numbers.js";
import { DIALECT } from "./packs/dialect-data.js";
import * as pack from "./packs/factory.js";

export type { Worker } from "./internal/heard-names.js";

/** What a line can say. `paid` is money given to a worker with no reason said. */
export type FactoryKind =
  | "advance"
  | "wage"
  | "paid"
  | "pieces"
  | "overtime"
  | "absent"
  | "present"
  | "expense"
  | "received";

export interface FactoryNumber {
  value: number;
  /** The other end of a range: তিন চারশো is 300 to 400. */
  to?: number;
  /** The words it came from. */
  heard: string;
  /** False: ask the owner before you save it. */
  sure: boolean;
  /** Other values the same words can stand for. */
  others: number[];
  /** The words were not spelled as number words and were repaired: দের হাজার. */
  fixed: boolean;
}

export interface FactoryWorker {
  /** The id from your list. Null when nobody on the list fits. */
  id: string | null;
  name: string;
  heard: string;
  sure: boolean;
  /** Ids of the other workers it could be. */
  others: string[];
}

export interface FactoryEntry {
  kind: FactoryKind;
  worker: FactoryWorker | null;
  /** Taka. */
  amount: FactoryNumber | null;
  pieces: FactoryNumber | null;
  /** Taka for one piece: ২০০ পিস, পাঁচ টাকা করে. */
  rate: FactoryNumber | null;
  hours: FactoryNumber | null;
  /** What was bought, or what was made. */
  item: string | null;
  /** সবাই আসছে */
  everyone: boolean;
  /** Nothing in this entry has to be asked. Money still needs the owner's yes. */
  sure: boolean;
}

export interface FactoryQuestion {
  about: "worker" | "amount" | "pieces" | "hours" | "rate" | "kind" | "line";
  /** Which entry, or null when it is about the whole line. */
  entry: number | null;
  /** In Bangla, ready to show. */
  text: string;
  /** Answers to offer as buttons. `value` is a number, a worker id or a kind. */
  choices: { label: string; value: number | string }[];
}

export interface FactoryReading {
  entries: FactoryEntry[];
  questions: FactoryQuestion[];
  /** Words that are on no list. Underline them for the owner. */
  unknown: string[];
  /** True when nothing has to be asked. */
  sure: boolean;
}

export interface FactoryOptions {
  /** The workers of this factory. Names are only ever matched to these. */
  workers: readonly Worker[];
  /**
   * What is normal here, lowest and highest. Anything outside is asked about, never changed.
   * `{ advance: [200, 10000], pieces: [1, 400] }`
   */
  normal?: Partial<Record<FactoryKind | "rate", readonly [number, number]>>;
}

/** One line is one or two facts. A longer text is a whole talk, and its parts would be mixed up. */
export const LONGEST_LINE = 1000;

/** Wide on purpose. Pass your own, taken from the last few months of this factory. */
const NORMAL: Record<FactoryKind | "rate", readonly [number, number]> = {
  advance: [100, 100_000],
  wage: [100, 200_000],
  paid: [50, 100_000],
  pieces: [1, 20_000],
  overtime: [0.5, 8],
  expense: [1, 5_000_000],
  received: [50, 50_000_000],
  rate: [0.25, 1000],
  absent: [0, 0],
  present: [0, 0],
};

/** Words that stand before a plain হাজার: আজ হাজার টাকা দিলাম. */
const CALM = new Set(
  pack.words(
    "আজ আজকে আইজ আইজকা আইজগো আইজগা কাল কালকে কাইল গতকাল টাকা আরও আরো আর ওরে ওকে তারে তাকে হেরে এক",
  ),
);

const nfc = (s: string): string => s.normalize("NFC");
/** A verb is known by its shape or from the list of dialect forms. */
interface Verb {
  test(word: string): boolean;
}
const verbOf = (shape: string, words = ""): Verb => {
  const re = new RegExp(nfc(shape));
  const listed = new Set(words && pack.words(words));
  return { test: (w) => listed.has(w) || re.test(w) };
};
const setOf = (...lists: string[]): Set<string> => new Set(lists.flatMap(pack.words));

const TAKA = setOf(pack.TAKA, DIALECT.taka);
const PIECES = setOf(pack.PIECES, DIALECT.pieces);
const PACKS = new Map(pack.PACKS.flatMap(([w, n]) => pack.words(w).map((x) => [x, n] as const)));
const HOURS = setOf(pack.HOURS, DIALECT.hours);
const NOT_AMOUNTS = setOf(pack.NOT_AMOUNTS, DIALECT.skip);
const UNIT_CASE = new RegExp(nfc("(?:রও|ের|র|য়|ও|ই|তে|ে)$"));
const COUNTERS = setOf(pack.COUNTERS, "জন ডো খানি য়ান ইয়ান গুলা");
const ADVANCE = setOf(pack.ADVANCE, DIALECT.advance);
const OVERTIME = setOf(pack.OVERTIME, DIALECT.overtime);
const CUSTOMERS = setOf(pack.CUSTOMERS, DIALECT.customer);
const HIRED = setOf(pack.HIRED);
const TITLES = setOf(pack.TITLES, DIALECT.person);
const COSTS = setOf(pack.COSTS, DIALECT.cost);
const GOODS = setOf(pack.GOODS, DIALECT.goods);
const EVERYONE = setOf(pack.EVERYONE, DIALECT.everyone);
const EXCEPT = setOf(pack.EXCEPT, DIALECT.except);
const FLOOR = setOf(pack.FLOOR, DIALECT.floor);
const EACH = setOf(pack.EACH, DIALECT.each);
const RATE = setOf(pack.RATE, DIALECT.rate);
const WAGE = new Set([...setOf(pack.WAGE, DIALECT.wage)].filter((w) => !RATE.has(w)));
const ABOUT = setOf(pack.ABOUT, DIALECT.about);
const UNSURE = setOf(pack.UNSURE);
const AND = setOf(pack.AND, DIALECT.and);
/** চা ছিল is a misheard চাইছিল. */
const NOT_YET = setOf(pack.NOT_YET, DIALECT.notyet);
const BACK = setOf(pack.BACK);
const ABSENT = setOf(pack.ABSENT, DIALECT.absent);
const PRESENT = setOf(pack.PRESENT, DIALECT.present);
const NOT = setOf(pack.NOT, DIALECT.not);
const AT_WORK = setOf(pack.AT_WORK);
const EVERYDAY = setOf(pack.EVERYDAY, DIALECT.plain);
const DEDUCT = setOf(DIALECT.deduct);
const NOT_GIVEN = setOf(DIALECT.notgiven);
/** করছে, বানাইছে, গইজ্জে, হরছে: work was done. */
const WORK = verbOf(
  "^(?:কর|কইর|কই|গর|গইর|গই|হর|খর|বানা|বানি|কাট|কাড|কেট|সেলা|সিলা|শিলা|লাগা|লাগি|নাগা|নামা|নামি|জুড়|জোড়|উঠা|তুল|শেষ|ভাঁজ|ভাজ|হই|অই|হয়ে|দি|দে|বসা|বসি|ফালা|হালা|ফেল|ফেলা)\\S*(?:ছে|সে|চে|ছি|সি|চি|ছেন|ছইন|জ্জে|চ্ছে|গ্যে|গে|ল|লো|লাম|নু|য়ে|জ্যে|ট্টে|ছুইন)$|^শেষ$|^শ্যাষ$",
  DIALECT.made,
);
const OR = setOf("না নাকি বা অথবা কিংবা");

/** দিছি, দিলাম, দেছি, দিনু, দিয়ি: the owner gave. */
const I_GAVE = verbOf(
  "^(?:দি|দে)(?:ছি|সি|চি|লাম|নু|ছু|ছুং|য়েছি|য়ি|য়্যি|লাইছি|ছিলাম|লুম|ইছি|য়েছিলাম|ছোং|য়ালছি|য়ালাইছি|য়েদিছি)$",
  DIALECT.gave1,
);
/** দিছে, দিয়েছে, দিল: someone else gave. */
const THEY_GAVE = verbOf(
  "^(?:দি|দে)(?:ছে|সে|চে|য়েছে|ল|লো|ছেন|ছইন|লাইছে|ছুইন|ইছে|য়েছেন)$",
  DIALECT.gave3,
);
const GIVE = verbOf(
  "^(?:দি|দে|দ্যা)(?:ছ|স|চ|ল|য়|নু|তে|ও|ব|মু)|^দেওন$|^দাও$|^দি$",
  `${DIALECT.gave1} ${DIALECT.gave3}`,
);
const TAKE = verbOf(
  "^(?:নি|নে|লই|লয়|লি|লাই)(?:ছ|স|চ|ল|য়|ত|য়্য)|^(?:পেল|পেয়েছে|পাইছে|পাইলো|পাইল|নিল|নিলো|লইছুইন)$",
  DIALECT.took,
);
/** পাইছি, পেলাম, পাইনু, ফাইয়ি: money came to the owner. */
const I_GOT = verbOf(
  "^(?:পাই|ফাই|হাই|পে)(?:ছি|লাম|নু|ছু|য়ি|সি|চি|য়েছি|য়্যি|লুম)$|^(?:পেয়েছি|পেলাম|ঢুকছে|ঢুকেছে)$",
  DIALECT.got,
);
const BUY = verbOf(
  "^(?:কিন|কেন|কিই|আন|আইন)(?!ে$)|^(?:খরচ|খরচা|খরছ|মেরামত|সারা|সারাই|বদলা|পাল্টা)",
  DIALECT.bought,
);
const CAME = verbOf(
  "^(?:এসে|আসি|আস|আইসি|আইস|আই|আচ|আইচ)(?:ছে|সে|চে|ছেন|সেন|ছইন|সইন|ছুইন|ছিল|ছিলো|ছৈন|স্যে|সছে|চ্চে|লো|ল|ছাল|ছিলেন)$|^আইসে$|^আইস্যে$",
  `${DIALECT.came} আসাছে আসাচে আসিছে আইছৌইন আইসেছে আইসিছে`,
);
/** বেইচ্চা, বিক্রি: the money came from a sale. */
const SPENT = verbOf(
  "^(?:গেল|গেছে|গ্যাছে|গেইছে|লাগল|লাগলো|লাগছে|নাগছে|নাগিল|লেগেছে|লাগিছে|নাগিছে)$",
);
const SOLD = verbOf("^(?:বেচ|বেইচ|বিক্রি|বিক্কিরি|বিকরি)");
/** দেই নাই, নেয় নাই, করে নাই: a present form is a denial only with the না after it. */
const STILL = verbOf(
  "^(?:দেই|দেয়|দিই|দিতে|নেই|নেয়|নিতে|পাই|পায়|করে|করি|পারে|পারি|হয়|কিনি|কেনে)$",
);
const DENIED = verbOf("^(?:দেই|দেয়|দিই|নেয়|নিই|পাই|পায়|করে|করি|পারে|হয়|কিনি)(?:নি|নাই)$");
/** Only with a না: আসে নাই, আয় নায়, আহে নাই. */
const COME = verbOf(
  "^(?:আসেও|আহেও|আয়েও|আসে|আসেন|আহে|আহেন|আয়|আয়ে|আইয়ে|আইয়্যে|আই|আসি|আইসো|আইস্যে|আসতে|আইতে|আইবো|আসবে|আসলো|আইলো)$",
);
const NOT_CAME = verbOf(
  "^(?:আসে|আসেন|আহে|আসি|আসেন|আইছে|আইসে|আইছইন|আয়|আইয়ে|আইয়্যে|আই|এসে|আয়ে)(?:নি|নাই|না|নো|নায়|নাইক্কা)$|^ন(?:আইয়ে|আইস্যে|আয়|আইয়্যে)$",
  `${DIALECT.notcame} আইসেনি আইসেনাই`,
);
const UNCLEAR_CAME = verbOf("^(?:আইয়েন|আয়েন)$");

type Tag =
  | "taka" | "pieces" | "hours" | "advance" | "wage" | "overtime" | "customer" | "hired" | "title" | "cost"
  | "goods" | "deduct" | "everyone" | "except" | "floor" | "each" | "rate" | "about" | "and" | "notyet" | "back" | "plain"; // prettier-ignore

const TAGS: readonly (readonly [Tag, Set<string>])[] = [
  ["taka", TAKA],
  ["pieces", PIECES],
  ["hours", HOURS],
  ["overtime", OVERTIME],
  ["advance", ADVANCE],
  ["wage", WAGE],
  ["customer", CUSTOMERS],
  ["hired", HIRED],
  ["cost", COSTS],
  ["goods", GOODS],
  ["deduct", DEDUCT],
  ["floor", FLOOR],
  ["everyone", EVERYONE],
  ["except", EXCEPT],
  ["each", EACH],
  ["rate", RATE],
  ["about", ABOUT],
  ["and", AND],
  ["notyet", NOT_YET],
  ["back", BACK],
  ["title", TITLES],
];
const PLAIN = [NOT_AMOUNTS, ABSENT, PRESENT, NOT, NOT_GIVEN, AT_WORK, EVERYDAY, UNSURE, OR];
const VERBS = [WORK, GIVE, TAKE, I_GOT, CAME, NOT_CAME, COME, BUY, SOLD];
const CASE = pack.words(
  "গুলারে গুলোরে গুলা গুলো দের রারে ের রে কে তে োত টাও টার টা ডা খান র ে য় ো ত ও ই ক",
);

/** What a word is, from the word lists. Undefined for a word that nobody has listed. */
const known = new Map<string, readonly Tag[]>();
function tagsOf(text: string): readonly Tag[] {
  const had = known.get(text);
  if (had) return had;
  if (isNumberWord(text)) return [];
  const look = (w: string): Tag[] => TAGS.filter(([, s]) => s.has(w)).map(([t]) => t);
  let tags = look(text);
  if (!tags.length && /.(?:ভাড়া|ভারা)$/.test(text)) tags = ["cost"];
  if (!tags.length && (PLAIN.some((s) => s.has(text)) || VERBS.some((v) => v.test(text))))
    tags = ["plain"];
  if (!tags.length)
    for (const e of CASE) {
      const stem = text.slice(0, -e.length);
      if (!text.endsWith(e) || stem.length < 3) continue;
      tags = look(stem).filter(
        (t) => t !== "taka" && t !== "pieces" && t !== "hours" && t !== "and" && t !== "each",
      );
      if (!tags.length && EVERYDAY.has(stem) && stem.length > 3) tags = ["plain"];
      if (tags.length) break;
    }
  if (!tags.length && soundsOf(text).length > 3 && !isNumberWord(text)) {
    // এডভান, মজুরী, ওবার টাইম: a pay word that lost a letter.
    const sounds = soundsOf(text);
    for (const [tag, set] of TAGS.slice(3, 7))
      for (const w of set)
        if (!tags.length && w.length > 3 && soundGap(sounds, soundsOf(w), 0.4) <= 0.4) tags = [tag];
  }
  if (known.size > 5000) known.clear();
  known.set(text, tags);
  return tags;
}
const isPlain = (a: { text: string }): boolean => tagsOf(a.text).length > 0;

const STARTS = pack.words("সাড়ে সাড় হাজার আড়াই পৌনে").map(soundsOf);
function endsLikeNumber(word: string): boolean {
  const s = soundsOf(word);
  return (
    s.length > 4 &&
    STARTS.some((t) =>
      [0, 1, 2].some(
        (k) =>
          soundGap(s.slice(-t.length - k), t, 0.5) <= 0.5 ||
          (k > 0 && soundGap(s.slice(-t.length - k, -k), t, 0.5) <= 0.5),
      ),
    )
  );
}

const CLOCK = /^(?:টায়|ডায়|টাত|ডাত)$/;
const DAYTIME = /^(?:রাত|রাইত|সকাল|বিয়ান|বিকাল|বিকেল|বিহাল|দুপুর|সন্ধ্যা|বেলা|ভোর)/;
/** না না, থুক্কু, ভুল বলেছি: what came before is taken back. */
const OOPS =
  /^(?:না|নানা|ভুল|সরি|থুক্কু|ধুর|ধুরু|বলছি|বলেছি|বললাম|কইছি|কইলাম|হইছে|হইলো|হলো|হয়েছে|আরে|আহা)$/;
const COUNT_TAILS = pack.words(
  "টায় ডায় টার ডার জন টা টি ডা ডি ডে ডো খান খানা খানি হান জনরে জনকে গা গো গু গুয়া গুলা য়ান ইয়ান টারে",
);
const plainSounds = new Set<string>();
const soundsLikePlain = (sounds: string): boolean => {
  if (!plainSounds.size) for (const w of [...EVERYDAY, ...TITLES]) plainSounds.add(soundsOf(w));
  if (plainSounds.has(sounds)) return true;
  for (const s of plainSounds)
    if (Math.abs(s.length - sounds.length) < 2 && soundGap(s, sounds, 0.2) <= 0.2) return true;
  return false;
};
const unitTails = [...TAKA, ...PIECES, ...COUNT_TAILS, "ঘণ্টা", "ঘন্টা"].sort(
  (a, b) => b.length - a.length,
);

/** The line in pieces: words, digits, and a unit or শো that is glued to a number. */
function atomsOf(line: string): Atom[] {
  const out: Atom[] = [];
  let end = 0;
  for (const m of line.matchAll(
    /\d+(?:,\d+)*(?:\.\d+)?|৳|[a-z]+|[\u0980-\u09E3\u09F0-\u09F1\u09FC-\u09FE]+/g,
  )) {
    const between = line.slice(end, m.index);
    const push = (text: string, from: number, glued: boolean): void => {
      out.push({
        text,
        sounds: soundsOf(text),
        from,
        to: from + text.length,
        glued,
        stop: !glued && /[,;।|.!?\n]/.test(between),
      });
    };
    const cut = (text: string, from: number, glued: boolean): void => {
      if (!tagsOf(text).length && !isNumberWord(text)) {
        for (const t of unitTails) {
          const head = text.slice(0, -t.length);
          if (!text.endsWith(t) || head.length < 2) continue;
          // পনচান্নডা: a number that is only counted can be bent a little more.
          if (
            isNumberWord(head) ||
            head === "আধা" ||
            splitNumber(head) ||
            (head.length > 3 && numberGap(head) <= 0.4)
          ) {
            cut(head, from, glued);
            push(t, from + head.length, true);
            return;
          }
        }
        const two = splitNumber(text);
        if (two) {
          cut(two[0], from, glued);
          push(two[1], from + two[0].length, true);
          return;
        }
      }
      push(text, from, glued);
    };
    cut(m[0], m.index, m.index === end && end > 0);
    end = m.index + m[0].length;
  }
  return out;
}

interface Person {
  at: number;
  end: number;
  ids: string[];
  heard: string;
  sure: boolean;
  receiver: boolean;
  owner: boolean;
}
interface Num extends HeardNumber {
  at: number;
  /** Where its unit ends. */
  till: number;
  role: "money" | "pieces" | "hours" | "count" | "none" | "skip";
  each: boolean;
  rate: boolean;
  doubt: boolean;
  /** 12 for a dozen. */
  times: number;
  to?: number;
  said: string;
}
type Attendance = { at: number; came: boolean; sure: boolean };

const two = (n: number): string => toBanglaDigits(formatLakh(String(n)));

/**
 * Read what a factory owner said, from the text of any speech recogniser: who, how much, how many.
 *
 * Pass the workers of the factory. Give one text, or several: the best guesses of one recogniser, or
 * the texts of two. Where they differ, the owner is asked.
 *
 * @example
 * const r = readFactory("শেফালিরে দের হাজার টাকা এডভান্স দিছি", { workers });
 * r.entries[0]; // { kind: "advance", worker: { id: "w5" }, amount: { value: 1500, fixed: true }, ... }
 * r.questions; // [] or what to ask the owner before saving
 */
export function readFactory(
  heard: string | readonly string[],
  options: FactoryOptions,
): FactoryReading {
  const texts = typeof heard === "string" ? [heard] : heard;
  if (!texts.length || texts.some((t) => typeof t !== "string"))
    throw new TypeError("readFactory expects a string or a list of strings");
  if (texts.some((t) => t.length > LONGEST_LINE))
    throw new RangeError(`Give one spoken line at a time, up to ${LONGEST_LINE} characters`);
  if (!Array.isArray(options?.workers))
    throw new TypeError(
      "readFactory needs the workers of the factory: { workers: [{ id, name }] }",
    );
  const roster = rosterOf(options.workers);
  const all = texts.map((t) => new Line(t, roster, options).read());
  return ask(all.length > 1 ? agree(all) : (all[0] as Draft), roster);
}

const rosters = new WeakMap<readonly Worker[], Roster>();
function rosterOf(workers: readonly Worker[]): Roster {
  let r = rosters.get(workers);
  if (!r) rosters.set(workers, (r = new Roster(workers)));
  return r;
}

type DraftEntry = Omit<FactoryEntry, "sure"> & { kindSure: boolean; noWorker?: boolean };
interface Draft {
  entries: DraftEntry[];
  /** Something in the line has no place, so the line as a whole must be checked. */
  lost: string[];
  unknown: string[];
}

class Line {
  private readonly text: string;
  private readonly atoms: Atom[];
  /** Atoms that belong to a person or a number. */
  private readonly used: boolean[];
  private persons: Person[] = [];
  private nums: Num[] = [];
  private readonly lost: string[] = [];
  private readonly strange: number[] = [];

  constructor(
    text: string,
    private readonly roster: Roster,
    private readonly options: FactoryOptions,
  ) {
    this.text = toEnglishDigits(oneScript(text)).toLowerCase();
    this.atoms = atomsOf(this.text);
    this.used = this.atoms.map(() => false);
  }

  /** A word that is on no list and in no name or number. */
  private open(i: number): boolean {
    const a = this.atoms[i];
    return a !== undefined && !this.used[i] && !isPlain(a);
  }
  private has(i: number, tag: Tag): boolean {
    const a = this.atoms[i];
    return a !== undefined && tagsOf(a.text).includes(tag);
  }
  private word(i: number): string {
    return this.atoms[i]?.text ?? "";
  }
  private said(from: number, end: number): string {
    const a = this.atoms[from];
    const b = this.atoms[end - 1];
    return a && b ? toBanglaDigits(this.text.slice(a.from, b.to)) : "";
  }
  private take(from: number, end: number): void {
    for (let i = from; i < end; i++) this.used[i] = true;
  }

  read(): Draft {
    this.names(0.12);
    this.numbers();
    this.names(Infinity);
    this.strangers();
    this.neighbours();
    const entries = this.entries(this.attendance());
    // Every word has to end up in an entry, on a word list or in a question.
    this.atoms.forEach((a, i) => {
      if (
        this.open(i) &&
        a.sounds.length > 2 &&
        !entries.some((e) => e.item?.includes(toBanglaDigits(a.text)))
      )
        this.strange.push(i);
    });
    this.unheard(entries);
    return { entries, lost: this.lost, unknown: this.strange.map((i) => this.word(i)) };
  }

  /** Words nobody listed are harmless in "ববিন আনছি", and not where a fact may hide. */
  private unheard(entries: DraftEntry[]): void {
    const { atoms, strange } = this;
    const words = strange.map((i) => this.word(i));
    const lastNumber = Math.max(-1, ...this.nums.map((n) => n.at));
    const nearNumber = (i: number): boolean =>
      this.nums.some((n) => i >= n.at - 2 && i <= n.till + 1);
    const onlyPeople = entries.every((e) => e.kind === "present" || e.kind === "absent");
    const hides = strange.filter((i) => {
      const w = this.word(i);
      // সাতশোভা, সাতষ্যট
      if (numberGap(w) <= (nearNumber(i) ? 0.55 : 0.3)) return true;
      for (let n = 3; n < w.length; n++)
        if (isNumberWord(w.slice(0, n)) && !/^[\u09BC-\u09CD]/.test(w.slice(n))) return true;
      // আইছে নাথ: the না of "did not come" may be lost.
      const news = this.word(i - 1);
      return (
        onlyPeople &&
        lastNumber < 0 &&
        !(atoms[i] as Atom).stop &&
        (CAME.test(news) || PRESENT.has(news)) &&
        (/^[নণল]/.test(w) || w.length < 4)
      );
    });
    if (words.length > 2 && words.length * 3 > atoms.length) this.lost.push(...words);
    else this.lost.push(...hides.map((i) => this.word(i)));
    // বুক নৈশু টাকা, চায়ের ঘণ্টা: a unit whose number was not heard.
    atoms.forEach((a, i) => {
      if (this.used[i]) return;
      if (this.has(i, "taka") && i > 0 && this.open(i - 1) && !a.stop)
        this.lost.push(this.said(i - 1, i + 1));
      else if (
        this.has(i, "taka") &&
        this.nums.length > 0 &&
        this.nums.every((n) => n.role === "pieces")
      )
        this.lost.push(a.text);
      if (
        this.has(i, "hours") &&
        !this.has(i, "overtime") &&
        !/^(?:কয়|কত)$/.test(this.word(i - 1))
      )
        this.lost.push(a.text);
      // দেড় সবুজ, বেরহাজার
      if (
        /^(?:দেড়|আড়াই|সাড়ে|পৌনে)$/.test(a.text) ||
        (this.open(i) && /.(?:হাজার|আজার|লাখ)$/.test(a.text))
      )
        this.lost.push(a.text);
    });
    // সোহেল এসেছে, কিন্তু ...: what came after "but" was not understood.
    const but = atoms.findIndex((a) => /^কিন্তু/.test(a.text));
    if (
      but >= 0 &&
      strange.some((i) => i > but) &&
      !this.persons.some((p) => p.at > but) &&
      !this.nums.some((n) => n.at > but)
    )
      this.lost.push(this.said(but, atoms.length));
    // নাস্তা চারশো, রিকশা ভাড়া ...: the second cost has no amount.
    const costs = atoms.flatMap((a, i) =>
      !this.used[i] &&
      this.has(i, "cost") &&
      !this.has(i, "goods") &&
      !/^(?:দাম|খর[চছ])/.test(a.text)
        ? [i]
        : [],
    );
    const after = costs.filter((i) => i > lastNumber);
    if (
      lastNumber >= 0 &&
      after.length &&
      costs.some((i) => i < lastNumber) &&
      entries.some((e) => e.kind === "expense")
    )
      this.lost.push(this.word(after[0] as number));
  }

  private names(most: number): void {
    for (let i = 0; i < this.atoms.length; i++) {
      if (this.used[i]) continue;
      const free = this.atoms.map((a, j) => (this.used[j] ? { text: "0", stop: true } : a));
      const n: HeardName | null = this.roster.at(
        free,
        i,
        (w) => tagsOf(w).length > 0 || isNumberWord(w),
      );
      if (!n || n.cost > most) continue;
      let end = i + n.length;
      this.take(i, end);
      const p: Person = {
        at: i,
        end,
        ids: n.ids,
        heard: this.said(i, end),
        sure:
          n.ids.length === 1 && n.cost <= Math.max(SURE, 0.07 * soundsOf(this.said(i, end)).length),
        receiver: n.receiver,
        owner: n.owner,
      };
      // মনির আরে may be মনিরারে.
      const tail = this.atoms[end];
      if (
        tail &&
        !tail.stop &&
        !this.used[end] &&
        tail.text.length < 4 &&
        !AND.has(tail.text) &&
        !isNumberWord(tail.text)
      ) {
        const joined = this.roster.at(
          [{ text: this.word(end - 1) + tail.text, stop: false }],
          0,
          () => false,
        );
        if (joined && joined.cost <= 0.2)
          for (const id of joined.ids)
            if (!p.ids.includes(id)) {
              p.ids.push(id);
              p.sure = false;
            }
      }
      // ফারুক ভাইরে, নাসিমা আপায়
      if (this.has(end, "title") && !(this.atoms[end] as Atom).stop) {
        if (/(?:রে|কে|রি|ক)$/.test(this.word(end))) p.receiver = true;
        this.take(end, ++end);
        p.end = end;
      }
      this.persons.push(p);
      i = end - 1;
    }
    this.persons.sort((a, b) => a.at - b.at);
  }

  private numbers(): void {
    const { atoms } = this;
    for (let i = 0; i < atoms.length; i++) {
      if (this.used[i]) continue;
      const free = atoms.map((a, j) => (this.used[j] ? { ...a, text: "\u0000", stop: true } : a));
      const n = heardNumber(free, i, (a) => isPlain(a) && !isNumberWord(a.text));
      if (!n) continue;
      // শু টাকা: no one is paid zero, and a row of digits is no amount.
      if (n.value === 0 || n.value > 1e10) {
        this.lost.push(this.said(i, n.end));
        continue;
      }
      const unit = this.unit(n.end);
      const big = n.value >= 100 || n.about;
      const context = unit.role !== null || big;
      // হাঁস or পাস only counts as five when a unit or শো follows.
      const word = this.word(i);
      if (n.risky && !context) continue;
      if (/^[সশ]াট$/.test(word) && n.end === i + 1 && unit.role !== "money") continue;
      if (n.worst > 0.55 && unit.role === null) continue;
      if (n.fixed && !context && (n.worst > 0.25 || (atoms[i] as Atom).sounds.length < 4)) continue;
      const bent = n.fixed && !context && n.worst > 0.12;
      // নয় is also "is not".
      if (!context && n.end === i + 1 && ["নয়", "এক", "ন", "নই"].map(nfc).includes(word)) continue;
      const num: Num = {
        ...n,
        at: i,
        till: unit.end,
        value: n.value * unit.times,
        others: n.others.map((v) => v * unit.times),
        role: unit.role ?? "none",
        times: unit.times,
        each: false,
        rate: false,
        doubt: n.about || bent || (n.risky && n.others.length > 0),
        said: this.said(i, unit.end),
      };
      // ষাটশো is said by nobody, and সাত হাজার is often heard as ষাট হাজার.
      const seven =
        /^ষা(?:ই)?ট/.test(num.said) && (n.value === 6000 || n.value === 60_000)
          ? n.value === 6000
            ? 700
            : 7000
          : 0;
      // সত্তর শো is said by nobody: seventeen hundred was meant.
      const teen =
        !seven &&
        /শ[োতর]?\S*$/.test(this.said(i, n.end)) &&
        n.value >= 3000 &&
        n.value < 10_000 &&
        n.value % 1000 === 0 &&
        !/হাজার|আজার|হাযার|আযার|হাজর/.test(num.said) &&
        !/[০-৯]/.test(num.said);
      if (teen) num.others.unshift(1000 + n.value / 10);
      if (seven && !num.others.includes(seven)) num.others.unshift(seven);
      // চারশো সাত and চারশো ষাট sound the same, and nobody pays 407.
      if (
        num.role !== "pieces" &&
        num.role !== "hours" &&
        n.value > 100 &&
        n.value % 100 === 7 &&
        !/\d|[০-৯]/.test(num.said)
      )
        num.others.unshift(n.value + 53);
      // টাকা পাঁচশো
      if (num.role === "none" && this.has(i - 1, "taka") && !this.used[i - 1]) {
        num.role = "money";
        this.used[i - 1] = true;
      }
      this.take(i, unit.end);
      this.nums.push(num);
      i = unit.end - 1;
    }
    this.after();
    this.pairs();
  }

  /** What stands after a number: taka, pieces, a dozen, hours. */
  private unit(end: number): { end: number; role: Num["role"] | null; times: number } {
    const a = this.atoms[end];
    const no = { end, role: null, times: 1 };
    if (!a || a.stop || this.used[end]) return no;
    const w = a.text;
    // একশো বিশ কইরা পিস
    if (
      this.has(end, "each") &&
      this.atoms[end + 1] &&
      !this.atoms[end + 1]?.stop &&
      (["taka", "pieces", "hours"] as const).some((t) => this.has(end + 1, t))
    ) {
      const next = this.unit(end + 1);
      if (next.role !== null && next.end === end + 2) return next;
    }
    const stem = w.replace(UNIT_CASE, "");
    const like = (set: Set<string>): boolean =>
      set.has(w) ||
      set.has(stem) ||
      (!isPlain(a) &&
        a.sounds.length > 2 &&
        [...set].some((u) => soundGap(a.sounds, soundsOf(u), 0.3) <= 0.3));
    if (like(TAKA)) return { end: end + 1, role: "money", times: 1 };
    const packs = PACKS.get(w);
    if (packs) {
      const more = this.has(end + 1, "pieces") ? 1 : 0;
      return { end: end + 1 + more, role: "pieces", times: packs };
    }
    if (like(PIECES)) return { end: end + 1, role: "pieces", times: 1 };
    if (like(HOURS)) return { end: end + 1, role: "hours", times: 1 };
    // তিনটা, পঁচাশিডা, নব্বইগা: counted, and what was counted comes later.
    if (COUNTERS.has(w) && (a.glued || w !== "ও")) {
      // রাত দশটা পর্যন্ত
      if (
        /^(?:টা|টার|ডা|ডার)$/.test(w) &&
        (DAYTIME.test(this.word(end - 2)) ||
          /^(?:পর্যন্ত|তামাত|বাজে|বাজছে|সময়|সুময়|দিকে|বদলে|পরে)$/.test(this.word(end + 1)))
      )
        return { end: end + 1, role: "skip", times: 1 };
      if (/^জন/.test(w)) return { end: end + 1, role: "skip", times: 1 };
      const goods = [0, 1, 2].some(
        (k) => this.has(end + 1 + k, "goods") && !this.has(end + 1 + k, "cost"),
      );
      return { end: end + 1, role: goods ? "pieces" : "count", times: 1 };
    }
    if (NOT_AMOUNTS.has(w) || CLOCK.test(w)) return { end: end + 1, role: "skip", times: 1 };
    // আশি শার্ট, but not "আট কাজ".
    if (this.has(end, "goods") && !this.has(end, "cost") && !/^(?:কাজ|কাম|মাল|কাট)/.test(w))
      return { end, role: "pieces", times: 1 };
    return no;
  }

  /** করে, রেট, মতো and মনে হয় around a number. */
  private after(): void {
    const forget = /^(?:হয়|অয়|অর|নাই|নেই|নাইকা|হইতেছে|হচ্ছে|হইল|পড়ে|পড়তেছে|আহে|আসে)$/.source;
    const doubt = this.atoms.some(
      (a, i) =>
        UNSURE.has(a.text) ||
        /^বোধ/.test(a.text) ||
        (/^মন(?:ে|ো|ত|োত)$/.test(a.text) && new RegExp(nfc(forget)).test(this.word(i + 1))),
    );
    for (const n of this.nums) {
      const e = n.till;
      const near = (i: number): boolean => i < this.atoms.length && !(this.atoms[i] as Atom).stop;
      if (near(e) && this.has(e, "rate")) n.rate = true;
      else if (
        (near(e) && this.has(e, "each")) ||
        this.atoms.slice(n.at, e).some((a) => tagsOf(a.text).includes("each"))
      )
        n.each = true;
      // প্রতি পিস সাড়ে তিন টাকা, রেট ধরেছি ছয় টাকা
      if (
        n.role !== "pieces" &&
        n.value <= 1000 &&
        !this.used[n.at - 2] &&
        !this.used[n.at - 1] &&
        this.has(n.at - 2, "rate") &&
        (this.has(n.at - 1, "pieces") || /^ধর/.test(this.word(n.at - 1)))
      )
        n.rate = true;
      if (this.has(n.at - 1, "rate") && !(this.atoms[n.at] as Atom).stop) n.rate = true;
      const close = [n.at - 1, e, e + 1].some((i) => this.has(i, "about") && !(i >= e && !near(e)));
      if (close || (doubt && n.role !== "skip")) n.doubt = true;
      // বেতন নয় হাজার টাকার মধ্যে পাঁচ হাজার দিছি: only the second was given.
      if (
        n.role === "money" &&
        /^(?:মধ্যে|মইধ্যে|মইদ্দে|মদ্দে|মদ্যে|মাঝে|ভিত্তে|ভিতরে)$/.test(this.word(e)) &&
        near(e)
      )
        n.role = "skip";
    }
  }

  /** Do these words say that what came before them was wrong? */
  private takenBack(from: number, to: number): boolean {
    const said = this.atoms.slice(from, to).map((a) => a.text);
    return (
      said.length > 0 &&
      said.length < 6 &&
      said.every((w) => OOPS.test(w)) &&
      (said.filter((w) => w === "না").length > 1 ||
        said.some((w) => /^(?:নানা|ভুল|সরি|থুক্কু|ধুর)/.test(w)))
    );
  }

  /** Two numbers in a row are a range, or two guesses at one number. */
  private pairs(): void {
    const out: Num[] = [];
    for (const n of this.nums) {
      const last = out.at(-1);
      const between = last ? n.at - last.till : 9;
      const or = between === 1 && OR.has(this.word(last?.till ?? 0));
      // ষোলশো, না না, সতেরোশো: the last one counts.
      const no = last ? this.atoms.slice(last.till, n.at).map((a) => a.text) : [];
      if (
        (last && this.takenBack(last.till, n.at)) ||
        (last && no.length === 1 && no[0] === "না" && (this.atoms[n.at] as Atom).stop)
      ) {
        this.take(last.till, n.at);
        out[out.length - 1] = n;
        continue;
      }
      // তিন ডজন পাঁচটা
      if (
        last &&
        last.times > 2 &&
        between === 0 &&
        !(this.atoms[n.at] as Atom).stop &&
        n.value < last.times &&
        (n.role === "count" || n.role === "pieces" || n.role === "none")
      ) {
        const worst = Math.max(last.worst, n.worst);
        out[out.length - 1] = {
          ...last,
          value: last.value + n.value,
          till: n.till,
          worst,
          fixed: last.fixed || n.fixed,
          doubt: last.doubt || n.doubt,
          others: n.others.map((v) => v + last.value),
          times: 1,
          said: this.said(last.at, n.till),
        };
        continue;
      }
      // নৈশ ও ত্রিশ টাকা: 900 and 30, or 930.
      if (
        last &&
        last.value >= 100 &&
        last.value % 100 === 0 &&
        n.value < 100 &&
        last.role === "none" &&
        between === 1 &&
        /^(?:ও|আর)$/.test(this.word(last.till))
      ) {
        out[out.length - 1] = {
          ...n,
          at: last.at,
          value: last.value + n.value,
          others: [last.value],
          doubt: true,
          said: this.said(last.at, n.till),
        };
        continue;
      }
      // আগে বলেছিলাম দুইশো পিস, আসলে একশো নব্বই: the later one, and a question.
      if (
        last &&
        between > 0 &&
        between < 9 &&
        /^(?:pieces|money|none|count)$/.test(last.role) &&
        no.some((w) => /^(?:আসলে|ভুল|ভুলে)$/.test(w)) &&
        !this.persons.some((p) => p.at > last.at && p.at < n.at)
      ) {
        out[out.length - 1] = {
          ...n,
          role: n.role === "none" ? last.role : n.role,
          others: [last.value, ...n.others],
          doubt: true,
        };
        continue;
      }
      // পঞ্চাশ থেকে ষাট পিস
      if (
        last &&
        between === 1 &&
        last.role === "none" &&
        n.role !== "none" &&
        last.value < n.value &&
        /^(?:থেকে|থেইকা|থাইকা|থিকা|হইতে|টু)$/.test(this.word(last.till))
      ) {
        out[out.length - 1] = {
          ...n,
          at: last.at,
          value: last.value,
          to: n.value,
          doubt: true,
          said: this.said(last.at, n.till),
        };
        continue;
      }
      // সাতশো আশিক: 780, or 700 and a word that is not a number.
      if (
        last &&
        between === 0 &&
        last.role === "none" &&
        n.fixed &&
        n.value < 100 &&
        last.value % 100 === 0 &&
        !(this.atoms[n.at] as Atom).stop
      ) {
        out[out.length - 1] = {
          ...n,
          at: last.at,
          value: last.value + n.value,
          others: [last.value],
          doubt: true,
          said: this.said(last.at, n.till),
        };
        continue;
      }
      const touch = between === 0 && last?.role === "none" && !(this.atoms[n.at] as Atom).stop;
      if (!last || last.role === "skip" || n.role === "skip" || !(or || touch)) {
        out.push(n);
        continue;
      }
      const unit = n.value >= 1000 ? 1000 : n.value >= 100 ? 100 : 1;
      const low =
        last.value < 100 && unit > 1 && last.value * unit < n.value
          ? last.value * unit
          : last.value;
      const range = low < n.value;
      const others = new Set([...(or || !range ? [last.value] : []), ...n.others]);
      // উনিশ ত্রিশ may be one number, উনত্রিশ.
      const joined = heardJoined(this.word(last.at) + this.word(n.at));
      if (joined !== null) others.add(joined);
      out[out.length - 1] = {
        ...n,
        at: last.at,
        value: range ? low : n.value,
        ...(range && { to: n.value }),
        others: [...others],
        doubt: true,
        said: this.said(last.at, n.till),
      };
    }
    this.nums = out;
  }

  /** A person who is not on the list: ড্রাইভার কামালকে, বাইরের হেলপার রতন. */
  private strangers(): void {
    this.atoms.forEach((a, i) => {
      if (this.used[i] || isPlain(a) || isNumberWord(a.text) || a.sounds.length < 3) return;
      const next = this.word(i + 1);
      const to = /(?:রে|কে)$/.test(a.text) || ["রে", "কে", "ক"].includes(next);
      const title =
        (this.has(i - 1, "title") && !this.used[i - 1]) ||
        this.has(i + 1, "title") ||
        this.has(i - 1, "hired");
      const named = this.word(i - 1) === "নাম" || next === "নামে";
      // খাফিজ আর ইব্রাহিম
      const and = (k: number): boolean =>
        /^(?:আর|ও|এবং)$/.test(this.word(k)) && !(this.atoms[k] as Atom).stop;
      const joined =
        (and(i + 1) && this.persons.some((p) => p.at === i + 2)) ||
        (and(i - 1) && this.persons.some((p) => p.end === i - 1));
      if (!(to || title || named || joined) || /(?:ওয়ালা|ওলা)(?:রে|কে)?$/.test(a.text)) return;
      // থাইকে is থেকে, and হগলরে is সবাইকে.
      if (soundsLikePlain(a.sounds)) return;
      this.used[i] = true;
      this.persons.push({
        at: i,
        end: i + 1,
        ids: [],
        heard: this.said(i, i + 1),
        sure: false,
        receiver: to,
        owner: false,
      });
    });
    this.persons.sort((a, b) => a.at - b.at);
  }

  /** A word beside a number that sounds like a number, and was not read: do not trust the number. */
  private neighbours(): void {
    const open = (i: number): boolean => this.open(i);
    for (const n of this.nums) {
      if (n.role === "skip") continue;
      const first = this.atoms[n.at] as Atom;
      const before = !first.stop && open(n.at - 1);
      const next = this.atoms[n.till];
      const after = next !== undefined && !next.stop && open(n.till) && n.till === n.end;
      // An unknown word that touches the number may be a part of it: সার্ভে তিন হাজার, সাতশো আশিক.
      if (after || (before && (n.worst > 0.15 || numberGap(this.word(n.at - 1)) <= 1)))
        n.doubt = true;
      // মেহাজার দুইশো, কালসার তিন ঘণ্টা: the tail of the word before may be the start of the number.
      const last = this.word(n.at - 1);
      if (
        !first.stop &&
        n.at > 0 &&
        !this.used[n.at - 1] &&
        !EVERYDAY.has(last) &&
        !tagsOf(last).some((t) => t !== "plain") &&
        endsLikeNumber(last)
      )
        n.doubt = true;
      // হের চাইয়া দুইডা কম: two less than another number.
      if (
        /^(?:কম|বেশি)$/.test(this.word(n.till)) &&
        this.atoms
          .slice(0, n.at)
          .some((a) => /^(?:চেয়ে|চাইয়া|চাইতে|চাইয়্যা|তুলনায়|থাইকা|থেকে)$/.test(a.text))
      )
        this.lost.push(this.said(n.at, n.till + 1));
      // দেয়া হাজার টাকা, হাজার দেরি গেছে: a thousand with nothing before it needs a plain neighbour.
      if (
        n.bare &&
        !first.stop &&
        n.at > 0 &&
        !this.used[n.at - 1] &&
        !CALM.has(this.word(n.at - 1)) &&
        !this.has(n.at - 1, "advance") &&
        !this.has(n.at - 1, "wage")
      )
        n.doubt = true;
      if (
        n.bare &&
        n.value === 1000 &&
        n.till === n.end &&
        next !== undefined &&
        !next.stop &&
        !GIVE.test(next.text) &&
        !TAKE.test(next.text) &&
        !tagsOf(next.text).some((t) => t !== "plain")
      )
        n.doubt = true;
      // দুই শো সত্যই টাকা: a word between the number and its taka.
      if (
        n.till === n.end &&
        this.has(n.till + 1, "taka") &&
        !this.has(n.till, "about") &&
        !this.has(n.till, "each")
      )
        n.doubt = true;
      // দুই শো সত্যই: a common word that sounds like the rest of the number.
      if (
        n.till === n.end &&
        next !== undefined &&
        !next.stop &&
        !this.used[n.till] &&
        next.sounds.length > 2 &&
        !isNumberWord(next.text) &&
        tagsOf(next.text).every((t) => t === "plain") &&
        !GIVE.test(next.text) &&
        !TAKE.test(next.text) &&
        numberGap(next.text) <= 0.6
      )
        n.doubt = true;
      // দুই হাজার চাই শু টাকা: the taka of this number stands further on.
      if (
        n.till === n.end &&
        !n.each &&
        [n.till + 1, n.till + 2].some((k) => this.has(k, "taka") && !this.used[k]) &&
        !this.atoms.slice(n.till, n.till + 3).some((a, k) => a.stop && k < 2) &&
        !GIVE.test(this.word(n.till))
      )
        n.doubt = true;
      // বাইশ টাকা is rarely said, and বাইশশো টাকা is: a শো may be lost.
      if (
        n.role === "money" &&
        !n.rate &&
        !n.each &&
        n.value > 10 &&
        n.value < 100 &&
        Number.isInteger(n.value)
      ) {
        if (n.value % 5) n.others = [n.value * 100, ...n.others];
        else if (before) n.doubt = true;
      }
      if (n.role === "pieces" && n.value < 100 && before) n.doubt = true;
      if (n.role === "pieces" && !Number.isInteger(n.value)) this.lost.push(n.said);
      if (n.role === "money" && !Number.isInteger(n.value) && !n.rate && !n.each) n.doubt = true;
      // Nobody says "শ টাকা" for 100.
      if (n.bare && n.value === 100) n.doubt = true;
      // শ্রমিকদের হাজার টাকা is a thousand to the workers.
      if (
        this.word(n.at) === "দের" &&
        /^(?:শ্রমিক|লোক|লেবার|ওয়ার্কার|হেলপার|অপারেটর|ছেলে|মেয়ে|ও|তা|আমা)$/.test(
          this.word(n.at - 1),
        )
      )
        n.doubt = true;
    }
  }

  private attendance(): Attendance[] {
    const out: Attendance[] = [];
    const negated = (i: number): boolean =>
      (NOT.has(this.word(i + 1)) || this.word(i + 1) === "ন") && !(this.atoms[i + 1] as Atom).stop;
    this.atoms.forEach((a, i) => {
      if (this.used[i]) return;
      const w = a.text;
      const add = (came: boolean, sure = true): void => void out.push({ at: i, came, sure });
      if (NOT_CAME.test(w)) add(false);
      else if (UNCLEAR_CAME.test(w)) add(false, false);
      else if (CAME.test(w)) {
        // জ্বর আইছে, বিল আইছে
        if (
          !/^(?:জ্বর|জর|বিল|মাল|টাকা|সাগাই|মেহমান|কুটুম|আত্মীয়|হাতে|আতে)/.test(this.word(i - 1)) &&
          !(this.used[i - 1] && this.nums.some((n) => n.till === i && n.role === "money")) &&
          !this.has(i - 1, "back")
        )
          add(!(negated(i) || this.word(i - 1) === "ন"));
      } else if (COME.test(w)) {
        if (negated(i) || this.word(i - 1) === "ন") add(false);
      } else if (PRESENT.has(w))
        add(!negated(i) && !/^(?:গর|গড়|গ্যার|অনু|অন)$/.test(this.word(i - 1)));
      else if (/^হাজিরা$/.test(w) && GIVE.test(this.word(i + 1)) && !this.nums.length)
        add(!NOT.has(this.word(i + 2)));
      else if (ABSENT.has(w)) {
        const atWork = AT_WORK.has(this.word(i - 1));
        if (w !== "নেই" || atWork) add(false);
      } else if (
        /^(?:আস|আইস|আই|আহ)(?:তে|তি|বার|বারে|পার|তো)$/.test(w) &&
        /^(?:পার|পায়|পাই|ফার|হার)/.test(this.word(i + 1))
      ) {
        // আসতে পারেনি, আইসপার পায় নাই
        const no = /(?:নি|নাই)$/.test(this.word(i + 1)) || NOT.has(this.word(i + 2));
        if (no) add(false);
      } else if (AT_WORK.has(w)) {
        const next = this.word(i + 1);
        // কামে বইছে, কামোত নাগি গেইছে; কাজে আসতে পারেনি
        if (
          /^(?:বইছে|বসছে|বসেছে|নাগি|নাগছে|লাগছে|লেগেছে|লাগি|লাইগা|ঢুকছে|ঢুকেছে|ডুকছে|যোগ)$/.test(
            next,
          )
        )
          add(true);
        if (next === "আছে" || next === "আছেন") {
          if (NOT.has(this.word(i + 2)) && !(this.atoms[i + 2] as Atom).stop) add(false, false);
          else if (!PRESENT.has(next)) add(true);
        } else if (next === "নাই" || next === "নেই") add(false);
      }
    });
    return out;
  }

  private worker(p: Person | null): FactoryWorker | null {
    if (!p) return null;
    const [id = null, ...others] = p.ids;
    return {
      id,
      name: id === null ? p.heard : this.roster.name(id),
      heard: p.heard,
      sure: p.sure,
      others,
    };
  }

  private number(n: Num, kind: FactoryKind | "rate"): FactoryNumber {
    const [low, high] = this.options.normal?.[kind] ?? NORMAL[kind];
    const odd = n.value < low || n.value > high;
    return {
      value: n.value,
      ...(n.to !== undefined && { to: n.to }),
      heard: n.said,
      sure: !n.doubt && !odd && n.worst <= SURE_NUMBER && n.others.length === 0,
      others: n.others,
      fixed: n.fixed,
    };
  }

  private entry(kind: FactoryKind, p: Person | null, more: Partial<DraftEntry> = {}): DraftEntry {
    return {
      kind,
      worker: this.worker(p),
      amount: null,
      pieces: null,
      rate: null,
      hours: null,
      item: null,
      everyone: false,
      kindSure: true,
      ...more,
    };
  }

  private find(from: number, end: number, ...tags: Tag[]): number {
    for (let i = Math.max(0, from); i < Math.min(end, this.atoms.length); i++)
      if (!this.used[i] && tags.some((t) => this.has(i, t))) return i;
    return -1;
  }

  /** The words for a thing in this stretch: ভ্যান ভাড়া, চা নাস্তা. */
  private item(from: number, end: number, tag: "cost" | "goods"): string | null {
    const i = this.find(from, end, tag);
    if (i < 0) return null;
    let j = i + 1;
    while (
      j < end &&
      !(this.atoms[j] as Atom).stop &&
      !this.used[j] &&
      (this.has(j, tag) || this.word(j) === "বিল")
    )
      j++;
    return this.said(i, j);
  }

  private entries(attendance: Attendance[]): DraftEntry[] {
    const out: { at: number; entry: DraftEntry }[] = [];
    const add = (at: number, entry: DraftEntry): void => void out.push({ at, entry });
    let people = this.persons.filter((p, i, all) => {
      const next = this.word(p.end);
      // সুমনরে, না ধুর, সুমিরে
      const after = all[i + 1];
      if (after && this.takenBack(p.end, after.at)) return false;
      // পারভীনরে কইছি লেইখা রাখতে: she was told, and got nothing.
      if (
        p.receiver &&
        all.length > 0 &&
        /^(?:কইছি|কইলাম|বলছি|বলেছি|বললাম|কইয়া|বইলা|বলে)$/.test(next) &&
        !this.nums.some((n) => n.at > p.at) &&
        !this.atoms.slice(p.end).some((a) => CAME.test(a.text))
      )
        return false;
      // আলমগীর কিছু নেয়নি
      if (
        /^কিছু(?:ই)?$/.test(next) &&
        (/(?:নি|নাই)$/.test(this.word(p.end + 1)) || NOT.has(this.word(p.end + 2)))
      )
        return false;
      // রহিমারে দেড় হাজার দিছি, রহিমরে দেই নাই: nothing to write for the second.
      if (
        i > 0 &&
        (GIVE.test(next) || TAKE.test(next) || /^দে(?:ই|য়)$/.test(next)) &&
        NOT.has(this.word(p.end + 1)) &&
        this.nums.every((n) => n.till <= p.at)
      )
        return false;
      // কারিগর দিয়া, রহিমকে দিয়ে আনালাম: the person did it and got nothing.
      const tool =
        p.receiver && /^(?:দিয়ে|দিয়া)$/.test(nfc(next)) && !GIVE.test(this.word(p.end + 1));
      // The same person named twice.
      const twice =
        p.ids.length === 1 &&
        all.slice(0, i).some((q) => q.ids[0] === p.ids[0] && q.ids.length === 1);
      return !tool && !twice;
    });

    // Who came and who did not.
    let from = 0;
    let lastPresent: Person | null = null;
    const values = this.nums.filter((n) => n.role !== "skip");
    for (const [k, a] of attendance.entries()) {
      const until = attendance[k + 1]?.at ?? Infinity;
      let who = people.filter((p) => p.at >= from && p.at < a.at);
      // রহিম ২০ পিস নিয়ে আসছে
      const lastValue = values
        .filter((n) => n.at < a.at && n.at >= from && n.role !== "none")
        .at(-1);
      if (lastValue) who = who.filter((p) => p.at > lastValue.at);
      // সেলিনা আইসে সাড়ে সাতশো টাকা নিয়া গেছে: the visit was for the money.
      const next = values.find((n) => n.at > a.at);
      if (
        a.came &&
        who.length === 1 &&
        values.length === 1 &&
        next?.role === "money" &&
        people.length === 1 &&
        this.atoms
          .slice(next.till)
          .some((x) => TAKE.test(x.text) || /^(?:নিয়ে|নিয়া|লইয়া|লই|লইয়ে|নিয়্যা)$/.test(x.text))
      ) {
        add(a.at, this.entry("present", who[0] as Person, { kindSure: a.sure }));
        break;
      }
      // শাহিন আসাছে কিন্তু মনির আসেনি: a word nobody knows between two people may be the first one's news.
      const early = who.filter(
        (p, i) =>
          who[i + 1] !== undefined &&
          this.atoms
            .slice(p.end, who[i + 1]?.at)
            .some((x, j) => this.open(p.end + j) || /^কিন্তু/.test(x.text)),
      );
      // সবার আগে, বেগ্গুনের আগে: before everyone
      const every = this.find(from, a.at, "everyone");
      const all = every >= 0 && !/^আগে$/.test(this.word(every + 1));
      if (!who.length && !all) {
        const later = people.filter((p) => p.at > a.at && p.at < until);
        const nextValue = values.find((n) => n.at > a.at);
        if (later.length && k === attendance.length - 1 && !nextValue) who = later;
      }
      if (all) {
        const except = this.find(from, Math.min(until, this.atoms.length), "except") >= 0;
        const rest = except ? people.filter((p) => p.at >= from && p.at < until) : [];
        add(
          a.at,
          this.entry(a.came ? "present" : "absent", null, { everyone: true, kindSure: a.sure }),
        );
        for (const p of rest) add(p.at, this.entry(a.came ? "absent" : "present", p));
        people = people.filter((p) => !rest.includes(p));
      } else if (who.length) {
        const last = attendance[k - 1];
        // শাহিনুর মর্জিনা গায়েল আইসে: the word before the verb was not understood.
        const odd =
          this.open(a.at - 1) && this.word(a.at - 1) !== "ন" && !(this.atoms[a.at] as Atom).stop;
        // শাহিনের বদলা সুমনে কাম করছে, শাহিন আইয়ে ন: সুমন worked.
        const did = (p: Person): boolean =>
          this.atoms.slice(p.end, a.at).some((x, j) => !this.used[p.end + j] && WORK.test(x.text));
        const same =
          last?.came === a.came &&
          this.atoms.slice(last.at, a.at).some((x) => /^কিন্তু/.test(x.text));
        for (const p of who)
          add(
            p.at,
            this.entry(a.came ? "present" : "absent", p, {
              kindSure:
                a.sure && !same && !odd && !early.includes(p) && !(who.length > 1 && did(p)),
            }),
          );
        people = people.filter((p) => !who.includes(p));
        lastPresent = who.length === 1 ? (who[0] as Person) : null;
      } else if (lastPresent && !values.some((n) => n.at > from && n.at < a.at)) {
        // আইজ আইছে, কাইল আইছিল না: the same person.
        const day = this.atoms
          .slice(from, a.at)
          .some((x) => /^(?:আজ|আইজ|কাল|কাইল|গত|পরশু|সকাল|বিকা|বিকে|দুপুর|রাত|রাইত)/.test(x.text));
        add(
          a.at,
          this.entry(a.came ? "present" : "absent", lastPresent, { kindSure: a.sure && day }),
        );
      } else if (k === 0 && !values.length)
        add(a.at, this.entry(a.came ? "present" : "absent", null, { noWorker: true }));
      else if (
        this.persons.length === 1 &&
        this.persons[0]?.ids.length &&
        this.persons[0].at < a.at &&
        !a.came
      )
        // আলিম চার ঘণ্টা ওভারটাইম করেছে, আজকে আর আসেনি
        add(a.at, this.entry("absent", this.persons[0], { kindSure: a.sure }));
      from = a.at + 1;
    }

    this.values(values, people, lastPresent, add);
    out.sort((a, b) => a.at - b.at);
    // One person, said twice: absent and "no news of him".
    const seen = new Set<string>();
    return out
      .map((o) => o.entry)
      .filter((e) => {
        if (e.kind !== "absent" && e.kind !== "present") return true;
        const key = `${e.kind} ${e.worker?.id ?? e.worker?.heard ?? e.everyone}`;
        return !seen.has(key) && Boolean(seen.add(key));
      });
  }

  private values(
    all: Num[],
    people: Person[],
    lastPresent: Person | null,
    add: (at: number, entry: DraftEntry) => void,
  ): void {
    const { atoms } = this;
    const end = atoms.length;
    if (!all.length) {
      for (const p of people) this.lost.push(p.heard);
      const pay = this.find(0, end, "advance", "wage");
      if (pay >= 0 || (people.length && atoms.some((a) => I_GAVE.test(a.text)))) this.lost.push("");
      return;
    }
    const line = (...tags: Tag[]): boolean => this.find(0, end, ...tags) >= 0;
    const verb = (r: Verb, from = 0, to = end): boolean =>
      atoms.slice(from, to).some((a, i) => !this.used[from + i] && r.test(a.text));

    // Numbers with no unit take the meaning of the numbers around them.
    const goodsMade =
      !line("taka", "advance", "wage", "customer") &&
      line("goods") &&
      verb(WORK) &&
      !verb(GIVE) &&
      !verb(TAKE) &&
      !verb(BUY);
    const pieceLike =
      goodsMade ||
      all.some((n) => n.role === "pieces") ||
      (line("goods") &&
        !verb(BUY) &&
        !(verb(SPENT) && !people.length) &&
        !line("cost", "taka", "advance", "wage"));
    const money =
      verb(GIVE) ||
      verb(TAKE) ||
      verb(I_GOT) ||
      verb(BUY) ||
      line("advance", "wage", "cost", "customer", "taka", "hired");
    const bare = new Set(all.filter((n) => n.role === "none"));
    all.forEach((n, i) => {
      if (n.role !== "none") return;
      const before = all
        .slice(0, i)
        .filter((m) => !["none", "count"].includes(m.role) && !m.rate)
        .at(-1);
      const later = all.slice(i + 1).find((m) => !["none", "count"].includes(m.role) && !m.rate);
      if (n.rate) n.role = "money";
      else if (n.value >= 100_000) n.role = "money";
      else if (before) n.role = before.role;
      else if (later) n.role = later.role;
      else if (line("overtime") && n.value <= 16) n.role = "hours";
      else if (pieceLike && !verb(GIVE)) n.role = "pieces";
      else if (money || n.value >= 100) n.role = "money";
      else n.doubt = true;
    });

    // Asked for or promised: "এক হাজার চাইছিল, দিছি সাতশো".
    // Counted things: pieces when someone worked on them, and otherwise not a value: দুইডা বাত্তি.
    const worked = verb(WORK) || line("goods", "each");
    const priced = all.some((n) => n.role === "money" && n.till > n.end);
    for (const n of all) {
      if (n.role === "count")
        n.role =
          worked &&
          (people.length > 0 || line("floor")) &&
          !verb(BUY) &&
          !all.some((m) => m.role === "money" && !m.rate && !m.each)
            ? n.value === 1 && !line("goods")
              ? "skip"
              : "pieces"
            : "skip";
      // "বিল দেয়েছি বাইশটা": pay words around a count.
      if (
        n.role === "pieces" &&
        bare.size === 0 &&
        n.till > n.end &&
        line("wage", "advance") &&
        COUNTERS.has(this.word(n.end)) &&
        !line("goods")
      )
        n.doubt = true;
      // সুতা চাইর রিল, ছয়শো টাকা
      else if (
        bare.has(n) &&
        priced &&
        n.role === "money" &&
        n.value < 100 &&
        this.beside(n) &&
        !this.has(n.till, "cost") &&
        !this.has(n.till, "goods")
      ) {
        n.role = "skip";
        this.lost.push(n.said);
      }
    }
    let nums = all.filter((n) => n.role !== "skip" && (n.role !== "none" || !this.lost.push("")));
    if (nums.length > 1)
      nums = nums.filter((n, i) => {
        // কাইল হাজার করা লাগব
        if (
          n.role === "pieces" &&
          i > 0 &&
          /^কর/.test(this.word(n.till)) &&
          this.has(n.till + 1, "notyet")
        )
          return false;
        if (n.role !== "money") return true;
        const stop = nums[i + 1]?.at ?? end;
        const next = people.find((p) => p.at > n.at)?.at ?? end;
        // রাশেদা চাইল দুই হাজার, আমি দিলাম ...; বিল হইছিল তিন হাজার, দিলাম ...
        const later = nums.slice(i + 1).some((m) => m.role === "money" && !m.rate);
        const gap = atoms.slice(nums[i - 1]?.till ?? 0, n.at).map((a) => a.text);
        const due =
          /^(?:হইছিল|হইছিলো|হয়েছিল|হয়াছিল|হইছে|হয়েছে|হইসে|হইল|হইলো|হয়|হয়া|অইছে|অইছিল|অইল|ছিল|আছিল)$/;
        const waits =
          this.find(nums[i - 1]?.till ?? 0, n.at, "notyet") >= 0 ||
          (this.find(nums[i - 1]?.till ?? 0, n.at, "wage") >= 0 &&
            (gap.some((w) => due.test(w)) || due.test(this.word(n.till))));
        if (
          later &&
          waits &&
          !gap.some((w) => GIVE.test(w)) &&
          !this.has(n.till, "and") &&
          atoms.slice(n.till).some((a) => GIVE.test(a.text))
        )
          return false;
        // বাকি আটশো, এখনো পাবে সাড়ে তিন হাজার, আগে পেতাম দুই হাজার: owed, not paid today.
        const done = (a: number, b: number): boolean =>
          [GIVE, TAKE, I_GOT, WORK].some((r) => verb(r, a, b));
        // বাকি আছে আরো আট হাজার; ওর আরো তেরোশো পাওনা থাকলো
        const start = nums[i - 1]?.till ?? 0;
        const mark = [1, 2, 3]
          .map((k) => n.at - k)
          .find(
            (k) =>
              k >= start &&
              this.has(k, "notyet") &&
              !this.used[k] &&
              !/^(?:কই|বল)/.test(this.word(k)),
          );
        if (
          nums[i - 1] !== undefined &&
          mark !== undefined &&
          !done(mark + 1, n.at) &&
          !verb(GIVE, n.till, stop)
        )
          return false;
        if (
          /^(?:পাওনা|বাকি)$/.test(this.word(n.till)) &&
          /^(?:থাক|রই|আছে|রহি)/.test(this.word(n.till + 1))
        )
          return false;
        const owed = (k: number): boolean =>
          (this.has(k, "notyet") && !this.used[k]) ||
          (/^ছিলো?$/.test(this.word(k)) && this.word(k - 1) === "চা");
        const left = owed(n.at - 1) && !GIVE.test(this.word(n.till));
        if (left) return false;
        if (
          nums[i + 1] !== undefined &&
          owed((nums[i + 1] as Num).at - 1) &&
          !GIVE.test(this.word((nums[i + 1] as Num).till))
        )
          return true;
        const at = this.find(n.till, Math.min(stop, next, n.till + 4), "notyet");
        if (at < 0) return true;
        if (done(n.till, at)) return true;
        return (
          verb(I_GAVE, n.till, at) ||
          verb(THEY_GAVE, n.till, at) ||
          verb(TAKE, n.till, at) ||
          nums.every((m) => m === n || m.role !== "money")
        );
      });

    // কলম চল্লিশ, খাতা নব্বই, সব মিলাইয়া একশো তিরিশ: the sum is not a third cost.
    nums = nums.filter((n, i) => {
      if (n.role !== "money" || i < 2) return true;
      const before = nums.slice(0, i).filter((m) => m.role === "money");
      const total = atoms
        .slice((nums[i - 1] as Num).till, n.at)
        .some((a) => /^(?:মোট|টোটাল|সর্বমোট|মিলে|মিলি|মিলা|মিলায়|মিল্যা)/.test(a.text));
      if (!total) return true;
      if (before.reduce((t, m) => t + m.value, 0) === n.value) return false;
      this.lost.push(n.said);
      return true;
    });
    if (nums.length > 0 && atoms.some((a) => /^বাকি(?:টা|টুকু|ডা)$/.test(a.text)))
      this.lost.push(atoms.find((a) => /^বাকি(?:টা|টুকু|ডা)$/.test(a.text))?.text ?? "");

    // ২০০ পিস, পাঁচ টাকা করে
    const counts = nums.filter((n) => n.role === "pieces");
    const rates = nums.filter(
      (n) => n.role === "money" && counts.length > 0 && (n.rate || n.each) && n.value <= 1000,
    );
    const main = nums.filter((n) => !rates.includes(n));
    const isExpense = this.expenses(main, people);
    const own = main.filter((n) => !isExpense.has(n));
    const pairs = this.pair(own, people, lastPresent);
    const carry: { kind: FactoryKind | null } = { kind: null };
    const starts = [...main.map((n) => n.at), ...people.map((p) => p.at)].sort((a, b) => a - b);

    // One worker, the same thing twice: a correction or two payments.
    main.forEach((n, i) => {
      const last = main[i - 1];
      if (!last || last.role !== n.role || isExpense.has(n) !== isExpense.has(last)) return;
      const a = pairs.get(last)?.[0];
      const again = atoms
        .slice(last.till, n.at)
        .some((x) =>
          /^(?:আবার|আরও|আরো|আর|পরে|তারপর|বিকালে|বিকেলে|রাতে|রাইতে|আজ|আজকে|আইজ|কাল|কাইল|কালকে)$/.test(
            x.text,
          ),
        );
      const pay = (["advance", "wage"] as const).some((t) => this.find(last.till, n.at, t) >= 0);
      if (n.role === "money" && a && a === pairs.get(n)?.[0] && !again && !pay) n.doubt = true;
      // পিস হুঁচেছে দুই: a number at the end that nothing explains.
      const loose =
        bare.has(n) &&
        n.till === end &&
        n.value < 100 &&
        n.role === "pieces" &&
        this.find(last.till, n.at, "goods", "and") < 0 &&
        !people.some((p) => p.at > last.at && p.at < n.at);
      if (loose) this.lost.push(n.said);
    });
    main.forEach((n, i) => {
      const from = main[i - 1]?.till ?? 0;
      const to = main[i + 1]?.at ?? end;
      const got = pairs.get(n) ?? [];
      const who = got.length ? got : [null];
      const nextStart = starts.find((s) => s > n.at && !got.some((p) => p?.at === s)) ?? end;
      if (n.role === "pieces") {
        const used =
          isExpense.size > 0 && !got.length && main.some((m) => isExpense.has(m)) && !line("floor");
        if (used) return; // দুই ডজন সুই, ৯০ টাকা
        const rate =
          rates.find((r) => r.at > n.at && !counts.some((c) => c.at > n.at && c.at < r.at)) ??
          (rates.length === 1 ? rates[0] : undefined);
        const item = this.item(from, nextStart, "goods");
        for (const p of who)
          add(
            n.at,
            this.entry("pieces", p, {
              noWorker:
                p === null && !line("floor", "everyone") && this.atoms.some((_, k) => this.open(k)),
              pieces: this.number(n, "pieces"),
              kindSure: !this.refused(from, nextStart),
              rate: rate ? this.number(rate, "rate") : null,
              item,
            }),
          );
        carry.kind = "pieces";
      } else if (n.role === "hours") {
        for (const p of who)
          add(
            n.at,
            this.entry("overtime", p, {
              hours: this.number(n, "overtime"),
              noWorker: p === null,
              kindSure: !this.refused(from, nextStart),
            }),
          );
      } else {
        const kind = this.moneyKind(
          n,
          isExpense.has(n),
          got,
          from,
          Math.min(to, nextStart),
          carry.kind,
        );
        carry.kind = kind.kind;
        // সবাইকে, দুজনকেই ৫০০ করে
        for (const p of who)
          add(
            n.at,
            this.entry(kind.kind, p, {
              amount: this.number(n, kind.kind),
              item: kind.item,
              kindSure: kind.sure,
              noWorker:
                p === null &&
                (kind.kind === "advance" ||
                  kind.kind === "paid" ||
                  (kind.kind === "wage" && !line("everyone"))),
            }),
          );
      }
    });
    const placed = new Set([...pairs.values()].flat());
    for (const p of people) if (!placed.has(p)) this.lost.push(p.heard);
  }

  /** A word that is on no list stands right after the number. */
  private beside(n: Num): boolean {
    const a = this.atoms[n.till];
    return a !== undefined && !a.stop && !this.used[n.till] && !this.has(n.till, "and");
  }

  /** Which amounts are the cost of a thing and not money for a worker. */
  private expenses(main: Num[], people: Person[]): Set<Num> {
    const out = new Set<Num>();
    main.forEach((n, i) => {
      if (n.role !== "money") return;
      const from = main[i - 1]?.till ?? 0;
      const to = main[i + 1]?.at ?? this.atoms.length;
      const before = people.filter((p) => p.at >= from && p.at < n.at);
      const after = people.filter((p) => p.at > n.at && p.at < to);
      if (
        !people.length &&
        this.persons.some((p) => p.at < n.at) &&
        (this.him(n) || this.them(n)) &&
        this.find(from, to, "cost", "hired", "customer") < 0
      )
        return;
      if (!people.length) {
        // মহিজ্জা পঁচিশশো টাকা লই গেছে: someone took it, and the name was not heard.
        const took = this.atoms
          .slice(n.till)
          .some((a) => TAKE.test(a.text) || /^(?:নিয়ে|নিয়া|লইয়া|লই)$/.test(a.text));
        const why = this.find(
          0,
          this.atoms.length,
          "cost",
          "goods",
          "hired",
          "customer",
          "advance",
          "wage",
        );
        if (!took || why >= 0) out.add(n);
        return;
      }
      const pays = this.find(from, to, "advance") >= 0;
      // মিজান অসুস্থ, ওষুধ কিনতে ওকে দেড় হাজার দিলাম
      const him = this.atoms
        .slice(from, n.at)
        .some((a) =>
          /^(?:ওকে|ওরে|তাকে|তারে|হেরে|হ্যারে|হিতিরে|হ্যাতেরে|উয়াক|অক|উনারে|উনাকে|ওনাকে)$/.test(
            a.text,
          ),
        );
      if (pays || (him && before.length)) return;
      const thing = this.find(from, n.at, "cost", "hired", "customer");
      const later =
        before.length || i === main.length - 1 || !people.length
          ? -1
          : this.find(n.till, after[0]?.at ?? to, "cost");
      const buys = this.atoms
        .slice(from, to)
        .some((a, k) => !this.used[from + k] && BUY.test(a.text));
      if (!before.length && (thing >= 0 || (later >= 0 && !after.length))) out.add(n);
      else if (
        before.length &&
        (thing >= 0 || later >= 0) &&
        buys &&
        !before.some((p) => p.receiver)
      )
        out.add(n);
    });
    return out;
  }

  private him(n: Num): boolean {
    return this.atoms
      .slice(0, n.at)
      .some(
        (a, i) =>
          !this.used[i] &&
          /^(?:ওকে|ওরে|তাকে|তারে|হেরে|হ্যারে|হিতিরে|হ্যাতেরে|হেতেরে|উয়াক|অক|তাক|উনারে|উনাকে|ওনাকে)$/.test(
            a.text,
          ),
      );
  }
  private them(n: Num): boolean {
    return this.atoms
      .slice(0, n.at)
      .some(
        (a, i) =>
          !this.used[i] &&
          /^(?:হেগোরে|হেগো|ওগো|ওগোরে|তাদের|তাদেরকে|তাগো|তাগোরে|ওদের|ওদেরকে|দুজনকে|দুইজনরে|দুইজনকে)$/.test(
            a.text,
          ),
      );
  }

  /** Who each number belongs to. */
  private pair(nums: Num[], people: Person[], lastPresent: Person | null): Map<Num, Person[]> {
    const out = new Map<Num, Person[]>();
    if (!nums.length) return out;
    if (!people.length && this.persons.length) {
      // শেফালি এসেছে, তাকে দুইশো দিছি; হেগোরে একশো কইরা দিছি
      const first = nums[0] as Num;
      if (this.them(first)) {
        for (const n of nums)
          out.set(
            n,
            this.persons.filter((p) => p.at < first.at),
          );
        return out;
      }
      if (this.him(first)) {
        const near = this.persons.filter((p) => p.at < first.at).at(-1);
        if (near) for (const n of nums) out.set(n, [near]);
        if (near) return out;
      }
    }
    if (!people.length) {
      if (lastPresent && this.find(0, this.atoms.length, "floor") < 0)
        for (const n of nums) out.set(n, [lastPresent]);
      return out;
    }
    if (people.length > nums.length && people.some((p) => p.ids.length)) {
      // "মোর্ধারে ছয়শো": a stranger beside a known worker is more likely a word that was misheard.
      const real = people.filter(
        (p) => p.ids.length || this.has(p.at - 1, "and") || this.has(p.end, "and"),
      );
      for (const p of people) if (!real.includes(p)) this.lost.push(p.heard);
      people.splice(0, people.length, ...real);
    }
    if (people.length === 1) {
      // "... আর হালিমাকে নয়শো টাকা করে": to each, and only one name was heard. So with মিলে and দুজনেই.
      const alone =
        this.persons.length === 1 && !this.atoms.some((_, i) => this.has(i, "everyone"));
      const each =
        nums.length === 1 &&
        nums[0]?.each &&
        nums[0].role !== "pieces" &&
        this.find(0, this.atoms.length, "and") >= 0;
      if (
        alone &&
        (each ||
          this.atoms.some(
            (a, i) =>
              (/^মিল(?:ে|া|্যা|ি)?$/.test(a.text) && !/^সব$/.test(this.word(i - 1))) ||
              /^(?:দু|দুই|তিন|দুনো)(?:জন|জোন)/.test(a.text),
          ))
      )
        this.lost.push("");
    }
    if (people.length === nums.length) {
      nums.forEach((n, i) => out.set(n, [people[i] as Person]));
      return out;
    }
    if (people.length === 1) {
      const floor = this.find(0, this.atoms.length, "floor");
      const p = people[0] as Person;
      nums.forEach((n, i) => {
        // "উনিরার আড়াই ঘণ্টা, জাহাঙ্গীরের চার": the first name was not heard.
        const early = nums.length > 1 && n.at < p.at && nums.some((m) => m.at > p.at);
        const from = nums[i - 1]?.till ?? 0;
        const strange = i > 0 && this.atoms.slice(from, n.at).some((_, k) => this.open(from + k));
        out.set(n, [early || strange ? { ...p, sure: false } : p]);
      });
      if (floor >= 0 && nums.length > 1) this.lost.push("");

      return out;
    }
    // Runs of people and numbers, in the order they were said.
    const seq = [
      ...people.map((p) => ({ at: p.at, p })),
      ...nums.map((n) => ({ at: n.at, n })),
    ].sort((a, b) => a.at - b.at);
    const first = "p" in (seq[0] as object);
    const groups: { p: Person[]; n: Num[] }[] = [];
    for (const s of seq) {
      const g = groups.at(-1);
      const isPerson = "p" in s;
      const opens = isPerson === first;
      if (!g || (opens && (first ? g.n.length : g.p.length))) groups.push({ p: [], n: [] });
      const now = groups.at(-1) as { p: Person[]; n: Num[] };
      if ("p" in s) now.p.push(s.p);
      else now.n.push(s.n);
    }
    for (const g of groups) {
      for (const n of g.n) {
        out.set(n, g.p);
        // রহিম আর করিমকে ৫০০: each, or both together?
        const both = this.atoms.some((a) =>
          /^(?:দু|দুই|দুনো|তিন|চার|চাইর)(?:জন|জোন|ও$)/.test(a.text),
        );
        if (g.p.length > 1 && !n.each && !both) n.doubt = true;
      }
      if (!g.n.length) this.lost.push("");
    }
    return out;
  }

  /** An amount with no worker: a cost, or money that came in. */
  private costKind(
    n: Num,
    from: number,
    to: number,
  ): { kind: FactoryKind; item: string | null; sure: boolean } {
    const has = (...t: Tag[]): number => this.find(from, to, ...t);
    const verb = (r: Verb): boolean => this.atoms.some((a, i) => !this.used[i] && r.test(a.text));
    let customer = this.find(0, this.atoms.length, "customer");
    const here = (r: Verb, a: number, b: number): boolean =>
      this.atoms.slice(a, b).some((x, k) => !this.used[a + k] && r.test(x.text));
    const spent = this.atoms.slice(n.till, to).some((x) => SPENT.test(x.text));
    // ডেলিভারির ট্রাক ভাড়া
    if (
      customer >= 0 &&
      /^(?:ডেলিভারি|চালান|মালের|অর্ডার)/.test(this.word(customer)) &&
      !verb(I_GOT) &&
      !verb(THEY_GAVE) &&
      (spent || has("cost") >= 0)
    )
      customer = -1;
    // অর্ডারের চার লাখ পেলাম, মিষ্টি কিনলাম ৫০০ টাকার
    const last = (r: Verb): number =>
      this.atoms
        .slice(from, n.at)
        .reduce((t, x, k) => (!this.used[from + k] && r.test(x.text) ? k : t), -1);
    const bought = (from > 0 || customer >= n.till) && last(BUY) > last(I_GOT);
    // মহাজনে ২৫ হাজার নিয়া গেল
    const taken =
      customer >= 0 &&
      this.atoms
        .slice(n.till, to)
        .some(
          (x, k) =>
            TAKE.test(x.text) ||
            (/^(?:নিয়া|নিয়ে|লইয়া)$/.test(x.text) &&
              /^(?:গে|গ্যা)/.test(this.word(n.till + k + 1))),
        );
    if (taken) return { kind: "expense", item: this.item(from, to, "cost"), sure: false };
    if (bought)
      return {
        kind: "expense",
        item: this.item(from, to, "cost") ?? this.item(from, to, "goods") ?? this.mystery(from, to),
        sure: true,
      };
    // শার্ট বেইচ্চা ... আইছে; আঠারো হাজার টাকা লইয়া আইছি
    const brought =
      /^(?:লইয়া|নিয়া|নিয়ে|লইয়ে|লিয়া)$/.test(this.word(n.till)) &&
      /^(?:আই|আস|এলা|এসে)/.test(this.word(n.till + 1));
    const came = this.atoms.some(
      (x, k) =>
        CAME.test(x.text) && (/^(?:হাতে|আতে|হাতোত|আতো)$/.test(this.word(k - 1)) || k === n.till),
    );
    if (here(SOLD, 0, this.atoms.length) || came || (brought && !verb(BUY)))
      return {
        kind: "received",
        item: null,
        sure: !(brought && !verb(SOLD)) && !(here(SOLD, 0, this.atoms.length) && has("cost") >= 0),
      };
    const toThem = customer >= 0 && /(?:কে|(?:র|ন|ট|ি)রে)$/.test(this.word(customer));
    const item =
      this.item(from, to, "cost") ??
      this.item(from, to, "goods") ??
      this.item(0, from, "cost") ??
      (has("hired") >= 0 ? this.word(has("hired")) : null);
    if (
      !toThem &&
      (verb(I_GOT) ||
        (customer >= 0 &&
          !this.atoms.slice(from, to).some((a, k) => !this.used[from + k] && I_GAVE.test(a.text))))
    )
      return { kind: "received", item: null, sure: true };
    const adv = has("advance") >= 0;
    if (adv && item === null) return { kind: "advance", item: null, sure: true };
    const wage = has("wage") >= 0 && item === null;
    if (wage) return { kind: "wage", item: null, sure: true };
    // মজুরি তেল আঠারোশো টাকা: pay for someone whose name was not heard.
    const pay = this.atoms.some(
      (x, k) => !this.used[k] && this.has(k, "wage") && !/^বিল/.test(x.text),
    );
    if (pay) return { kind: "expense", item, sure: false };
    return {
      kind: "expense",
      item: item ?? this.mystery(from, to),
      sure:
        item !== null
          ? // মাল নিছে, তিরিশ হাজার দি গেছে: bought or sold?
            !(/^মাল/.test(item) && verb(THEY_GAVE) && !verb(BUY) && !verb(I_GAVE) && !spent)
          : this.persons.length === 0 &&
            !verb(TAKE) &&
            (verb(BUY) || spent) &&
            !(verb(THEY_GAVE) && !verb(I_GAVE)),
    };
  }

  private moneyKind(
    n: Num,
    expense: boolean,
    who: Person[],
    from: number,
    to: number,
    carry: FactoryKind | null,
  ): { kind: FactoryKind; item: string | null; sure: boolean } {
    const verb = (r: Verb): boolean => this.atoms.some((a, i) => !this.used[i] && r.test(a.text));
    if (expense) {
      const cost = this.costKind(n, from, to);
      return this.refused(from, to) ? { ...cost, sure: false } : cost;
    }
    const near = (tag: Tag): number => {
      let best = Infinity;
      for (let i = from; i < to; i++)
        if (!this.used[i] && this.has(i, tag)) best = Math.min(best, Math.abs(i - n.at));
      return best;
    };
    const advance = near("advance");
    const wage = near("wage");
    const ok = !this.refused(from, to) && this.find(0, this.atoms.length, "back", "deduct") < 0;
    if (advance < Infinity || wage < Infinity)
      return { kind: advance <= wage ? "advance" : "wage", item: null, sure: ok };
    if (carry === "advance" || carry === "wage") return { kind: carry, item: null, sure: ok };
    // রহিম পাঁচশো দিছে: he gave it. রহিমরে পাঁচশো দিছি: he got it.
    const gave =
      who.some((p) => !p.receiver && !p.owner) && verb(THEY_GAVE) && !verb(I_GAVE) && !verb(TAKE);
    const back = this.find(0, this.atoms.length, "back", "deduct") >= 0 || this.refused(from, to);
    return { kind: "paid", item: null, sure: !gave && !back };
  }

  /** টাকা দেই নাই, নিছে না: money that did not change hands. */
  private refused(from: number, to: number): boolean {
    for (let i = from; i < to; i++) {
      if (this.used[i]) continue;
      const w = this.word(i);
      if (NOT_GIVEN.has(w) || DENIED.test(w)) return true;
      if (
        (GIVE.test(w) || TAKE.test(w) || WORK.test(w) || STILL.test(w)) &&
        NOT.has(this.word(i + 1)) &&
        !(this.atoms[i + 1] as Atom).stop
      )
        return true;
      if (w === "ন" && (GIVE.test(this.word(i + 1)) || TAKE.test(this.word(i + 1)))) return true;
    }
    return false;
  }

  /** A thing that is on no list. It is still what the money went to. */
  private mystery(from: number, to: number): string | null {
    for (let i = from; i < to; i++)
      if (!this.used[i] && !isPlain(this.atoms[i] as Atom)) return this.said(i, i + 1);
    return null;
  }
}

function heardJoined(text: string): number | null {
  const a: Atom = {
    text,
    sounds: soundsOf(text),
    from: 0,
    to: text.length,
    glued: false,
    stop: false,
  };
  const n = numberGap(text) < 1.2 ? heardNumber([a], 0, () => false) : null;
  return n && n.end === 1 ? n.value : null;
}

const VALUES = ["amount", "pieces", "hours"] as const;
const numberOf = (e: DraftEntry): FactoryNumber | null => e.amount ?? e.pieces ?? e.hours;

/** Two texts of one line. What they agree on stays, and where they differ, both answers are offered. */
function agree(all: Draft[]): Draft {
  const doubts = (d: Draft): number =>
    d.lost.length * 2 +
    d.entries.reduce((t, e) => {
      const n = numberOf(e);
      return (
        t +
        (n && !n.sure ? 1 : 0) +
        (e.worker && !e.worker.sure ? 1 : 0) +
        (e.noWorker ? 1 : 0) +
        (e.kindSure ? 0 : 1)
      );
    }, 0);
  const order = [...all].sort(
    (a, b) => b.entries.length - a.entries.length || doubts(a) - doubts(b),
  );
  const best = structuredClone(order[0] as Draft);
  const group = (k: FactoryKind): string => (k === "advance" || k === "wage" ? "paid" : k);
  for (const other of order.slice(1)) {
    best.entries.forEach((e, i) => {
      const same = other.entries.find(
        (o) =>
          group(o.kind) === group(e.kind) && o.worker?.id != null && o.worker.id === e.worker?.id,
      );
      const o =
        same ?? (other.entries.length === best.entries.length ? other.entries[i] : undefined);
      const mine = numberOf(e);
      if (!o) {
        if (mine) mine.sure = false;
        else if (e.worker) e.worker.sure = false;
        return;
      }
      for (const f of VALUES) {
        const a = e[f];
        const b = o[f];
        if (!a) continue;
        if (!b || a.value !== b.value || a.to !== b.to) {
          a.sure = false;
          if (b && !a.others.includes(b.value) && b.value !== a.value) a.others.unshift(b.value);
        } else if (b.sure && !a.sure && a.to === undefined)
          Object.assign(a, { sure: true, others: [] });
      }
      if (e.worker && o.worker) {
        if (e.worker.id === o.worker.id && e.worker.id !== null) {
          if (o.worker.sure) Object.assign(e.worker, { sure: true, others: [] });
        } else {
          const own = e.worker.id;
          if (own === null && o.worker.id !== null) e.worker = { ...o.worker, sure: false };
          else {
            e.worker.sure = false;
            if (o.worker.id !== null && !e.worker.others.includes(o.worker.id))
              e.worker.others.push(o.worker.id);
          }
        }
      } else if (!e.worker && o.worker && e.kind !== "expense" && e.kind !== "received") {
        e.worker = { ...o.worker, sure: false };
        e.noWorker = false;
      } else if (e.worker && !o.worker) e.worker.sure = e.worker.sure && e.worker.heard.length > 0;
      if (group(e.kind) !== group(o.kind)) e.kindSure = false;
      else if (e.kind === "paid" && o.kind !== "paid") e.kind = o.kind;
    });
    if (other.entries.length !== best.entries.length) best.lost.push("");
  }
  best.lost = [...new Set([...best.lost, ...order.slice(1).flatMap((d) => d.lost)])];
  return best;
}

const KIND_NAMES: Record<FactoryKind, string> = {
  advance: "অগ্রিম",
  wage: "বেতন বা মজুরি",
  paid: "অন্য কারণে দেওয়া",
  pieces: "কাজের পিস",
  overtime: "ওভারটাইম",
  absent: "আসেনি",
  present: "এসেছে",
  expense: "খরচ",
  received: "টাকা এসেছে",
};
const UNIT = { amount: "টাকা", pieces: "পিস", hours: "ঘণ্টা", rate: "টাকা" } as const;

function ask(d: Draft, roster: Roster): FactoryReading {
  const questions: FactoryQuestion[] = [];
  const entries = d.entries.map((e, entry): FactoryEntry => {
    const { kindSure, noWorker, ...rest } = e;
    const before = questions.length;
    const w = e.worker;
    if (w && !w.sure) {
      const ids = [...(w.id === null ? [] : [w.id]), ...w.others];
      const choices = ids.map((id) => ({ label: roster.name(id), value: id }));
      const text = !ids.length
        ? `"${w.heard}" নামে তালিকায় কেউ নেই। কার কথা বলছেন?`
        : ids.length === 1
          ? `${roster.name(ids[0] as string)}, ঠিক তো?`
          : `কার কথা বলছেন? ${ids.map((id) => roster.name(id)).join(" না ")}?`;
      questions.push({ about: "worker", entry, text, choices });
    } else if (noWorker)
      questions.push({ about: "worker", entry, text: "কার কথা বলছেন?", choices: [] });
    for (const f of ["amount", "pieces", "hours", "rate"] as const) {
      const n = e[f];
      if (!n || n.sure) continue;
      const all = [n.value, ...(n.to === undefined ? [] : [n.to]), ...n.others];
      const values = [...new Set(all)].slice(0, 4);
      const say = values.map((v) => `${two(v)} ${UNIT[f]}`);
      questions.push({
        about: f,
        entry,
        text: values.length > 1 ? `ঠিক কত? ${say.join(" না ")}?` : `${say[0]}, ঠিক তো?`,
        choices: values.map((v, i) => ({ label: say[i] as string, value: v })),
      });
    }
    if (!kindSure) {
      const kinds: FactoryKind[] =
        e.kind === "absent" || e.kind === "present"
          ? ["absent", "present"]
          : e.kind === "expense"
            ? ["expense", "paid", "received"]
            : ["paid", "received"];
      questions.push({
        about: "kind",
        entry,
        text: e.kind === "absent" || e.kind === "present" ? "এসেছে, না আসেনি?" : "এই টাকা কীসের?",
        choices: kinds.map((k) => ({ label: KIND_NAMES[k], value: k })),
      });
    }
    return { ...rest, sure: questions.length === before };
  });
  const unclear = [...new Set(d.lost)].filter(Boolean);
  if (d.lost.length || !entries.length)
    questions.push({
      about: "line",
      entry: null,
      text: unclear.length
        ? `${unclear
            .slice(0, 3)
            .map((w) => `"${w}"`)
            .join(", ")} কথাটা বুঝিনি। লাইনটা দেখে নিন।`
        : entries.length
          ? "সব কথা মেলেনি। লাইনটা একবার দেখে নিন।"
          : "বোঝা যায়নি। আবার বলুন।",
      choices: [],
    });
  return { entries, questions, unknown: d.unknown, sure: questions.length === 0 };
}
