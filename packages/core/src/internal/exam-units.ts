/** Units of measurement in English and Bangla, so that 5 cm and ০.০৫ মিটার are the same length. */

/** How often each base unit is in it: m, kg, s, A, K, mol, cd, month, taka. */
export interface Unit {
  factor: number;
  /** Added after the factor, for temperatures. */
  plus: number;
  size: readonly number[];
}

const BASE = ["m", "kg", "s", "A", "K", "mol", "cd", "month", "taka"] as const;
const size = (text: string): number[] => {
  const out = BASE.map(() => 0);
  for (const part of text.split(" ").filter(Boolean)) {
    const [, name, times] = /^([a-zA-Z]+)(-?\d+)?$/.exec(part) as RegExpExecArray;
    out[BASE.indexOf(name as (typeof BASE)[number])] = Number(times ?? 1);
  }
  return out;
};

/** factor | base units | ways to write it. A star means that k, m, μ and so on can go in front. */
const TABLE = `
1 | m | m* মিটার* মি
0.01 | m | সেমি
0.001 | m | মিমি
1000 | m | কিমি
1e-10 | m | Å angstrom অ্যাংস্ট্রম
9.4607e15 | m | ly আলোকবর্ষ
0.001 | kg | g* গ্রাম* গ্রা
1 | kg | কেজি
1000 | kg | tonne টন
1.66054e-27 | kg | u amu
1 | s | s* sec second seconds সেকেন্ড* সে
60 | s | min minute minutes মিনিট
3600 | s | h hr hour hours ঘণ্টা ঘন্টা ঘ
86400 | s | day days দিন
1 | month | month months মাস
12 | month | year years বছর
1 | A | A* ampere amp অ্যাম্পিয়ার* এম্পিয়ার
1 | K | K kelvin কেলভিন
1 | mol | mol* mole moles মোল*
1 | cd | cd candela ক্যান্ডেলা
1 | kg m s-2 | N* newton নিউটন*
1e-5 | kg m s-2 | dyne ডাইন
1 | kg m2 s-2 | J* joule জুল*
4.184 | kg m2 s-2 | cal* calorie ক্যালরি* ক্যালোরি*
1.602177e-19 | kg m2 s-2 | eV* ইলেকট্রনভোল্ট
3.6e6 | kg m2 s-2 | kWh কিলোওয়াটঘণ্টা
1 | kg m2 s-3 | W* watt ওয়াট*
746 | kg m2 s-3 | hp
1 | kg m-1 s-2 | Pa* pascal প্যাসকেল* প্যাসকাল*
101325 | kg m-1 s-2 | atm
133.322 | kg m-1 s-2 | mmHg
1e5 | kg m-1 s-2 | bar
1 | A s | C* coulomb কুলম্ব*
1 | kg m2 s-3 A-1 | V* volt ভোল্ট*
1 | kg m2 s-3 A-2 | Ω* ohm ওহম* ও'ম
1 | kg-1 m-2 s3 A2 | S siemens
1 | kg-1 m-2 s4 A2 | F* farad ফ্যারাড*
1 | kg s-2 A-1 | T* tesla টেসলা*
1 | kg m2 s-2 A-1 | Wb* weber ওয়েবার*
1 | kg m2 s-2 A-2 | H* henry হেনরি*
1 | s-1 | Hz* hertz হার্জ*
1 | s-1 | Bq* becquerel বেকেরেল*
1 | m-1 | D dioptre diopter ডায়াপ্টার
0.001 | m3 | L* l* litre liter লিটার* লি
1e-6 | m3 | cc সিসি
1000 | mol m-3 | M মোলার
0.01 | | % শতাংশ percent
1 | | rad radian রেডিয়ান
0.017453292519943295 | | ° deg degree degrees ডিগ্রি
1 | taka | taka tk Tk BDT ৳ টাকা
0.01 | taka | paisa পয়সা
`;
const PREFIX: readonly [string, number][] = [
  ["কিলো", 1e3],
  ["মেগা", 1e6],
  ["গিগা", 1e9],
  ["ডেসি", 0.1],
  ["সেন্টি", 0.01],
  ["মিলি", 1e-3],
  ["মাইক্রো", 1e-6],
  ["ন্যানো", 1e-9],
  ["k", 1e3],
  ["M", 1e6],
  ["G", 1e9],
  ["d", 0.1],
  ["c", 0.01],
  ["m", 1e-3],
  ["μ", 1e-6],
  ["n", 1e-9],
  ["p", 1e-12],
];

