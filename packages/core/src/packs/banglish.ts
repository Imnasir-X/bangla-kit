// Spelling tables and everyday words for bangla-kit/banglish, written by hand.
//
// A cost says how unusual a spelling is: 0 is the normal way, 1 is common, 2 and more is rare. The
// costs were checked against how people write in the training part of the Dakshina dataset
// (https://github.com/google-research-datasets/dakshina). None of its text is included here.

/** How each Bangla letter is written in English letters. A cost with no letters means "left out". */
export const SPELLINGS = `
  ক k:0 c:1.2 q:1.6 kh:2.5 ck:1
  খ kh:0 k:1.5
  গ g:0 gh:2.5
  ঘ gh:0 g:1.5
  ঙ ng:0 n:1 g:2.5
  চ ch:0 c:.7 s:2.5 chh:2
  ছ ch:.3 chh:0 s:.5 c:1 sh:2.2
  জ j:0 z:.8 g:1.6 ge:2 dj:2 jh:2.5
  ঝ jh:0 j:1.2 z:2 zh:1
  ঞ n:0 y:1.5 ng:1.5 :1.5
  ট t:0 th:2
  ঠ th:0 t:1.2
  ড d:0 dh:2.5
  ঢ dh:0 d:1.3
  ণ n:0
  ত t:0 th:1.2
  থ th:0 t:1.3
  দ d:0 dh:2.2 th:3
  ধ dh:0 d:1.2
  ন n:0
  প p:0
  ফ f:.2 ph:.2 p:2
  ব b:0 v:1.6 w:1.8 bh:2.5
  ভ bh:.1 v:.2 b:1.5
  ম m:0
  য j:0 z:.5 y:1.2 jh:3
  র r:0
  ল l:0
  শ sh:0 s:.5 ch:3
  ষ sh:0 s:.5
  স s:0 sh:.9 c:1.5 ss:.8
  হ h:0 :3
  ড় r:.1 d:1.8 rh:1
  ঢ় r:.3 rh:.1 d:2
  য় y:0 :.4 e:.8 i:1.2 w:1.2 o:2.4 a:2
  ৎ t:0 th:1.2
  ং ng:0 n:1.5 m:2 ngo:1.5
  ঃ :0 h:.5 o:1.5
  ঁ :.6 n:.5
  অ o:0 a:.3 au:2
  আ a:0 aa:.7 o:2.5
  ই i:0 e:1 y:1 ee:1.3
  ঈ i:0 ee:.6 e:1.3
  উ u:0 oo:1.2 o:1.5 w:1.5
  ঊ u:0 oo:1 o:1.7
  ঋ ri:0 r:1.5 hri:2
  এ e:0 a:1.3 i:1.5 ae:1
  ঐ oi:0 oy:.7 ai:1
  ও o:0 w:.4 v:1.5 u:1.5 oo:1.5 :3
  ঔ ou:0 au:.7 ow:.8
  া a:0 aa:.7 o:2.8 e:2.5 ah:1.5
  ি i:0 e:.9 ee:1.2 y:1.2 :2.5
  ী i:0 ee:.5 e:1.2 y:1.2 ie:1.5
  ু u:0 o:1.3 oo:1 :3
  ূ u:0 oo:.6 o:1.5
  ৃ ri:0 rri:1 r:1.2 re:1.2 ree:1.5
  ে e:0 ey:1.2 a:1.5 i:2.4 ay:1.5 ae:1.2 :3 ai:2
  ৈ oi:0 oy:.6 ai:.8 oyi:1.5 ei:1.8
  ো o:0 u:1.5 oo:1.2 ow:1.2 oa:1.5 a:2.2 :3
  ৌ ou:0 au:.6 ow:.8 o:1.2 u:1.8 oi:3
`;

/** The vowel nobody writes in Bangla: between two consonants, at the end, and after a joined pair. */
export const HIDDEN = {
  inside: "o:0 a:.6 :.7 u:2.5 e:2.5 ho:3",
  end: ":0 o:.7 a:1.5 e:2",
  endOfPair: "o:0 a:.8 :.6",
};

