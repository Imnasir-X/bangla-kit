import { describe, expect, it } from "vitest";
import { checkExamAnswer, checkReaction, EXAM_REASONS } from "../src/exam.js";

/** key | answer | result and why */
const table = (s: string): [string, string, string, string][] =>
  s
    .trim()
    .split("\n")
    .map((l) => l.split("|").map((x) => x.trim()) as [string, string, string, string]);

const SUBJECTS: Record<string, string> = {
  "numbers and maths": `
৩৩.৩% | তেত্রিশ দশমিক তিন শতাংশ | right | same-value
১/৩ | এক তৃতীয়াংশ | right | same-value
২/৩ | দুই-তৃতীয়াংশ | right | same-value
০.৫ | অর্ধেক | right | same-value
১/২ | ৫০% | right | same-value
৩৩.৩% | ৩৩.৩ | unsure | unit-missing
৩৩.৩ | ১০০/৩ | right | rounded
১/৩ | ০.৩৩ | unsure | close
১/৩ | ০.৩৩৩৩৩৩৩৩৩৩ | right | same-value
১/৩ | ৩ | wrong | other-value
৭/৩ | ২ ১/৩ | right | same-value
১,২৫,০০০ | 125000 | right | same
১,২৫,০০০ টাকা | ৳ ১২৫০০০ | right | same-value
√১২ | ২√৩ | right | same-value
২√৩ | 3.46 | unsure | close
২√৩ | ৩√২ | wrong | other-value
\\frac{1}{2} | ১/২ | right | same-value
$\\sqrt{12}$ | 2√3 | right | same-value
x²+2x+1 | (x+1)^2 | right | same-value
x²+2x+1 | (x-1)^2 | wrong | other-value
2x+3y | 3y+2x | right | same-value
2x | x2 | unsure | not-read
2x | 2y | unsure | other-letters
x² | x2 | unsure | not-read
√(x²) | x | unsure | positive-only
x = 5 | 5 | right | same-value
5 | x = ৫ | right | same-value
x = 5 | x = -5 | wrong | other-value
x = 2, 3 | x = 3 বা x = 2 | right | same-value
x = 2, 3 | x = 2 | wrong | other-count
x = ±3 | 3, -3 | right | same-value
x = ±3 | 3 | wrong | other-count
{1, 2, 3} | {3, 2, 1} | right | same-value
(2, 3) | (3, 2) | wrong | other-value
(2, 3) | (2,3) | right | same-value
(2, 3) | x = 2, y = 3 | right | same-value
x = 2, y = 3 | y = 3, x = 2 | right | same-value
x = 2, y = 3 | x = 3, y = 2 | wrong | other-value
[2, 3) | [2, 3] | wrong | other-value
x²+y²=25 | y² = 25 - x² | right | same-value
x²+y²=25 | x²+y²=5 | wrong | other-value
y = 2x+1 | 2x - y + 1 = 0 | right | same-value
xy = 1 | y = 1/x | right | same-value
x² = 4 | x = 2 | wrong | other-value
x > 3 | 3 < x | right | same-value
x > 3 | x ≥ 3 | wrong | other-value
-3 < x < 3 | ¦x¦ < 3 | right | same-value
১:২ | ২:৪ | right | same-value
০.০০০০০১:১ | ০.০০০০০২:১ | wrong | other-value
১:২ | ২:১ | wrong | other-value
`,
  "higher maths": `
sin²x + cos²x | 1 | right | same-value
sin 2x | 2 sin x cos x | right | same-value
sin 2x | sin 2x cos x | wrong | other-value
sin 30° | 1/2 | right | same-value
sin^-1(1/2) | π/6 | right | same-value
৩০° | π/6 | right | same-value
৩০° | ৩০ | unsure | unit-missing
π/3 rad | 60° | right | same-value
log_2 8 | 3 | right | same-value
log₂8 | ৩ | right | same-value
ln x² | 2 ln x | unsure | positive-only
e^x + c | e^x + k | right | same-value
x²/2 + c | x²/2 | unsure | constant-missing
ln x + c | ln 2x + c | right | same-value
sin²x/2 + c | -cos²x/2 + c | right | same-value
3+4i | 4i+3 | right | same-value
dy/dx = 2x | 2x | right | same-value
x = (-b±√(b²-4ac))/2a | x = (-b-√(b²-4ac))/(2a), (-b+√(b²-4ac))/(2a) | right | same-value
1/2x | 1/(2x) | unsure | not-read
1/2x | x/2 | right | same-value
¦x-5¦ | 5-x | unsure | not-read
√((x-20)²) | 20-x | unsure | not-read
(e^x+e^-x)²/4 - (e^x-e^-x)²/4 | 1 | unsure | not-read
cot x | cos x/sin x | right | same-value
sec x cosec x | 1/(sin x cos x) | right | same-value
cos^-1 0 | π/2 | right | same-value
tan^-1 1 | π/4 | right | same-value
cot^-1 1 | 45° | right | same-value
sec^-1 2 | π/3 | right | same-value
cosec^-1 2 | π/6 | right | same-value
∛27 | 3 | right | same-value
∛(-8) | -2 | right | same-value
exp(x) | e^x | right | same-value
nPr = n!/(n-r)! | n!/r! | unsure | not-read
5!/3! | 20 | right | same-value
171! | 172! | unsure | not-read
(-3)! | 6 | unsure | not-read
1/0 | 5 | unsure | not-read
x_{1} + x_{2} | x₂ + x₁ | right | same-value
2x + | 2x | unsure | not-read
(2x | 2x | unsure | not-read
¦2x | 2x | unsure | not-read
sin^(2 x | sin² x | unsure | not-read
sin x/2 | sin(x/2) | right | same-value
2 3/1 | 5 | unsure | not-read
x # 2 | 2x | unsure | not-read
x^2 = 1, y^2 = 1 | y^2 = 1, x^2 = 1 | right | same-value
0 | sin π | right | same-value
0.1+0.2-0.3 | 0 | right | same-value
0 | 10^-19 | unsure | not-read
x > 10^3 | x > 10^4 | wrong | other-value
x > √2 | x > 1.41 | wrong | other-value
x > 10^-7 | x > 2×10^-7 | wrong | other-value
x² < 10^4 | -100 < x < 100 | right | same-value
x > 3 | x > 3 # 1 | unsure | not-read
x > 3 | y > 3 | unsure | other-letters
tan x | sin x/cos x | right | same-value
0^2 + 5 | 5 | right | same-value
0^x + 5 | 5 | right | same-value
0*x + 10^-10 | 0*x | unsure | not-read
(129)₂ | 5 | unsure | not-read
sin π/10^9 | 10^-19 | unsure | not-read
-x + y = 0 | y = x | right | same-value
sin x + y = 0 | y = -sin x | right | same-value
(x-1)² = 0 | 2(x-1)² = 0 | right | same-value
x² + y² = 0 # 1 | x = 1 + y | unsure | not-read
ln(0x) = 5y | 1/(0x) = y | unsure | not-read
2x + 3y = 5 | 2x + 3y | unsure | not-read
(2, 3) | 2, 3 | unsure | not-read
x > 3 | 5 | unsure | not-read
x = 1, y = 2 | x = 1, x = 1 | unsure | other-letters
5, 5 | 5, 6 | wrong | other-value
2x+ = 5y | 2x = 5y | unsure | not-read
(m+n | m+n | unsure | not-read
0i | 10^-10 i | unsure | not-read
2x = 2 | (x-1)(x-2)/(x-1) = 0 | unsure | not-read
A∪B | A∩B | unsure | not-read
∞ | -∞ | unsure | not-read
(1+i)² | 2i | right | same-value
√(-4) | 2i | right | same-value
2î + 3ĵ | 3j + 2i | right | same-value
5! | 120 | right | same-value
1/(1+√2) | √2 - 1 | right | same-value
(1010)₂ | 10 | unsure | other-base
(1010)₂ | (1010)2 | right | same-value
(1010)₂ | (1011)₂ | wrong | other-value
(A5)₁₆ | (165)_10 | unsure | other-base
`,
  physics: `
৫ সেমি | ০.০৫ মিটার | right | same-value
৫ সে.মি. | 5 cm | right | same-value
৫ সেমি | ৫ মিটার | wrong | other-value
৫ সেমি | ৫ | unsure | unit-missing
৫ কেজি | ৫ মিটার | wrong | other-unit
৯.৮ মি/সে² | 9.8 m/s^2 | right | same-value
৯.৮ মি/সে² | 9.8 ms^-2 | right | same-value
৯.৮ মি/সে² | ৯.৮ মিটার প্রতি সেকেন্ড স্কয়ার | right | same-value
৯.৮ মি/সে² | ৯.৮১ মি/সে² | right | rounded
৯.৮ মি/সে² | ৯.৮ মি/সে | wrong | other-unit
৩.০×১০^৮ m/s | 3 x 10^8 ms⁻¹ | right | same-value
৩.০×১০⁸ m/s | 299792458 m/s | right | rounded
৭২ কিমি/ঘণ্টা | ২০ মি/সে | right | same-value
F = 10 N | ১০ নিউটন | right | same-value
১০ N | F = ma = 10 N | right | same-value
১ kWh | ৩.৬×১০^৬ J | right | same-value
১০ J | ১০ N m | right | same-value
১০০ °C | ৩৭৩.১৫ K | right | same-value
৩৭ °C | ৯৮.৬ °F | right | same-value
২ বছর | ২৪ মাস | right | same-value
৫ Nm | ৫ N m | right | same-value
৪২০০ Jkg^-1K^-1 | ৪২০০ J/(kg K) | right | same-value
-1.6×10^-19 C | -3×10^-19 C | wrong | other-value
-1.6×10^-19 C | -1.6×10^-19 C | right | same
6.67×10^-11 | 6.67×10^-12 | wrong | other-value
hf = 6.63×10^-34 f | 6.63×10^-34 f | right | same-value
6.63×10^-34 f | 3.31×10^-34 f | wrong | other-value
F = 6.67×10^-11 m/r² | F r² = 6.67×10^-11 m | right | same-value
F r² = 6.67×10^-11 m | F r² = 3×10^-11 m | wrong | other-value
9.1×10^-31 kg | 1.67×10^-27 kg | wrong | other-value
৫ °C/m | ৫ K | unsure | not-read
৫ m/ | ৫ m | unsure | not-read
৫ m/s/s | ৫ m/s² | right | same-value
mgh | hgm | unsure | words
½mv² | mv²/2 | right | same-value
v² = u² + 2as | v = u + at | unsure | other-letters
উত্তর: ৫ মিটার হবে। | ৫ মিটার | right | same
4200 J/kg K | 4200 J kg^-1 K^-1 | right | same-value
১০ বর্গমিটার | 10 m² | right | same-value
১৫ জন | ১৫ | right | same-value
`,
  chemistry: `
H₂SO₄ | H2SO4 | right | same
H₂SO₄ | H_2SO_4 | right | same
H₂SO₄ | H2SO3 | wrong | other-formula
H₂SO₄ | h2so4 | unsure | letter-case
Ca(OH)2 | Ca(OH)₂ | right | same
SO₄²⁻ | SO4^2- | right | same
SO₄²⁻ | SO4 | wrong | other-formula
CuSO4·5H2O | CuSO4.5H2O | right | same
C2H5OH | CH3CH2OH | right | same-meaning
C2H5OH | CH3OCH3 | unsure | same-atoms
পানি | জল | right | same-meaning
H2O | পানি | unsure | name-and-formula
NaCl | KCl | wrong | other-formula
2H₂ + O₂ → 2H₂O | O2 + 2H2 = 2H2O | right | same
2H₂ + O₂ → 2H₂O | 4H2 + 2O2 -> 4H2O | right | same
2H₂ + O₂ → 2H₂O | H2 + O2 → H2O | wrong | not-balanced
2H₂ + O₂ → 2H₂O | C + O2 → CO2 | wrong | other-reaction
H2 + O2 → H2O | 2H2 + O2 → 2H2O | unsure | key-problem
Zn + 2HCl(aq) → ZnCl2 + H2↑ | Zn + 2HCl → ZnCl₂ + H₂ | right | same
Cu²⁺ + 2e⁻ → Cu | Cu^2+ + 2e- → Cu | right | same
Na+ | Na- | wrong | other-formula
Ca(OH] | Ca(OH)2 | unsure | not-read
CV | VC | unsure | same-atoms
2H₂ + O₂ → 2H₂O | H2O | unsure | not-read
HCl | HCI | unsure | letter-case
CO | Co | unsure | letter-case
1s² 2s² 2p⁶ 3s¹ | [Ne] 3s¹ | right | same
1s² 2s² 2p⁶ 3s¹ | 1s2 2s2 2p6 3s2 | wrong | other-value
জারণ | oxidation | right | same-meaning
জারণ | বিজারণ | wrong | other-term
`,
  biology: `
সালোকসংশ্লেষণ | Photosynthesis | right | same-meaning
মাইটোসিস | মিয়োসিস | wrong | other-term
৯:৩:৩:১ | 9 : 3 : 3 : 1 | right | same-value
মাইটোকন্ড্রিয়া | এটি কোষের শক্তিঘর | unsure | words
২৩ জোড়া | ৪৬ টি | unsure | not-read
ধমনী | ধমনি | right | same-meaning
AaBb | Aabb | wrong | other-term
AaBb | aAbB | right | same
A+ | A- | wrong | other-term
Homo sapiens | homo sapiens | right | same
XaY b | Xay b | unsure | other-letters
mA বেশি | MA বেশি | unsure | letter-case
`,
  "other subjects": `
ক | (ক) | right | same
ক | A | right | same
ক | খ | wrong | other-choice
৫ মিটার | খ) ৫ মিটার | right | same
খ) ৫ মিটার | ৫ মি | right | same-value
গ | ৫ মিটার | unsure | not-read
ক) ৫ | খ) ৫ | unsure | key-problem
i ও ii | i, ii | right | same
i ও ii | i, ii ও iii | wrong | other-choice
২৬ মার্চ ১৯৭১ | 26/03/1971 | right | same-value
২৬ মার্চ ১৯৭১ | ১৬ ডিসেম্বর ১৯৭১ | wrong | other-date
১৫০০ টাকা | ১,৫০০/- | right | same-value
১৯৫২ সাল | ১৯৫২ জন | unsure | not-read
১৯৭১ | ১৯৭১ সালে | right | same-value
রবীন্দ্রনাথ ঠাকুর | রবিন্দ্রনাথ ঠাকুর | unsure | spelling
রবীন্দ্রনাথ ঠাকুর | কাজী নজরুল ইসলাম | unsure | words
সত্য | মিথ্যা | wrong | other-term
force | ecorf | unsure | words
৫ |  | wrong | empty
`,
};

