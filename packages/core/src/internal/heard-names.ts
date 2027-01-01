// Finds a worker of this factory in what a speech recogniser wrote: শেফালিরে, শেফ আলী, রুবেলক.
// It only ever answers with people on the list, and says when two of them fit.

import { soundGap, soundsOf } from "./hearing.js";
import { SURE } from "./heard-numbers.js";

export interface Worker {
  id: string;
  /** The full name, in Bangla or English letters. */
  name: string;
  /** Other names people use on the floor: a nickname, "লম্বা করিম". */
  aka?: readonly string[];
}

export interface HeardName {
  /** Best first. More than one means nobody can tell from the name. */
  ids: string[];
  /** How many words it took. */
  length: number;
  cost: number;
  /** How much further the next worker is. */
  lead: number;
  /** রহিমকে, রহিমরে: something is given to this person. */
  receiver: boolean;
  /** রহিমের */
  owner: boolean;
}

const set = (s: string): Set<string> => new Set(s.normalize("NFC").split(/\s+/));
const HONOUR = set(
  "মোঃ মো মোহাম্মদ মুহাম্মদ মোহাম্মাদ মোছাঃ মোছা মোসাম্মৎ মোসাঃ মিসেস জনাব শ্রী md mohammad mohammed muhammad mst mosammat mr mrs miss",
);
/** Said together with the next name: আব্দুল করিম, আবুল কালাম. */
const FIRST_HALF = set(
  "আব্দুল আবদুল আব্দুর আবদুর আব্দুস আবদুস আবুল আবু শাহ নূর নুর সৈয়দ শেখ কাজী বিবি উম্মে abdul abdur abdus abul abu shah nur noor syed sheikh kazi",
);
const FAMILY = set(
  "উদ্দিন উদ্দীন আক্তার আখতার বেগম খাতুন হোসেন হোসাইন হোসেইন মিয়া মিঞা রহমান ইসলাম আলী আলি আলম রানা সুলতানা সিদ্দিকা সিদ্দিক বানু দাস হাওলাদার পারভীন পারভিন রেজা শেখ রানী রাণী খলিল খান চৌধুরী সরকার মোল্লা শিকদার সিকদার তালুকদার মন্ডল মণ্ডল প্রামানিক গাজী ফকির কাজী বিশ্বাস রায় সাহা ঘোষ পাল শীল কর্মকার হক আহমেদ আহম্মেদ আহমদ মাহমুদ জাহান নেছা নেসা খানম বিবি ভূঁইয়া ভূইয়া ব্যাপারী বেপারী মাতব্বর মৃধা হাসান কবির " +
    "uddin akter akhter aktar begum khatun hossain hossen hosen mia miah rahman islam ali alam rana sultana siddika siddique banu das howlader parvin reza sheikh rani khan chowdhury sarkar molla sikder talukder mondal gazi haque hoque ahmed mahmud jahan khanam bibi bhuiyan hasan kabir",
);

const CALLED = set("রানা খলিল কবির হাসান রেজা জাহান সুলতানা rana khalil kabir hasan reza");

