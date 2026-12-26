# Marking short exam answers

`checkExamAnswer()` in `bangla-kit/exam` compares a final answer with the answer key. It works for maths, higher maths,
physics, chemistry, biology and other subjects, in Bangla, English or a mix.

```ts
import { checkExamAnswer, checkReaction } from "bangla-kit/exam";

checkExamAnswer("১/৩", "এক তৃতীয়াংশ").result; // "right"
checkExamAnswer("৫ সেমি", "0.05 m").result; // "right"
checkExamAnswer("(x+1)²", "x² + 2x + 1").result; // "right"
checkExamAnswer("মাইটোসিস", "মিয়োসিস"); // { result: "wrong", why: "other-term", note, noteBn }
checkExamAnswer("মাইটোকন্ড্রিয়া", "কোষের শক্তিঘর").result; // "unsure"

checkReaction("H₂ + O₂ → H₂O"); // { balanced: false, atoms: [H 2 and 2, O 2 and 1] }
```

There are three results. **"wrong" is only given when both answers were understood.** Whatever is not certain is
"unsure", and a teacher must look at it. `why` says the reason, and `note` and `noteBn` say it in a sentence. The same
answer always gets the same result, and no AI model takes part.

## What it understands

| Subject       | The same answer                                                                                                                                |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Maths         | ১/২, ০.৫, ৫০% and অর্ধেক. √12 and 2√3. x = 2, 3 and x = 3 বা 2. x² + y² = 25 and y² = 25 − x². −3 < x < 3 and \|x\| < 3                        |
| Higher maths  | sin 2x and 2 sin x cos x. sin⁻¹(1/2) and 30°. (1+i)² and 2i. −ln cos x + c and ln sec x + c. log₂8 and 3. LaTeX such as `\frac{1}{2}`          |
| Physics       | ৯.৮ মি/সে² and 9.8 ms⁻². ৭২ কিমি/ঘণ্টা and ২০ মি/সে. 1.5 kJ and ১৫০০ জুল. 100 °C and 373.15 K. F = ma = 10 N and ১০ নিউটন                      |
| Chemistry     | H₂SO₄ and H2SO4. SO₄²⁻ and SO4^2-. C2H5OH and CH3CH2OH. 2H₂ + O₂ → 2H₂O and 4H2 + 2O2 = 4H2O. [Ne] 3s¹ and 1s² 2s² 2p⁶ 3s¹. জারণ and oxidation |
| Biology       | সালোকসংশ্লেষণ and photosynthesis. ৯:৩:৩:১ and 9 : 3 : 3 : 1. AaBb and aAbB, but not Aabb                                                       |
| Every subject | ক, (ক), ক) and A. i ও iii. ২৬ মার্চ ১৯৭১ and 26/03/1971. ১,২৫,০০০ টাকা and ৳125000. Bangla and English digits                                  |

## Good to know

- **It looks at the final answer only.** It does not read steps or reasoning, so it cannot mark part ঘ of a creative
  question, an essay or a proof.
- **A missing unit is "unsure".** So is a missing `+ c`. You decide whether that costs a mark.
- **Rounding.** 9.81 is right when the key says 9.8. The other way round is "unsure". Set `tolerance: 0.02` to allow 2%.
- **a/bc.** b/2a is read as b/(2a), and 1/2x as half of x. When the other reading would make the answer right, it is
  "unsure".
- **A name for a formula is "unsure"**, because the question may have asked for the formula: H2O and পানি.
- **Algebra is compared by trying numbers**, not by a proof. The same numbers are tried every time.
- **The key can be wrong too.** It finds a key with a reaction that is not balanced. It cannot find a wrong number.
- The list has about 250 groups of school terms. **No teacher has checked it yet**, and neither have the tests, which we wrote
  ourselves. It has not been tried on real students' answers. Matrices, vectors with arrows, structural drawings and
  graphs are not read.

Do not give a mark that counts without a teacher looking at the "unsure" and the "wrong" answers.