/** Second letter of a joined pair, after one letter or after any. "*" repeats the letter before. */
export const PAIRS = `
  ক+ষ kh:0 h:0 :.8 sh:.2 s:.8 kkh:0
  জ+ঞ :.9 g:0 y:.2 n:.6 gg:.4 gy:.8 ny:.6 h:1.5
  +য y:0 :.6 j:1.2 i:1 e:1.2 *:.3 *y:.2
  +ব :.3 w:.1 b:.1 *:.3 v:1.2 o:1.5
  +ম m:0 :.8 *:.4
  ঙ+গ :0 g:.2
  ঙ+ক k:0 c:1
  ঙ+খ kh:0 k:1
`;
/** ্যা, which is also the "a" of English words such as pack and app. */
export const YA_AA = "a:0 ya:0 e:.8 ae:.3 ea:.6 ia:.8 *a:.3 *ya:.2 aa:.8 o:2.5";
/** য় after ও, as in যাওয়া. */
export const GLIDE = ":0 w:.3 y:.4";

/** Endings that can follow any word. */
export const ENDINGS =
  "টা টি টার টির টাকে টিকে টাও টিও টায় টিতে গুলো গুলি গুলোর গুলির গুলোকে গুলোতে গুলা গুলার গুলারে রা দের দেরকে কে রে র এর তে ে ের ও ই য় েই েও রই রও কেই কেও তেই তেও েরই েরও গুলোই জন সহ".split(
    " ",
  );

// Spoken forms such as করতেছি and খাইছি are made from stems, because news text does not have them.
const CONSONANT_STEMS =
  `কর বল চল পার ধর মার রাখ থাক দেখ লিখ লেখ শুন বুঝ খুঁজ পড় উঠ বস আস হাস কাঁদ ঘুর ফির জান
  মান আন কাট কিন বেচ হার জিত লাগ ডাক মর ভাব চিন তুল ফেল খুল ছাড় বাঁচ নাচ ভুল পুড় ভাঙ
  ছিঁড় নাম ঢুক মিল জম কম বাড় চাপ টান শিখ রাগ থাম খেল বাজ আট ঠক চাট পাল মাখ সার গাল ঝর পচ
  ফাট`.split(/\s+/);
const VOWEL_STEMS =
  `খা যা পা চা গা না হ ক ব ল স ধো শো ছো রো পাঠা লাগা দেখা করা খাওয়া ঘুমা হারা দাঁড়া জানা
  বানা ঢুকা চালা আটকা কাটা বলা শিখা বুঝা উঠা নামা ফিরা ঘুরা কমা বাড়া জমা মিলা থামা সরা
  দৌড়া পালা আগা চিল্লা ঠকা ফাটা হাসা কাঁদা বসা জ্বালা পোড়া`.split(/\s+/);
const DONE = "ছি ছে ছেন ছো ছ ছিস ছিলাম ছিলো ছিল ছিলেন ছিলা".split(" ");
const DOING = DONE.map((e) => `তে${e}`);
const EVERYDAY =
  `আমি আমার আমাকে আমারে আমরা আমাদের তুমি তোমার তোমাকে তোমারে তোমরা তোমাদের আপনি আপনার আপনাকে
  আপনারা আপনাদের তুই তোর তোরে তোকে তোরা এইটা ওইটা এটা ওটা সেটা এইগুলা ওইগুলা এগুলা সবগুলা
  ভাই ভাইয়া আপু আপা দোস্ত মামা আঙ্কেল আন্টি আম্মু আব্বু মা বাবা কেমন আছো আছেন আছি আছে নাই
  নেই না কি কী কেন ক্যান কই কোথায় কবে কখন কত কে কার তো টা টি এ তে ও ভালো খারাপ বাজে সুন্দর
  বেশি কম অনেক একটু আচ্ছা ঠিক হুম হ্যাঁ জি জ্বি ধন্যবাদ দেন দাও নেন নাও চাই লাগবে হবে হয়
  হইলো হলো গেলো আসলো দিলো নিলো বললো করলো এখন এখনো আজকে কালকে পরশু সকালে রাতে টাকা দাম
  সমস্যা ঠিকানা কথা কাজ বাসা বাসায় বাড়ি নাকি মানে মনে গুলা গুলো ইনশাল্লাহ আলহামদুলিল্লাহ
  মাশাল্লাহ আসসালামু আলাইকুম ওয়ালাইকুম দোয়া ভালোবাসি রাগ মন ঘুম ভাত পানি কোথায় ব্যথা
  জামা দোকান ফেরত বন্ধ চালু আসল নকল পাঠাও পাঠান করো করেন বলো বলেন শোনো শোনেন আসো আসেন যাও
  যান খাও খান`.split(/\s+/);