/** Endings, longest first. "to" is কে, রে; "of" is র, ের; "by" is ে, য়. */
const ENDINGS: readonly (readonly [string, "to" | "of" | "by" | ""])[] = (
  [
    ["েরেও", "to"], ["েরেই", "to"], ["কেও", "to"], ["কেই", "to"], ["রেও", "to"], ["রেই", "to"],
    ["েরে", "to"], ["দেরকে", "to"], ["রও", "of"], ["েরও", "of"], ["কে", "to"], ["রে", "to"],
    ["ের", "of"], ["এর", "of"], ["র", "of"], ["ক", "to"], ["ে", "by"], ["য়", "by"],
    ["য়ে", "by"], ["য়ের", "of"], ["েও", "by"], ["য়ও", "by"], ["রি", "to"], ["ির", "of"], ["ি", "by"],
    ["োরে", "to"], ["োক", "to"], ["রা", ""], ["গো", "of"], ["ের", "of"], ["ত", ""], ["ও", ""], ["ই", ""], ["রতুন", ""],
    // সালমারে comes back as সালমারের or সালমারেক, and রাশেদারে as রাশেদাড়ে.
    ["রের", "to"], ["েরের", "to"], ["রেক", "to"], ["ড়ে", "to"], ["ড়ের", "to"], ["কের", "to"], ["তুন", ""],
    // মর্জিনায় as মর্জিনাজের, লাকি as লাকিড, নাসিমার as নাসিমাগ.
    ["জের", "of"], ["দের", "of"], ["ডে", "to"], ["ড", ""], ["গ", "of"], ["ট", ""], ["", ""],
  ] as const
).map(([e, m]) => [e.normalize("NFC"), m] as const); // prettier-ignore
const BENT_ENDINGS = new Set(
  ["রের", "েরের", "রেক", "ড়ে", "ড়ের", "কের", "জের", "দের", "ডে", "ড", "গ", "ট"].map((e) =>
    e.normalize("NFC"),
  ),
);
const LOOSE_ENDINGS = new Map<string, "to" | "of">([
  ["কে", "to"],
  ["রে", "to"],
  ["ক", "to"],
  ["কেই", "to"],
  ["রেই", "to"],
  ["কেও", "to"],
  ["রেও", "to"],
  ["রি", "to"],
  ["এর", "of"],
  ["র", "of"],
]);

/** The most that a name may be off to be offered, for each of its sounds. */
const FAR = 0.34;

interface Form {
  id: string;
  sounds: string;
  text: string;
  /** Extra cost of a weaker way to name someone, such as only the family name. */
  base: number;
  /** Only when a letter is doubled: জসিম্মা is জসিম, but সেলিমা is someone else. */
  doubled?: boolean;
}

export class Roster {
  private readonly forms: Form[] = [];
  /** First names on their own, to see a longer name that was cut: শাহিন ও for শাহিনুর. */
  private readonly texts = new Set<string>();

