import type { TopicPack } from "../messages.js";

/**
 * What mobile customers write about. Each word is written once in Bangla or English letters; other
 * spellings are found by sound. A star matches any ending. Words of two or three letters sound like
 * too many others, so they only match closely and need their variants here.
 */
export const TELCO_PACK: TopicPack = {
  id: "telco",
  words: {
    NETWORK: "নেটওয়ার্ক, network, signal, সিগন্যাল, টাওয়ার, tower, coverage, bars, reception",
    NET: "নেট, net, internet, ইন্টারনেট, 4g, 5g, 3g, youtube, facebook, wifi, 2g, browse, browsing, ভিডিও, video, page, ব্রাউজ",
    DATA: "mb, gb, এমবি, জিবি, data, ডাটা, ডেটা, megabyte, internet pack, ইন্টারনেট প্যাক",
    PACK: "pack, প্যাক, package, প্যাকেজ, bundle, বান্ডেল",
    MINUTE: "minute, মিনিট",
    SPEED: "speed, স্পিড, গতি, goti",
    SLOW: "slow, স্লো, ধীর, dhir, buffering, বাফারিং, kacchop, কচ্ছপ, lag, lagging, buffer, loading, ধীরগতি, আস্তে, aste aste",
    WORK: "চলে, চলছে, চলতেছে, চলতেসে, cole, cholena, কাজ করে, work, working, works, চলতে, চালানো, chalano, chalate, চালাতে, চালাইতে, load hoy, লোড হয়",
    CALL: "call, কল, calls",
    TALK: "কথা, kotha, voice, ভয়েস, sound, সাউন্ড, আওয়াজ, awaj",
    HEAR: "শোনা, শুনতে, shona, shunte, hear, clear, ক্লিয়ার, বোঝা, bujha, bojha, বুঝা, বুঝি, শুনি, shuni, শুনতে",
    CUT: "কেটে*, কাটে, কাটলো, কাটা, কাটছে, কাটতেছে, কাটেন, cut, cuts, deduct*, charged, khay, খায়, খেয়ে, kheye, steal*, stole, চুরি, churi, নিয়ে গেছে, niye gese, kata, kate, katse, kete nei, লুট",
    DROP: "drop, drops, ড্রপ, dropped, disconnect*, ডিসকানেক্ট, line kete, লাইন কেটে",
    BREAK: "ভেঙে, venge, bhenge",
    CONNECT:
      "ঢুকে, ঢোকে, dhuke, যায়, jay, jai, connect, লাগে, ashe, আসে, আসছে, ase, connecting, পৌঁছায়",
    MONEY: "টাকা, taka, tk, tks, money, টাকাটা",
    BALANCE: "balance, ব্যালেন্স, bal, লোডের টাকা",
    REASON: "কারণ, karon, reason, অকারণে",
    LEAVE:
      "চলে যায়, চলে গেছে, chole jay, chole gese, gone, disappear*, উধাও, নাই হয়ে, gayeb, গায়েব, উধাও, vanish*, zero, জিরো, শূন্য, chole jai, missing, হাওয়া",
    LOW: "কম, kom, low, কমে, kome, one bar, 1 bar",
    MUCH: "বেশি, beshi, beshy, অনেক, onek, high, too, এত, eto, খুব, khub, বাড়াই*, barai*, barse, বাড়ছে, বেড়ে, bere, increase*, অতিরিক্ত, otirikto, double, দ্বিগুণ",
    PRICE:
      "দাম, dam, price, rate, রেট, খরচ, cost, কলরেট, মূল্য, dame, দামে, charge, price barai, মূল্যবৃদ্ধি",
    REDUCE: "কমান, koman, reduce, কমানো, কমাও, kom dame, কম দামে, কমানোর, komano, komate, কমাতে",
    COSTLY: "expensive, costly, ব্যয়বহুল, dakati, ডাকাতি, গলাকাটা, golakata, লুটপাট, overpriced",
    SERVICE: "service, সার্ভিস, সেবা, vas, value added, news alert, নিউজ এলার্ট, নিউজ অ্যালার্ট",
    SUBSCRIPTION:
      "subscription, সাবস্ক্রিপশন, subscribed, tune, টিউন, auto renew, অটো রিনিউ, toffee, টফি, subscribe, unsubscribe, সাবস্ক্রাইব, গান বাজে, gan baje, ringtone, রিংটোন",
    START:
      "চালু, chalu, activated, start, started, active, activate, একটিভ, chalu korse, চালু করছে, on kore, turned on",
    STOP: "বন্ধ, bondho, bondo, stop, off, cancel, বাতিল, deactivate, ডিএকটিভ, ডিঅ্যাক্টিভেট, off kore, turn off, থামান",
    AUTO: "auto, অটো, automatic, automatically, নিজে নিজে, nije nije",
    PERMISSION:
      "অনুমতি, permission, না জানিয়ে, na janiye, without asking, না চাইতে, na chaite, চাই নাই, chai nai, without permission, না বলে",
    END: "শেষ, shesh, sesh, expire*, ended, finished, ফুরিয়ে, ses, vanish*, ফুরায়, furay, off, over, used up",
    VALIDITY: "মেয়াদ, meyad, validity, ভ্যালিডিটি",
    EXTEND:
      "বাড়ান, baran, বাড়ানো, extend, carry forward, rollover, unused, ferot, ফেরত, যোগ হয়, jog hoy, রোলওভার, refund",
    RECHARGE:
      "recharge, রিচার্জ, flexiload, ফ্লেক্সিলোড, flexi, topup, load, রিচার্য, লোড, লোড দিলাম, ফ্লেক্সি, টপআপ, bkash, বিকাশ, nagad, নগদ",
    FAIL: "fail, failed, ফেইল, pending, পেন্ডিং, refund, ferot, ফেরত, আটকে, atke, stuck, আগের মতো, ager moto, bipode, double, দুইবার, duibar",
    APP: "app, অ্যাপ, apps, এপ, application, অ্যাপস, myapp, mygp, mybl, my robi",
    CRASH:
      "crash, crashes, crashing, ক্র্যাশ, hang, হ্যাং, ber kore dey, বের করে দেয়, white screen, blank, ব্ল্যাংক, error, এরর, stuck, আটকে, খুলতেই চায় না, freeze, force close, logout, লগআউট",
    LOGIN: "login, লগইন, otp, ওটিপি, password, পাসওয়ার্ড, log in, sign in, code, কোড, pin, পিন",
    CARE: "customer care, কাস্টমার কেয়ার, customer service, কাস্টমার সার্ভিস, helpline, হেল্পলাইন, call center, 121, complain, কমপ্লেন, অভিযোগ, support, agent, এজেন্ট, hotline, হটলাইন, কাস্টমার কেয়ারের, abhijog, call centre, কল সেন্টার, representative",
    WAIT: "wait, waiting, অপেক্ষা, ওয়েট, hold, thakte thakte, থাকতে থাকতে, বসে থাক*, hung up, ঘণ্টার পর ঘণ্টা, response",
    USELESS:
      "useless, nobody, কেউ না, rude, কথা শোনে না, kotha shone na, খারাপ ব্যবহার, kharap bebohar, ধরে না, dhore na, ignore, ignores, ঘুমায়",
    SIM: "sim, সিম, esim, ইসিম, biometric, বায়োমেট্রিক, সিমটা, simta, সিমকার্ড",
    MNP: "mnp, এমএনপি, port out, operator change, অপারেটর চেঞ্জ, অপারেটর পরিবর্তন, operator bodla*, অপারেটর বদল*, switch operator",
    BLOCK:
      "block, ব্লক, lost, হারিয়ে, replace, রিপ্লেস, registration, রেজিস্ট্রেশন, nid, এনআইডি, deactivate, haray, হারায়, hariye, হারাই*, অন্য কেউ, onno keu, match, মিলে না, mile na, মেলে না, নষ্ট, nosto, stolen, নিবন্ধন, damaged, মালিকানা, ownership, reactivate",
    SMS: "sms, এসএমএস, message, মেসেজ, massage, msg",
    OFFER:
      "offer, অফার, promotional, promo, marketing, মার্কেটিং, ofar, advertisement, বিজ্ঞাপন, ads",
    ANNOY:
      "বিরক্ত, birokto, annoying, spam, irritating, disturb, ডিস্টার্ব, jontrona, যন্ত্রণা, জ্বালা*, harass, অতিষ্ঠ, otistho, somoy, raat, রাতে, protidin, প্রতিদিন, সারাদিন, saradin, every day, all day",
    FULL: "ভরে, vore, full",
    BAD: "খারাপ, kharap, bad, poor, weak, দুর্বল, durbol, সমস্যা, somossa, problem, প্রবলেম, issue, worst, ফালতু, faltu, বাজে, baje, জঘন্য, kharab, যা তা, ja ta, obostha baje, terrible, horrible, pathetic, third class, থার্ড ক্লাস, bhua, ভুয়া, noise, বাজে অবস্থা, lousy",
    GOOD: "ভালো, valo, bhalo, good, great, best, সুন্দর, sundor, excellent, nice, ধন্যবাদ, love, চমৎকার, দারুণ, osthir, অস্থির, সন্তুষ্ট, shontushto, সেরা, sera, perfect, perfectly, awesome, amazing, অসাধারণ, oshadharon, khushi, খুশি, দোয়া রইল, joss, জোস",
    // Common words that sound like a word in another list.
    OTHER:
      "নেয়, nay, ney, কোথায়, kothay, kothai, খাতা, khata, কিন্তু, kintu, কিনতে, kinte, নিই, now, নিচে, niche, ছিলেন, আছে, ache, থাকতে, thakte, করেন, koren, করছি, করছে, করেছি, korchi, korche, korsi, আসতে, বন্ধু, তেমন, bondhu, temon, কাল, কালকে, kal, kalke, কেমন, kemon, চেষ্টা, chesta, of, come, need, last, month, still",
    GREETING: "good morning, good night, good evening, শুভ সকাল",
    NEG: "না, na, নাই, nai, নেই, nei, নি, ni, নয়, noy, no, not, never, cant, cannot, dont, doesnt, didnt, wont, isnt",
  },
  topics: [
    {
      id: "signal",
      label: "No network or weak signal",
      labelBn: "নেটওয়ার্ক বা সিগন্যাল নেই",
      rules: ["NETWORK NEG|BAD|LEAVE|LOW|STOP", "NETWORK DROP"],
    },
    {
      id: "calls",
      label: "Calls drop or do not connect",
      labelBn: "কল কেটে যায় বা ঢোকে না",
      rules: ["CALL|TALK CUT|DROP|BREAK -MONEY", "CALL CONNECT NEG", "TALK|CALL HEAR NEG"],
    },
    {
      id: "slow-data",
      label: "Slow or no internet",
      labelBn: "ইন্টারনেট ধীর বা চলে না",
      rules: [
        "NET|DATA SLOW",
        "SPEED LOW|BAD|SLOW",
        "NET|DATA WORK NEG",
        "NET NEG|BAD",
        "NET SPEED BAD",
        "NET DROP",
        "NET LOW",
      ],
    },
    {
      id: "money-cut",
      label: "Money taken from the balance",
      labelBn: "ব্যালেন্স থেকে টাকা কেটেছে",
      rules: [
        "MONEY|BALANCE CUT",
        "BALANCE LEAVE|LOW",
        "BALANCE STOP|END NEG",
        "MONEY LEAVE -RECHARGE",
        "MONEY CUT",
        "RECHARGE MONEY LEAVE",
      ],
    },
    {
      id: "unwanted-service",
      label: "A service they did not ask for",
      labelBn: "না চাইতেই সার্ভিস চালু",
      rules: [
        "SERVICE|SUBSCRIPTION START|STOP|AUTO|PERMISSION -SIM",
        "SUBSCRIPTION NEG",
        "SERVICE PERMISSION",
      ],
    },
    {
      id: "pack-ended",
      label: "Pack or data ended too early",
      labelBn: "প্যাক বা ডাটা আগেই শেষ",
      rules: [
        "PACK|DATA|MINUTE|VALIDITY|NET END",
        "VALIDITY LOW|EXTEND|STOP",
        "DATA|PACK|MINUTE EXTEND",
        "PACK STOP",
        "DATA|PACK LEAVE",
        "DATA CUT",
      ],
    },
    {
      id: "recharge",
      label: "Recharge did not arrive",
      labelBn: "রিচার্জ করেও টাকা আসেনি",
      rules: ["RECHARGE NEG|FAIL /9"],
    },
    {
      id: "price",
      label: "Too expensive",
      labelBn: "দাম বেশি",
      rules: ["PRICE MUCH|REDUCE", "PACK|DATA REDUCE", "COSTLY", "PRICE COSTLY"],
    },
    {
      id: "app",
      label: "App or login problem",
      labelBn: "অ্যাপ বা লগইনের সমস্যা",
      rules: ["APP NEG|CRASH|SLOW|BAD", "LOGIN NEG|BAD|FAIL"],
    },
    {
      id: "care",
      label: "Customer care does not help",
      labelBn: "কাস্টমার কেয়ার সাহায্য করে না",
      rules: ["CARE NEG|BAD|WAIT|USELESS /9", "CARE FAIL|ANNOY"],
    },
    {
      id: "sim",
      label: "SIM, registration or MNP",
      labelBn: "সিম, রেজিস্ট্রেশন বা এমএনপি",
      rules: ["SIM WORK NEG", "SIM STOP|BLOCK|BAD", "SIM START NEG", "MNP"],
    },
    {
      id: "spam",
      label: "Too many SMS or offer calls",
      labelBn: "অতিরিক্ত এসএমএস বা কল",
      rules: [
        "SMS STOP|ANNOY|MUCH|FULL",
        "OFFER CALL ANNOY|STOP",
        "OFFER SMS STOP|FULL",
        "SMS OFFER ANNOY|MUCH",
        "CALL|SMS OFFER STOP",
      ],
    },
  ],
};
