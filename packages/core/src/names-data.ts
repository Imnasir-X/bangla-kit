// Data for name matching. Exported to spec/data/names.json for the Python, PHP and Java packages.

export interface NameClass {
  id: string;
  /** How much this word says about who the person is, 0 to 100. A rare first name is 100. */
  weight: number;
  /** Accepted spellings, lower case, in both scripts. */
  forms: string;
}

/**
 * Words with many accepted spellings, and very common words that say little about the person.
 * Spellings in the same class are treated as equal.
 */
export const NAME_CLASSES: readonly NameClass[] = [
  {
    id: "md",
    weight: 15,
    forms:
      "md mohd muhd mohammad muhammad mohammed muhammed mohamed mohamad muhamad mahammad mohammod muhammod mohmmad mohammmad mahammed mohammadh মোঃ মো মোহা মোহাঃ মুঃ মহঃ মুহাঃ মোহাম্মদ মুহাম্মদ মোহাম্মাদ মুহাম্মাদ মুহম্মদ মহম্মদ মোহম্মদ মোহাম্মেদ মোহামেদ মোহামদ মোহামমদ মুহামমদ",
  },
  {
    id: "mst",
    weight: 10,
    forms:
      "mst mosa mosammat mosammet mosammad musammat mossammat mosamat mosammot mossamat musamat মোসাঃ মোছাঃ মোসা মোছা মুসাঃ মোসাম্মৎ মোছাম্মৎ মোসাম্মাৎ মোছাম্মাৎ মুসাম্মৎ মোসাম্মত মোছাম্মত",
  },
  { id: "sheikh", weight: 60, forms: "sheikh sk shaikh shekh sheik shaik শেখ সেখ শাইখ শায়খ শেইখ" },
  {
    id: "syed",
    weight: 60,
    forms: "syed sayed saiyed sayyid sayyed saiyad syeed সৈয়দ সাইয়েদ ছৈয়দ সাইয়্যেদ সায়্যিদ",
  },
  { id: "syeda", weight: 60, forms: "syeda sayeda saiyeda sayyida সৈয়দা সাইয়েদা ছৈয়দা" },
  {
    id: "hossain",
    weight: 60,
    forms:
      "hossain hossen hosen hosain hussain husain hussein husein hossein hosein hussen hossin hossian হোসেন হোসাইন হুসেন হুসাইন হোসাঈন হোসেইন হুসেইন হোছাইন হোছেন হোসাঈণ হোসন",
  },
  { id: "hasan", weight: 75, forms: "hasan hassan হাসান হাছান হাসন" },
  {
    id: "ahmed",
    weight: 60,
    forms:
      "ahmed ahmad ahmmed ahmod ahamed ahamad ahammed ahammad ahmeed আহমেদ আহমদ আহম্মেদ আহম্মদ আহাম্মদ আহাম্মেদ আহমাদ আহামেদ আহামদ",
  },
  { id: "rahman", weight: 60, forms: "rahman rahaman rohman rahmaan rehman রহমান রাহমান রহমাণ" },
  { id: "islam", weight: 60, forms: "islam eslam ইসলাম এসলাম" },
  {
    id: "akter",
    weight: 55,
    forms:
      "akter akhter akther aktar akhtar akhtaar akthar aktaar আক্তার আখতার আকতার আখতের আখ্তার আক্তারি",
  },
  { id: "khatun", weight: 50, forms: "khatun khatoon khatin khaton খাতুন খাতূন" },
  { id: "begum", weight: 50, forms: "begum begam begom bagum বেগম" },
  {
    id: "haque",
    weight: 60,
    forms: "haque hoque huq haq hoq huque hauqe hak hok hoqe হক হক্ব হক্ক",
  },
  { id: "uddin", weight: 60, forms: "uddin uddeen udin ud-din উদ্দিন উদ্দীন উদ্দিণ উদদীন" },
  {
    id: "abdul",
    weight: 40,
    forms:
      "abdul abdur abdus abdun abdud abduz abdush abdut abdel আব্দুল আবদুল আব্দুর আবদুর আব্দুস আবদুস আব্দুছ আবদুছ আব্দুন আবদুন আব্দুজ আবদুজ আব্দুশ আবদুশ আবদুত আব্দুত আব্দুদ আবদুদ আঃ",
  },
  { id: "abul", weight: 50, forms: "abul আবুল" },
  { id: "abu", weight: 50, forms: "abu আবু" },
  { id: "al", weight: 15, forms: "al el ul ur us আল এল উল উর উস" },
  { id: "ali", weight: 70, forms: "ali aly alee আলী আলি" },
  { id: "khan", weight: 70, forms: "khan খান খাঁন খাঁ" },
  { id: "alam", weight: 75, forms: "alam আলম" },
  {
    id: "miah",
    weight: 55,
    forms: "miah mia miya miyah mian miyan meah মিয়া মিঞা মিয়াঁ মিয়াহ মিঁয়া",
  },
  {
    id: "bhuiyan",
    weight: 65,
    forms:
      "bhuiyan bhuyan bhuiya bhuyia bhuiyah bhuian bhuia bhuya bhuyyan bhuiyana bhuyean bhuyain ভূঁইয়া ভূইয়া ভুঁইয়া ভুইয়া ভূঞা ভুঞা ভূঁঞা ভুঁঞা ভূঁইঞা ভূঁইয়াঁ ভূঁয়া",
  },
  {
    id: "chowdhury",
    weight: 65,
    forms:
      "chowdhury choudhury chaudhury chowdhuri choudhuri chaudhuri chaudhary choudhary chowdhary chaudhry chowdury choudury chodhury chy chow চৌধুরী চৌধুরি চৌধুরাণী চৌঃ চৌধূরী",
  },
  { id: "sarkar", weight: 70, forms: "sarkar sarker sorkar shorkar sircar সরকার" },
  { id: "roy", weight: 70, forms: "roy ray rai রায় রয়" },
  { id: "kazi", weight: 70, forms: "kazi quazi qazi kaji quaji কাজী কাজি ক্বাজী" },
  { id: "sengupta", weight: 90, forms: "sengupta সেনগুপ্ত সেনগুপ্তা" },
  { id: "das", weight: 70, forms: "das dash dass দাস দাশ" },
  { id: "sultana", weight: 75, forms: "sultana soltana সুলতানা ছুলতানা" },
  {
    id: "mukherjee",
    weight: 90,
    forms:
      "mukherjee mukherji mukharjee mukhopadhyay mukhopadhyaya মুখার্জি মুখার্জী মুখোপাধ্যায় মুখার্জ্জী",
  },
  {
    id: "banerjee",
    weight: 90,
    forms:
      "banerjee banerji banarjee bandyopadhyay bandopadhyay bandopadhyaya ব্যানার্জি ব্যানার্জী বন্দ্যোপাধ্যায় বন্দোপাধ্যায় ব্যানার্জ্জী",
  },
  {
    id: "chatterjee",
    weight: 90,
    forms:
      "chatterjee chatterji chatarjee chattopadhyay chattopadhyaya চ্যাটার্জি চ্যাটার্জী চট্টোপাধ্যায় চট্টোপধ্যায়",
  },
  {
    id: "ganguly",
    weight: 90,
    forms: "ganguly ganguli gangopadhyay গাঙ্গুলি গাঙ্গুলী গঙ্গোপাধ্যায়",
  },
  {
    id: "bhattacharya",
    weight: 90,
    forms:
      "bhattacharya bhattacharyya bhattacharjee bhattacharyay bhattacharja ভট্টাচার্য ভট্টাচার্য্য ভট্টাচার্জী ভট্টাচার্যী ভট্টাচাৰ্য",
  },
];