const VILLAGE = `কইরা বইলা যাইয়া খাইয়া নিয়া দিয়া গিয়া হইয়া আইসা দেইখা কইরেন বইলেন দেইখেন থাইকেন
  আইসেন আইসো কইরো কইরোনা`.split(/\s+/);

/** Words people say more often than news writes them, with how common each is (0 is most common). */
export function spokenWords(): Map<string, number> {
  const out = new Map<string, number>();
  const put = (stem: string, ends: readonly string[], rank: number): void => {
    for (const e of ends) out.set(stem + e, Math.min(rank, out.get(stem + e) ?? rank));
  };
  for (const s of CONSONANT_STEMS) {
    put(s, DOING, 7);
    put(s, DONE, 7.5);
    put(s, "মু ুম বা লা তাম তে বো বেন বে বি েন ো িস লে লাম লো ইলো".split(" "), 8);
  }
  for (const s of VOWEL_STEMS) {
    put(`${s}ই`, [...DOING, ...DONE], 7);
    put(`${s}ই`, "তে লে লাম লো লেন লা বো বে বেন বা বি য়া তাম য়েন".split(" "), 8);
    put(s, ["মু", "য়েন"], 8.5);
    if (s.length > 2) {
      put(s, ["নো", "নোর"], 8);
      put(s, "বো ব বে বেন বা বি লাম লো লেন চ্ছি চ্ছে চ্ছেন চ্ছো চ্ছ".split(" "), 7.7);
    }
  }
  for (const s of ["নি", "দি"]) {
    put(s, [...DOING, ...DONE], 6);
    put(s, "মু বো বে বেন বা বি লো লে লাম লেন লা য়েন তাম".split(" "), 6.5);
  }
  put("গে", DONE, 6);
  put("আই", DONE, 7);
  put("", VILLAGE, 8);
  put("", EVERYDAY, 4.2);
  return out;
}

const table = (text: string): Map<string, string> =>
  new Map(
    text
      .trim()
      .split(/\s*\|\s*/)
      .map((e) => {
        const at = e.indexOf(" ");
        return [e.slice(0, at), e.slice(at + 1).replace(/\s+/g, " ")];
      }),
  );