describe.each(Object.entries(SUBJECTS))("%s", (_, rows) => {
  // ¦ stands for | here, because | is between the columns.
  it.each(table(rows).map((r) => r.map((c) => c.replaceAll("¦", "|")) as typeof r))(
    "%s and %s: %s, %s",
    (key, answer, result, why) => {
      const got = checkExamAnswer(key, answer);
      expect(`${got.result} ${got.why}`).toBe(`${result} ${why}`);
      expect([got.note, got.noteBn]).toEqual(EXAM_REASONS[got.why]);
    },
  );
});

describe("counting the atoms of a reaction", () => {
  it("shows what is on each side", () => {
    expect(checkReaction("H₂ + O₂ → H₂O")).toEqual({
      balanced: false,
      atoms: [
        { element: "H", left: 2, right: 2 },
        { element: "O", left: 2, right: 1 },
      ],
    });
    expect(checkReaction("2KMnO4 + 16HCl → 2KCl + 2MnCl2 + 8H2O + 5Cl2")?.balanced).toBe(true);
    expect(checkReaction("MnO4^- + 8H^+ + 5e^- → Mn^2+ + 4H2O")?.balanced).toBe(true);
    expect(checkReaction("MnO4^- + 8H^+ + 3e^- → Mn^2+ + 4H2O")?.balanced).toBe(false);
    expect(checkReaction("E = mc^2")).toBeNull();
    expect(checkReaction("Xx2 + O2 → XxO")).toBeNull();
  });
});