/** Titles that are not part of the name. They are ignored. */
export const NAME_TITLES =
  "mr mrs ms miss dr prof professor engr engineer advocate adv barrister alhaj alhajj alhaz sri shri sree shree srimati shrimati smt maulana moulana mawlana maolana major colonel captain justice জনাব জনাবা ডা ডাঃ ড ডঃ ডক্টর ডাক্তার প্রফেসর অধ্যাপক অধ্যাপিকা ইঞ্জিনিয়ার ইঞ্জিঃ প্রকৌশলী অ্যাডভোকেট এডভোকেট এ্যাডভোকেট ব্যারিস্টার আলহাজ আলহাজ্ব আলহাজ্জ শ্রী শ্রীমতী শ্রীমতি শ্রীযুক্ত শ্ৰী মাওলানা মওলানা মৌলানা মেজর কর্নেল ক্যাপ্টেন বিচারপতি";

/** Written before the name of someone who has died. Ignored, but reported. */
export const NAME_LATE = "late মৃত মরহুম মরহুমা প্রয়াত";

/** Initials that people write as one word. Words with no vowel (SM, MH) are found by rule. */
export const NAME_INITIAL_SETS =
  "akm abm asm ahm afm anm atm azm amm agm apm aqm arm aha akma aam aaa akb aks akmn abma ma am aa ak ah as ar az mak mas mam mah kma kam";

/** Names of the English letters as written in Bangla: এ কে এম is A K M. */
export const LETTER_NAMES: Readonly<Record<string, string>> = {
  এ: "a",
  বি: "b",
  সি: "c",
  ডি: "d",
  ই: "e",
  এফ: "f",
  জি: "g",
  এইচ: "h",
  এইচ্: "h",
  আই: "i",
  জে: "j",
  কে: "k",
  এল: "l",
  এম: "m",
  এন: "n",
  ও: "o",
  পি: "p",
  কিউ: "q",
  আর: "r",
  এস: "s",
  টি: "t",
  ইউ: "u",
  ভি: "v",
  ডব্লিউ: "w",
  ডব্লু: "w",
  এক্স: "x",
  ওয়াই: "y",
  জেড: "z",
};

/**
 * Bangla letters to sound codes. Capitals are consonants, small letters are vowels:
 * Q is ছ (between C and S), V is ভ, X is the ng sound, Z is only written by Latin z.
 */
