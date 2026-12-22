import { describe, expect, it } from "vitest";
import { explainNameMatch, findNamePairs, matchNames, nameKeys } from "../src/index.js";
import { NAME_CLASSES } from "../src/names-data.js";

const codes = (a: string, b: string) => matchNames(a, b).reasons.map((r) => r.code);

describe("matchNames", () => {
  it.each([
    ["মোঃ রহিম উদ্দিন", "Md. Raheem Uddin"],
    ["মো: রহিম উদ্দিন", "Mohammad Rahim Uddin"],
    ["মোঃরহিম উদ্দিন", "MD RAHIM UDDIN"],
    ["মোছাঃ ফাতেমা খাতুন", "Mst. Fatema Khatun"],
    ["মোসাম্মৎ ফাতেমা খাতুন", "Fatema Khatoon"],
    ["এ কে এম ফজলুল হক", "A.K.M. Fazlul Haque"],
    ["একেএম ফজলুল হক", "AKM Fazlul Hoque"],
    ["নুর উদ্দিন আহমেদ", "Nuruddin Ahmed"],
    ["আব্দুর রহমান", "Abdurrahman"],
    ["ডাঃ জাফরুল্লাহ চৌধুরী", "Dr. Zafrullah Chowdhury"],
    ["ডাঃজাফরুল্লাহ চৌধুরী", "Zafrullah Chaudhury"],
    ["রবীন্দ্রনাথ ঠাকুর", "Rabindranath Thakur"],
    ["কাজী নজরুল ইসলাম", "Quazi Nazrul Islam"],
    ["আবদুর রহমান", "Rahman, Abdur"],
    ["শ্রী সুব্রত রায়", "Subrata Ray"],
    ["Md. Karim Hossain", "Mohammed Karim Hussain"],
    ["জসীম উদ্দীন", "Jashim Uddin"],
    ["ইয়াসমিন আক্তার", "Easmin Akhter"],
    ["ইউনুস আলী", "Eunus Ali"],
    ["ওয়াহিদুল ইসলাম", "Wahidul Islam"],
    ["ভূঁইয়া মোঃ জাকারিয়া", "Bhuiyan Md. Zakaria"],
    ["আনোয়ার হোসেন", "Anwar Hossain"],
    ["মোঃ আবদুল করিম", "M. A. Karim"],
    ["রহিম উদ্দিন", "রহীম উদ্দীন"],
    ["সংগীতা দাস", "সঙ্গীতা দাশ"],
    ["Séraphine D’Costa", "Seraphine DCosta"],
  ])("%s and %s are one name", (a, b) => {
    expect(matchNames(a, b).verdict).toBe("match");
  });

  it.each([
    ["নাসির আহমেদ", "Nazir Ahmed"],
    ["রহিম উদ্দিন", "Rahim Uddin Khan"],
    ["মোঃ শিরিন", "Mst. Shirin"],
    ["আরিফ আজাদ", "A. Azad"],
    ["মোঃ", "Md."],
    ["A. K. M.", "AKM"],
  ])("%s and %s need a person", (a, b) => {
    expect(matchNames(a, b).verdict).toBe("review");
  });

  it.each([
    ["রহিম উদ্দিন", "Karim Uddin"],
    ["রফিকুল ইসলাম", "Shafiqul Islam"],
    ["মোঃ করিম", "Karima Begum"],
    ["হাসান আলী", "Hossain Ali"],
    ["আব্দুল হাকিম", "Abdul Halim"],
    ["সালমা খাতুন", "Selina Khatun"],
    ["মোঃ রহিম", "Md. Karim"],
    ["শামীম আহমেদ", "Shamima Ahmed"],
    ["কামাল হোসেন", "Jamal Hossain"],
    ["আমিনুল ইসলাম", "Mominul Islam"],
    ["নাজমা বেগম", "Asma Begum"],
    ["রাশেদ খান", "Rashida Khan"],
    ["", "Rahim"],
    ["...", "123"],
  ])("%s and %s are different", (a, b) => {
    expect(matchNames(a, b).verdict).toBe("different");
  });

  it("says why", () => {
    expect(codes("মোঃ রহিম উদ্দিন", "Rahim Uddin")).toContain("missing");
    expect(codes("মোঃ শিরিন", "Mst. Shirin")).toContain("prefix-conflict");
    expect(codes("Mst. Shirin", "মোঃ শিরিন")).toContain("prefix-conflict");
    expect(codes("মরহুম আব্দুল করিম", "Abdul Karim")).toContain("late");
    expect(codes("Abdul Karim", "Late Abdul Karim")).toContain("late");
    expect(codes("আবদুর রহমান", "Rahman, Abdur")).toContain("order");
    expect(codes("আব্দুর রহমান", "Abdurrahman")).toEqual(["joined"]);
    expect(codes("এ করিম", "Abdul Karim")).toContain("initial");
    expect(codes("Rahim Uddin", "rahim uddin")).toEqual([]);
    expect(matchNames("রহিম খান", "Rahim").reasons).toContainEqual({
      code: "missing",
      a: "খান",
      b: "",
      score: 0,
    });
  });

  it("gives the same score both ways", () => {
    const names = [
      "মোঃ রহিম উদ্দিন",
      "Rahim Uddin Ahmed",
      "এ কে এম নুর উদ্দিন",
      "AKM Nuruddin",
      "Shirin Akter",
      "খন্দকার আব্দুল্লাহ আল মামুন",
      "Khandaker A. A. Mamun",
    ];
    for (const a of names)
      for (const b of names)
        expect(matchNames(a, b).score, `${a} | ${b}`).toBe(matchNames(b, a).score);
  });

  it("does not depend on how letters are stored", () => {
    const s = "ওবায়দুর মোড়ল চৌধুরী আঢ্য";
    expect(matchNames(s.normalize("NFD"), s).score).toBe(100);
    expect(matchNames("গাঢ় বায়েজীদ মোড়ল", "গা\u09DD বা\u09DFেজীদ মো\u09DCল").score).toBe(100);
    expect(matchNames("কে\u09BEহিনুর সে\u09D7রভ অ\u09BEরা", "কোহিনুর সৌরভ আরা").score).toBe(100);
    expect(matchNames("রা\u200Bশেদ", "রাশেদ").score).toBe(100);
  });

  it("lets you move the lines", () => {
    const loose = matchNames("নাসির আহমেদ", "Nazir Ahmed", { match: 100, review: 95 });
    expect(loose.verdict).toBe("different");
    expect(() => matchNames("a", "b", { match: 50, review: 60 })).toThrow(RangeError);
    expect(() => matchNames("a", "b", { match: 101 })).toThrow(RangeError);
  });

  it("checks its input", () => {
    expect(() => matchNames(1 as never, "a")).toThrow(TypeError);
    expect(() => matchNames("a", null as never)).toThrow(TypeError);
    expect(() => matchNames("a".repeat(301), "a")).toThrow(RangeError);
    expect(() => matchNames("a", "a".repeat(301))).toThrow(RangeError);
  });

  it("stays fast on hostile input", () => {
    const t = Date.now();
    matchNames("ক্ষ ".repeat(75), "kkh ".repeat(75));
    matchNames("ab".repeat(150), "ba".repeat(150));
    expect(Date.now() - t).toBeLessThan(1000);
  });

  it("has every spelling in one class only", () => {
    const all = NAME_CLASSES.flatMap((c) => c.forms.split(" "));
    expect(all.filter((f, i) => all.indexOf(f) !== i)).toEqual([]);
  });
});