/** Short forms used in chat. */
export const SHORT_FORMS = table(`
  tk টাকা | vai ভাই | bhai ভাই | kmn কেমন | kemn কেমন | r আর | ar আর | hbe হবে | hobe হবে |
  amr আমার | tmr তোমার | apnr আপনার | apni আপনি | tmi তুমি | kno কেন | kn কেন | kisu কিছু |
  kicu কিছু | kichu কিছু | korci করছি | krbo করবো | krte করতে | krle করলে | krsi করছি |
  bolsi বলছি | jnno জন্য | jonno জন্য | jonne জন্য | shathe সাথে | sathe সাথে | onk অনেক |
  valo ভালো | vlo ভালো | bhalo ভালো | valobashi ভালোবাসি | bondo বন্ধ | plg প্লিজ |
  assalamualaikum আসসালামু আলাইকুম | walaikumassalam ওয়ালাইকুম আসসালাম |
  inshallah ইনশাল্লাহ | insallah ইনশাল্লাহ | alhamdulillah আলহামদুলিল্লাহ |
  mashallah মাশাল্লাহ | allah আল্লাহ | nai নাই | nei নেই | ki কি | e এ | o ও | na না |
  to তো | ta টা | ti টি | te তে | ha হ্যাঁ | haa হ্যাঁ | hae হ্যাঁ | hya হ্যাঁ | hm হুম |
  hmm হুম | ji জি | jee জি | er এর | or ওর | se সে | ke কে | k কে | ei এই | oi ওই | je যে |
  eto এত | koto কত | joto যত | toto তত | ek এক | dui দুই | tin তিন | char চার | pach পাঁচ |
  gula গুলা | gulo গুলো | naki নাকি | kore করে | korbo করবো | dibo দিবো | nibo নিবো |
  jabo যাবো | khabo খাবো | pabo পাবো | hoise হইছে | hoiche হইছে | hoyeche হয়েছে |
  geche গেছে | gese গেছে | gesi গেছি | apu আপু | chittagong চট্টগ্রাম |
  chattogram চট্টগ্রাম | dhaka ঢাকা | sylhet সিলেট | comilla কুমিল্লা | jessore যশোর |
  bogra বগুড়া | barisal বরিশাল | bangladesh বাংলাদেশ | sms এসএমএস | kothay কোথায় | songe সঙ্গে | shonge সঙ্গে |
  koi কই | keno কেন | kmon কেমন | tnx থ্যাংকস | thx থ্যাংকস | frnd ফ্রেন্ড | frd ফ্রেন্ড |
  bd বিডি | dhonnobad ধন্যবাদ | thnx থ্যাংকস | thanx থ্যাংকস | amk আমাকে | tmk তোমাকে | apnk আপনাকে |
  amdr আমাদের | tmdr তোমাদের | ajk আজকে | kalk কালকে | akhn এখন | ekhn এখন | akn এখন | kmne কেমনে |
  ase আছে | ache আছে | asi আছি | achi আছি | aso আছো | asen আছেন | hoy হয় | hy হয় | hocce হচ্ছে |
  hosse হচ্ছে | hocche হচ্ছে | korso করছো | korsi করছি | korse করছে | korsen করছেন | disi দিছি |
  dise দিছে | nise নিছে | nisi নিছি | tik ঠিক | thik ঠিক | min মিনিট | pcs পিস | bolo বলো | khub খুব |
  bhl ভালো | vl ভালো | jbo যাবো | krbe করবে | krben করবেন | hbena হবেনা | r8 রাইট | msg মেসেজ | i ই | a এ |
  ekhono এখনো | akhono এখনো | kokhono কখনো | konodin কোনোদিন | kinsi কিনছি | kinchi কিনছি |
  jamata জামাটা | mach মাছ | asba আসবা | ashba আসবা | jaba যাবা | khaba খাবা | korba করবা |
  dekhba দেখবা | bolba বলবা | thakba থাকবা | diba দিবা | niba নিবা | paba পাবা | asbi আসবি |
  ashbi আসবি | jabi যাবি | khabi খাবি | korbi করবি | dekhbi দেখবি | bolbi বলবি | dibi দিবি |
  nibi নিবি | asche আসছে | aschi আসছি | jacche যাচ্ছে | jacchi যাচ্ছি | jasse যাচ্ছে |
  jassi যাচ্ছি | dicche দিচ্ছে | nicche নিচ্ছে | pacchi পাচ্ছি | passi পাচ্ছি |
  pacchina পাচ্ছিনা | kortese করতেছে | kortesi করতেছি | hoitese হইতেছে | hoitase হইতাছে |
  jaitese যাইতেছে | paitesi পাইতেছি | hoile হইলে | gelam গেলাম | dilam দিলাম | nilam নিলাম |
  shotti সত্যি | sotti সত্যি | sotto সত্য | baccha বাচ্চা | bachcha বাচ্চা | bachha বাচ্চা |
  chabi চাবি | jeno যেন | jno যেন | bou বউ | jhamela ঝামেলা | emne এমনে | ektu একটু |
  ektuo একটুও | kisui কিছুই | kichui কিছুই | subhanallah সুবহানাল্লাহ |
  astagfirullah আস্তাগফিরুল্লাহ | amin আমিন | ameen আমিন
`);