export const BN_SOUNDS: Readonly<Record<string, string>> = {
  ক: "K",
  খ: "K",
  গ: "G",
  ঘ: "G",
  ঙ: "X",
  চ: "C",
  ছ: "Q",
  জ: "J",
  ঝ: "J",
  ঞ: "N",
  ট: "T",
  ঠ: "T",
  ড: "D",
  ঢ: "D",
  ণ: "N",
  ত: "T",
  থ: "T",
  দ: "D",
  ধ: "D",
  ন: "N",
  প: "P",
  ফ: "F",
  ব: "B",
  ভ: "V",
  ম: "M",
  য: "J",
  র: "R",
  ল: "L",
  শ: "S",
  ষ: "S",
  স: "S",
  হ: "H",
  ৎ: "T",
  "ড\u09BC": "R",
  "ঢ\u09BC": "R",
  "য\u09BC": "Y",
  "\u09F0": "R", // ৰ, Assamese ra, common in badly converted text
  "ং": "X",
  অ: "o",
  আ: "a",
  ই: "i",
  ঈ: "i",
  উ: "u",
  ঊ: "u",
  ঋ: "Ri",
  এ: "e",
  ঐ: "oi",
  ও: "o",
  ঔ: "ou",
  "\u09BE": "a",
  "\u09BF": "i",
  "\u09C0": "i",
  "\u09C1": "u",
  "\u09C2": "u",
  "\u09C3": "Ri",
  "\u09C7": "e",
  "\u09C8": "oi",
  "\u09CB": "o",
  "\u09CC": "ou",
};

/** Latin letter groups to sound codes, longest first. Single letters come last. */
export const LATIN_SOUNDS: readonly (readonly [string, string])[] = [
  ["ksh", "K"],
  ["kkh", "K"],
  ["chh", "Q"],
  ["sch", "S"],
  ["que", "K"],
  ["qua", "Ka"],
  ["kh", "K"],
  ["gh", "G"],
  ["ng", "X"],
  ["nk", "XK"],
  ["ch", "C"],
  ["jh", "J"],
  ["zh", "J"],
  ["th", "T"],
  ["dh", "D"],
  ["ph", "F"],
  ["bh", "V"],
  ["sh", "S"],
  ["ck", "K"],
  ["ee", "i"],
  ["oo", "u"],
  ["a", "a"],
  ["b", "B"],
  ["c", "K"],
  ["d", "D"],
  ["e", "e"],
  ["f", "F"],
  ["g", "G"],
  ["h", "H"],
  ["i", "i"],
  ["j", "J"],
  ["k", "K"],
  ["l", "L"],
  ["m", "M"],
  ["n", "N"],
  ["o", "o"],
  ["p", "P"],
  ["q", "K"],
  ["r", "R"],
  ["s", "S"],
  ["t", "T"],
  ["u", "u"],
  ["v", "V"],
  ["w", "W"],
  ["x", "K"],
  ["y", "Y"],
  ["z", "Z"],
];

/** Cost of confusing two sounds, 0 to 99. Pairs that are not listed cost 100. "*" is the unwritten vowel and "+" a possible one at the end. */
export const SOUND_COSTS: Readonly<Record<string, number>> = {
  "*a": 5,
  "*o": 0,
  "*u": 10,
  "*e": 15,
  "*i": 35,
  "+a": 40,
  "+e": 40,
  "+i": 60,
  "+o": 0,
  "+u": 60,
  ao: 20,
  ae: 20,
  ai: 50,
  au: 30,
  ei: 15,
  eo: 40,
  eu: 50,
  iu: 60,
  io: 60,
  ou: 10,
  CQ: 10,
  CS: 40,
  QS: 15,
  JS: 50,
  JZ: 0,
  SZ: 40,
  JY: 30,
  YZ: 60,
  BV: 20,
  VW: 20,
  WY: 10,
  BW: 35,
  FP: 20,
  FV: 50,
  NX: 30,
  MN: 60,
  GX: 30,
  GK: 60,
  DT: 50,
  DR: 60,
  LR: 80,
};

/** Accented Latin letters that turn up in passports and imports. */
export const LATIN_ACCENTS: Readonly<Record<string, string>> = Object.fromEntries(
  "àa áa âa ãa äa åa āa ăa çc ćc čc èe ée êe ëe ēe ėe ęe ìi íi îi ïi īi ñn ńn ṇn ṅn òo óo ôo õo öo ōo ùu úu ûu üu ūu ýy ÿy śs šs ṣs žz źz żz ḍd ṭt ṛr ḥh ḩh ġg ğg ẏy"
    .split(" ")
    .map((p) => [[...p][0] as string, [...p][1] as string]),
);

/** Sounds that share a letter in the keys used to find candidate pairs. */
export const COARSE: Readonly<Record<string, string>> = {
  Q: "S",
  C: "S",
  Z: "J",
  V: "B",
  F: "P",
  X: "N",
  G: "K",
  D: "T",
};