describe("nameKeys", () => {
  const share = (a: string, b: string) => nameKeys(a).some((k) => nameKeys(b).includes(k));
  it("gives spellings of one name a key in common", () => {
    expect(share("মোঃ রহিম উদ্দিন", "Raheem Uddin")).toBe(true);
    expect(share("নুর উদ্দিন", "Nuruddin")).toBe(true);
    expect(share("আব্দুর রহমান", "Abdurrahman")).toBe(true);
    expect(share("Abdur Rahman", "আবদুর রহমান")).toBe(true);
    expect(share("রহিম উদ্দিন", "Karim Uddin")).toBe(false);
  });
  it("copes with names that have no consonants or no words", () => {
    expect(nameKeys("ইও")).toEqual(["~io"]);
    expect(nameKeys("মোঃ")).toEqual(["md"]);
    expect(nameKeys("")).toEqual([]);
    expect(() => nameKeys(5 as never)).toThrow(TypeError);
    expect(() => nameKeys("a".repeat(301))).toThrow(RangeError);
  });
});

describe("findNamePairs", () => {
  const list = ["মোঃ রফিকুল ইসলাম", "Salma Khatun", "", "Md. Rafiqul Islam", "রহিম উদ্দিন"];

  it("finds repeats inside one list, best first, each pair once", () => {
    const pairs = findNamePairs([...list, "Rahim Uddin Khan"]);
    expect(pairs.map((p) => [p.a, p.b, p.match.verdict])).toEqual([
      [0, 3, "match"],
      [4, 5, "review"],
    ]);
  });

  it("compares two lists, also when one is empty", () => {
    expect(findNamePairs(list, ["সালমা খাতুন"]).map((p) => [p.a, p.b])).toEqual([[1, 0]]);
    expect(findNamePairs(list, [])).toEqual([]);
  });
});

describe("explainNameMatch", () => {
  it.each([
    ["রহিম উদ্দিন", "Rahim Uddin Khan", "only on one side: khan"],
    ["আবদুর রহমান", "Rahman, Abdur", "words in another order"],
    ["মরহুম আব্দুল করিম", "Abdul Karim", "one says the person has died"],
    ["মোঃ শিরিন", "Mst. Shirin", "man or woman: মোঃ / mst"],
    ["নাসির উদ্দিন", "Nazir Uddin", "similar: নাসির / nazir"],
  ])("%s and %s: %s", (a, b, text) => {
    expect(explainNameMatch(matchNames(a, b))).toContain(text);
  });

  it("does not glue a moved word to its new neighbour", () => {
    expect(matchNames("মোঃ করিম", "Mst Karima").verdict).toBe("different");
    expect(matchNames("নুর উদ্দিন খান", "Khan, Nuruddin").verdict).toBe("match");
  });

  it("reads c before e, i and y as s", () => {
    expect(matchNames("সেলিনা আক্তার", "Celina Akter").verdict).toBe("match");
  });
});