/** English words that people mix in, as they are written in Bangla. */
export const ENGLISH_WORDS = table(`
  slow স্লো | balance ব্যালেন্স | recharge রিচার্জ | network নেটওয়ার্ক | net নেট |
  internet ইন্টারনেট | minute মিনিট | data ডাটা | offer অফার | price প্রাইস |
  please প্লিজ | plz প্লিজ | pls প্লিজ | sorry সরি | thanks থ্যাংকস | thank থ্যাংক |
  you ইউ | phone ফোন | number নাম্বার | call কল | service সার্ভিস | problem প্রবলেম |
  customer কাস্টমার | care কেয়ার | online অনলাইন | offline অফলাইন | order অর্ডার |
  delivery ডেলিভারি | office অফিস | school স্কুল | college কলেজ | university ইউনিভার্সিটি |
  doctor ডাক্তার | hospital হাসপাতাল | bank ব্যাংক | account অ্যাকাউন্ট | card কার্ড |
  mobile মোবাইল | computer কম্পিউটার | laptop ল্যাপটপ | facebook ফেসবুক | youtube ইউটিউব |
  whatsapp হোয়াটসঅ্যাপ | messenger মেসেঞ্জার | google গুগল | video ভিডিও | photo ফটো |
  picture পিকচার | group গ্রুপ | admin এডমিন | post পোস্ট | comment কমেন্ট | share শেয়ার |
  like লাইক | message মেসেজ | msg মেসেজ | inbox ইনবক্স | time টাইম | late লেট | ok ওকে |
  okay ওকে | yes ইয়েস | hello হ্যালো | hi হাই | bye বাই | good গুড | morning মর্নিং |
  night নাইট | happy হ্যাপি | birthday বার্থডে | class ক্লাস | exam এক্সাম |
  result রেজাল্ট | sir স্যার | madam ম্যাডাম | mam ম্যাম | bus বাস | train ট্রেন |
  ticket টিকেট | hotel হোটেল | size সাইজ | color কালার | colour কালার | stock স্টক |
  cash ক্যাশ | payment পেমেন্ট | bkash বিকাশ | nagad নগদ | rocket রকেট | app অ্যাপ |
  link লিংক | update আপডেট | download ডাউনলোড | install ইনস্টল | password পাসওয়ার্ড |
  code কোড | pin পিন | sms এসএমএস | otp ওটিপি | gb জিবি | mb এমবি | sim সিম | nid এনআইডি |
  pack প্যাক | package প্যাকেজ | bill বিল | charge চার্জ | charger চার্জার |
  refund রিফান্ড | return রিটার্ন | cancel ক্যানসেল | confirm কনফার্ম | product প্রোডাক্ট |
  original অরিজিনাল | copy কপি | quality কোয়ালিটি | discount ডিসকাউন্ট | free ফ্রি |
  gift গিফট | shop শপ | page পেজ | live লাইভ | location লোকেশন | address অ্যাড্রেস |
  road রোড | house হাউস | floor ফ্লোর | help হেল্প | support সাপোর্ট | complain কমপ্লেইন |
  complaint কমপ্লেইন্ট | company কোম্পানি | manager ম্যানেজার | job জব |
  interview ইন্টারভিউ | cv সিভি | form ফর্ম | apply অ্যাপ্লাই | login লগইন | logout লগআউট |
  lock লক | block ব্লক | unblock আনব্লক | error এরর | server সার্ভার | website ওয়েবসাইট |
  email ইমেইল | gmail জিমেইল | wifi ওয়াইফাই | router রাউটার | speed স্পিড |
  signal সিগন্যাল | tower টাওয়ার | roaming রোমিং | bonus বোনাস | validity ভ্যালিডিটি |
  expire এক্সপায়ার | activate অ্যাক্টিভেট | active অ্যাক্টিভ | deactivate ডিঅ্যাক্টিভেট |
  start স্টার্ট | stop স্টপ | on অন | off অফ | use ইউজ | add অ্যাড | wait ওয়েট |
  check চেক | test টেস্ট | report রিপোর্ট | file ফাইল | print প্রিন্ট | scan স্ক্যান |
  month মান্থ | week উইক | day ডে | today টুডে | tomorrow টুমরো | jam জ্যাম | line লাইন |
  drop ড্রপ | current কারেন্ট | fan ফ্যান | light লাইট | ac এসি | tv টিভি | movie মুভি |
  song সং | game গেম | match ম্যাচ | cricket ক্রিকেট | football ফুটবল | team টিম |
  player প্লেয়ার | tea টি | coffee কফি | burger বার্গার | pizza পিৎজা |
  restaurant রেস্টুরেন্ট | market মার্কেট | party পার্টি | friend ফ্রেন্ড |
  friends ফ্রেন্ডস | family ফ্যামিলি | brother ব্রাদার | sister সিস্টার | uncle আঙ্কেল |
  aunty আন্টি | love লাভ | miss মিস | busy বিজি | ready রেডি | sure শিওর | really রিয়েলি |
  nice নাইস | best বেস্ট | bad ব্যাড | super সুপার | fake ফেক | real রিয়েল | new নিউ |
  old ওল্ড | full ফুল | half হাফ | double ডাবল | single সিঙ্গেল | total টোটাল |
  last লাস্ট | first ফার্স্ট | next নেক্সট | by বাই | eid ঈদ | mubarak মোবারক | union ইউনিয়ন | auto অটো | plus প্লাস | rail রেল | dial ডায়াল | mail মেইল | store স্টোর | user ইউজার | id আইডি |
  budget বাজেট | cotton কটন | cream ক্রিম | knock নক | nominee নমিনি | tune টিউন | same সেম |
  seen সিন | behave বিহেভ | promo প্রোমো | police পুলিশ | emergency ইমার্জেন্সি |
  experience এক্সপেরিয়েন্স | congratulations কংগ্রাচুলেশনস | congrats কংগ্রাটস |
  beautiful বিউটিফুল | dangerous ডেঞ্জারাস | question কোয়েশ্চেন | january জানুয়ারি |
  february ফেব্রুয়ারি | march মার্চ | april এপ্রিল | june জুন | july জুলাই | august আগস্ট |
  september সেপ্টেম্বর | october অক্টোবর | november নভেম্বর | december ডিসেম্বর |
  official অফিসিয়াল | attitude অ্যাটিটিউড | branch ব্রাঞ্চ | sad স্যাড | hack হ্যাক |
  oder অর্ডার | ofice অফিস |
  rider রাইডার | driver ড্রাইভার | ride রাইড | bike বাইক | atm এটিএম
`);