  constructor(readonly workers: readonly Worker[]) {
    for (const w of workers) {
      const add = (text: string, base: number): void => {
        const t = text.normalize("NFC").toLowerCase();
        const sounds = soundsOf(t.replace(/\s/g, ""));
        if (sounds.length < 2) return;
        const had = this.forms.find((f) => f.id === w.id && f.sounds === sounds);
        if (had) had.base = Math.min(had.base, base);
        else this.forms.push({ id: w.id, sounds, text: t.replace(/\s/g, ""), base });
        this.texts.add(t.replace(/\s/g, ""));
      };
      for (const a of w.aka ?? []) add(a, 0);
      const all = w.name
        .normalize("NFC")
        .toLowerCase()
        .split(/[\s.,]+/)
        .filter(Boolean);
      const parts = all.filter((p) => !HONOUR.has(p));
      if (!parts.length) parts.push(...all);
      add(parts.join(" "), 0);
      const [first = "", second] = parts;
      const pair = second !== undefined && FIRST_HALF.has(first);
      if (pair) {
        add(`${first} ${second}`, 0);
        // করিম for আব্দুল করিম, but নূর alone is only half of নূর নাহার.
        add(second, 0);
        add(first, 0.3);
      } else add(first, 0);
      if (/^শাহ$/.test(first) && second) add(`শা ${second}`, 0);
      parts.slice(pair ? 2 : 1).forEach((p) =>
        // Many people are called রানা or খলিল by their second name, and nobody by উদ্দিন.
        add(p, !FAMILY.has(p) ? 0.1 : CALLED.has(p) ? 0.3 : 0.4),
      );
      // মিজান for মিজানুর
      for (const [tail] of [["ur"], ["ul"]] as const) {
        const s = soundsOf(pair ? second : first);
        if (s.endsWith(tail) && s.length > 4)
          this.forms.push({ id: w.id, sounds: s.slice(0, -2), text: "", base: 0.35 });
      }
    }
    // মিজান is safe for মিজানুর when nobody else is called that.
    for (const f of this.forms)
      if (f.text === "" && !this.forms.some((g) => g.id !== f.id && g.sounds.startsWith(f.sounds)))
        f.base = 0.2;
    // The way a villager says a name: সুমইন্না for সুমন, জসিম্মা for জসিম, হাফিজ্যা for হাফিজ. In Noakhali
    // ফারুক is হারুক, and in Rangpur রহিম is অহিম.
    const full = new Set(this.forms.map((f) => f.sounds));
    const also = (f: Form, sounds: string, base: number): void => {
      if (!full.has(sounds))
        this.forms.push({
          id: f.id,
          sounds,
          text: "",
          base: Math.max(f.base, base),
          doubled: sounds.endsWith(`${f.sounds.slice(1)}a`),
        });
    };
    for (const f of [...this.forms]) {
      if (f.base > 0 && f.text !== "") continue;
      const m =
        /^(.*[aeou])([^aeiouA])$/.exec(f.sounds) ?? /^(.+[^aeiouA])([^aeiouA])$/.exec(f.sounds);
      const said = [f.sounds];
      if (f.sounds.length > 3 && /[^aeiouA]$/.test(f.sounds))
        said.push(`${f.sounds}a`, `${f.sounds}A`);
      if (m) said.push(`${m[1]}i${m[2]}a`, `${m[1]}i${m[2]}A`);
      // রুবেলা is a bent রুবিনা as often as a long রুবেল, when both work here.
      const twin = this.forms.some(
        (g) =>
          g.id !== f.id &&
          g.base === 0 &&
          g.sounds.endsWith("a") &&
          g.sounds.length === f.sounds.length + 1 &&
          g.sounds.startsWith(f.sounds.slice(0, 3)),
      );
      said.forEach((x, k) => {
        if (k) also(f, x, twin && x === `${f.sounds}a` ? 0.4 : 0.1);
        if (/^[fp][aeiou]/.test(x)) also(f, `h${x.slice(1)}`, 0.2);
        if (x.length > 4 && /^r[aeiou]/.test(x)) also(f, x.slice(1), 0.2);
        else if (x.length > 4 && x.startsWith("r")) also(f, `o${x.slice(1)}`, 0.2);
      });
    }
  }

  /** Every way to cut an ending off the last word. */
  private stems(text: string): (readonly [string, "to" | "of" | "by" | ""])[] {
    return ENDINGS.filter(([e]) => text.endsWith(e) && text.length - e.length > 1).map(
      ([e, m]) => [e ? text.slice(0, -e.length) : text, m] as const,
    );
  }