describe("answers that are too long", () => {
  const many = (n: number, part: (i: number) => string): string =>
    Array.from({ length: n }, (_, i) => part(i + 1)).join(",");

  it("never cuts an answer and compares only the start", () => {
    const gap = " ".repeat(5000);
    expect(checkExamAnswer(`5${gap}6`, `5${gap}9`)).toMatchObject({
      result: "unsure",
      why: "not-read",
    });
  });

  it("leaves long lists to a person, quickly", () => {
    const start = performance.now();
    for (const part of [(i: number) => `x>${i}`, (i: number) => `x^2+y^2=${i}`]) {
      const list = many(100, part);
      expect(checkExamAnswer(list, `${list}1`).why).toBe("not-read");
    }
    expect(performance.now() - start).toBeLessThan(1000);
    expect(
      checkExamAnswer(
        many(15, (i) => `x>${i}`),
        "x>15",
      ).result,
    ).toBe("right");
  });
});

describe("settings", () => {
  it("allows a share of error when the teacher says so", () => {
    expect(checkExamAnswer("9.8", "10").result).toBe("wrong");
    expect(checkExamAnswer("9.8", "10", { tolerance: 0.05 })).toMatchObject({
      result: "right",
      why: "rounded",
    });
    expect(() => checkExamAnswer("1", "1", { tolerance: 5 })).toThrow(RangeError);
    expect(() => checkExamAnswer(1 as never, "1")).toThrow(TypeError);
    expect(() => checkReaction(1 as never)).toThrow(TypeError);
  });
});