/** Endings that people put on an English word: networker, phonetar, groupe. */
export const ENGLISH_ENDINGS = table(`
  gulor গুলোর | gular গুলার | gulo গুলো | gula গুলা | tar টার | tir টির | der দের | ta টা | ti টি |
  te তে | ke কে | ra রা | er ের | r র | e ে | o ও | i ই
`);

/** Words that show a sentence is English, not Banglish. */
export const ENGLISH_ONLY = new Set(
  `the is was were are my your have has had not with this that these those for from and but what
  when why which who can cannot could will would should it its of in been be does did do we he she
  they them there their about after before into just very want need any some more most only also you love
  get got been than then our us an as if so all no because please back how me i am`.split(/\s+/),
);

/** One of these makes a sentence Banglish, however much English is in it. None is an English word. */
export const BANGLA_ONLY = new Set(
  `koto kotho keno kobe kothay kokhon kivabe kibhabe amar ami amake apni apnar apnader apnara tumi
  tomar amader amra hobe hoise hoyeche hoyse hocche hosse korbo korte koren koro korchi korsi kore
  korun lagbe jonno jonne dorkar parbo parchi parsi parben kintu ekhon ekhono kichu bolen bolben
  asbe asben ache achen nai koy kon taile tahole`.split(/\s+/),
);