  /** The worker named by the words that start at i. */
  at(
    tokens: readonly { text: string; stop: boolean }[],
    i: number,
    everyday: (word: string) => boolean,
  ): HeardName | null {
    let best: (HeardName & { gain: number }) | null = null;
    let text = "";
    for (let j = i; j < tokens.length && j < i + 3; j++) {
      const t = tokens[j] as { text: string; stop: boolean };
      if (j > i && t.stop) break;
      if (/\d/.test(t.text)) break;
      const loose = j > i ? LOOSE_ENDINGS.get(t.text) : undefined;
      // A plain word is not part of a name, except the family names that are also words.
      const plain =
        everyday(t.text) &&
        !this.stems(t.text).some(([s]) => this.texts.has(s) || (j > i && FAMILY.has(s)));
      if (!loose && plain && (j === i || !best)) break;
      if (!loose && plain) break;
      const before = text;
      text += t.text;
      const cuts = loose
        ? ([[before, loose]] as const)
        : this.stems(text).filter(([s]) => j > i || !everyday(s) || this.texts.has(s));
      const found = new Map<string, { cost: number; how: string; size: number }>();
      for (const [stem, how] of cuts) {
        const sounds = soundsOf(stem);
        if (sounds.length < 2) continue;
        const most =
          sounds.length < 3 ? 0 : sounds.length < 4 ? 0.45 : Math.min(1.1, 0.19 * sounds.length);
        const doubled = /([\u0995-\u09B9])\u09CD\1/.test(stem);
        for (const f of this.forms) {
          if (f.doubled && !doubled) continue;
          let cost = soundGap(sounds, f.sounds, most) + f.base;
          if (stem === f.text) cost = f.base;
          // An ending that nobody says: only trusted on a name that fits as it is.
          else if (cost > f.base && BENT_ENDINGS.has(text.slice(stem.length))) cost += 0.2;
          if (cost > most + f.base) continue;
          // The first sound is the one people and recognisers get right.
          if (
            sounds[0] !== f.sounds[0] &&
            soundGap(sounds[0] as string, f.sounds[0] as string) > 0.5
          )
            cost += 0.3;
          const had = found.get(f.id);
          if (!had || cost < had.cost) found.set(f.id, { cost, how, size: f.sounds.length });
          // মনিরে is "by Monir", or মনিরারে with a lost আ.
          if (how === "by" && f.sounds === sounds + "a" && !/([\u0995-\u09B9])\1$/.test(stem))
            found.set(f.id, { cost: 0.2, how: "to", size: f.sounds.length });
        }
      }
      if (!found.size) continue;
      const ranked = [...found].sort((a, b) => a[1].cost - b[1].cost);
      const [, top] = ranked[0] as (typeof ranked)[number];
      const ids = ranked.filter(([, r]) => r.cost < top.cost + 0.35).map(([id]) => id);
      const heard = cuts.map(([stem]) => soundsOf(stem)).filter((x) => x.length > 1);
      const lead =
        Math.min(
          2,
          ...this.forms
            .filter((f) => f.id !== ids[0] && f.base < 0.35)
            .map((f) => Math.min(...heard.map((h) => soundGap(h, f.sounds, 2))) + f.base),
        ) - top.cost;
      const gain = top.size * 0.2 - top.cost;
      if (!best || gain > best.gain || (loose && before && gain >= best.gain - 0.01))
        best = {
          ids,
          length: j - i + 1,
          cost: Math.round(top.cost * 1000) / 1000,
          lead,
          receiver: top.how === "to",
          owner: top.how === "of",
          gain,
        };
    }
    if (!best) return null;
    // "শাহিন ও" may be the start of শাহিনুর.
    const next = tokens[i + best.length];
    const said = tokens.slice(i, i + best.length).map((t) => t.text);
    // শাহীনয়ের: nobody puts য়ের after a consonant, so this may be শাহিনুরের.
    const odd = /^(.*[\u0995-\u09B9])\u09DF|^(.*[\u0995-\u09B9])\u09AF\u09BC/.exec(said.join(""));
    if ((next?.text === "ও" || odd) && best.cost <= SURE) {
      const own = soundsOf(odd?.[1] ?? odd?.[2] ?? said.join(""));
      for (const f of this.forms)
        if (f.sounds.startsWith(own + "u") && !best.ids.includes(f.id)) best.ids.push(f.id);
    }
    const { ids, length, cost, lead, receiver, owner } = best;
    return { ids, length, cost, lead, receiver, owner };
  }

  /**
   * The workers whose names sound most like these words, nearest first, when none of them is near enough to
   * believe: তালামকে is no one here, and কালাম works here. Only for the buttons of a question.
   */
  nearest(heard: readonly string[]): { id: string; cost: number }[] {
    const best = new Map<string, number>();
    for (const text of heard)
      for (const [stem] of this.stems(text)) {
        const sounds = soundsOf(stem);
        if (sounds.length < 3) continue;
        for (const f of this.forms) {
          if (f.doubled || f.sounds.length < 3) continue;
          const long = Math.max(sounds.length, f.sounds.length);
          const cost = (soundGap(sounds, f.sounds, long * FAR) + f.base * 1.5) / long;
          if (cost <= FAR && cost < (best.get(f.id) ?? Infinity)) best.set(f.id, cost);
        }
      }
    return [...best].map(([id, cost]) => ({ id, cost })).sort((a, b) => a.cost - b.cost);
  }

  name(id: string): string {
    return this.workers.find((w) => w.id === id)?.name ?? id;
  }
}