const UNITS = new Map<string, Unit>();
for (const line of TABLE.trim().normalize("NFC").split("\n")) {
  const [factor, base, names] = line.split("|").map((x) => x.trim()) as [string, string, string];
  for (const raw of names.split(" ")) {
    const name = raw.replace("*", "");
    const unit = { factor: Number(factor), plus: 0, size: size(base) };
    UNITS.set(name, unit);
    if (raw === name) continue;
    const bangla = /[\u0980-\u09FF]/.test(name);
    for (const [prefix, times] of PREFIX) {
      const key = prefix.normalize("NFC") + name;
      if (/[\u0980-\u09FF]/.test(prefix) === bangla && !UNITS.has(key))
        UNITS.set(key, { ...unit, factor: unit.factor * times });
    }
  }
}
const KELVIN = size("K");
for (const name of ["°C", "ডিগ্রি সেলসিয়াস", "সেলসিয়াস", "°সে", "ডিগ্রি সে"])
  UNITS.set(name.normalize("NFC"), { factor: 1, plus: 273.15, size: KELVIN });
for (const name of ["°F", "ফারেনহাইট", "ডিগ্রি ফারেনহাইট"])
  UNITS.set(name.normalize("NFC"), { factor: 5 / 9, plus: 459.67 * (5 / 9), size: KELVIN });

/** Words that count things, and words for a year. They say nothing that the number does not. */
const COUNTERS = new Map<string, "count" | "year">([
  ..."টি টা খানা জন বার গুণ".split(" ").map((x) => [x, "count"] as const),
  ..."সাল সালে সালের খ্রি খ্রিস্টাব্দ খ্রিস্টাব্দে খ্রিষ্টাব্দ খ্রিষ্টাব্দে"
    .split(" ")
    .map((x) => [x, "year"] as const),
]);

export const sameKind = (a: Unit, b: Unit): boolean => a.size.every((x, i) => x === b.size[i]);

/** "count" for words such as টি and জন, "year" for সাল, undefined for what is not a unit. */
export function readUnit(input: string): Unit | "count" | "year" | undefined {
  const text = input
    .replace(/\s+/g, " ")
    .replace(/([\u0980-\u09FF])\.(?=[\u0980-\u09FF]|$|[\s/])/g, "$1") // সে.মি.
    .replace(/বর্গ\s?(\S+)/g, "$1^2")
    .replace(/ঘন\s?(?=মি|সে|ডেসি)(\S+)/g, "$1^3")
    .replace(/square (\S+)/g, "$1^2")
    .replace(/cubic (\S+)/g, "$1^3")
    .replace(/\s*(?:প্রতি|per)\s*/g, "/")
    // ms^-1 is metres per second. A millisecond is not written with a power below zero.
    .replace(/(^|[^A-Za-z])(k?m)(s|h)(?=\^\(?-)/g, "$1$2 $3")
    .trim();
  const counter = COUNTERS.get(text);
  if (counter) return counter;
  const direct = UNITS.get(text);
  if (direct) return direct;

  let factor = 1;
  const sizes = BASE.map(() => 0);
  let sign = 1;
  let rest = text;
  let first = true;
  while (rest !== "") {
    const join = /^\s*([/*]?)\s*(\(?)/.exec(rest) as RegExpExecArray;
    if (first && join[1] !== "") return undefined;
    // In J/(kg K), and in J/kg K as people write it, all that comes after the line is below it.
    if (join[1] === "/") {
      if (sign < 0) return undefined;
      sign = -1;
    }
    rest = rest.slice(join[0].length);
    const part = /^([^\s/*^()\d-]+)(?:\^?\(?(-?\d)\)?|(\s?(?:স্কয়ার|squared)))?\)?/.exec(rest);
    if (!part) return undefined;
    let unit = UNITS.get(part[1] as string);
    if (!unit) {
      // Nm and Jkg^-1: two units without a space. The power belongs to the second one.
      const name = part[1] as string;
      const cut = [...name].findIndex(
        (_, i) => i > 0 && UNITS.has(name.slice(0, i)) && UNITS.has(name.slice(i)),
      );
      if (cut < 0) return undefined;
      rest = `${name.slice(0, cut)} ${rest.slice(cut)}`;
      part[0] = name.slice(0, cut);
      part[2] = part[3] = undefined as unknown as string;
      unit = UNITS.get(part[0]) as Unit;
    }
    if (unit.plus !== 0) return undefined;
    const times = sign * (part[3] ? 2 : Number(part[2] ?? 1));
    factor *= unit.factor ** times;
    unit.size.forEach((n, i) => (sizes[i] = (sizes[i] as number) + n * times));
    rest = rest.slice(part[0].length);
    first = false;
  }
  return first ? undefined : { factor, plus: 0, size: sizes };
}
