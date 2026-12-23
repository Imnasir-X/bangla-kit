// Made-up messages for the "sample data" button. The numbers are 01X000NNNNN, in order, and belong
// to nobody that we know of. Nothing here is sent anywhere.
const FIRST = ["Rahim", "Salma", "Jamal", "Tania", "Farid", "Nasima", "Anwar", "Shirin"];
const LAST = ["Uddin", "Akter", "Hossain", "Khatun", "Islam", "Begum", "Rahman"];
const BANGLA = ["রহিম", "সালমা", "জামাল", "তানিয়া", "ফরিদ", "নাসিমা"];

export function sampleRows() {
  let seed = 7;
  const below = (n) => (seed = (seed * 48271) % 2147483647) % n;
  const pick = (list) => list[below(list.length)];
  const name = () => `${pick(FIRST)} ${pick(LAST)}`;
  const amount = () => (100 + below(9900)).toLocaleString("en-US");
  const make = [
    () =>
      `Dear ${name()}, your bill of ৳${amount()} is due on ${1 + below(28)} December. Please pay before the date to avoid a late fee. Thank you.`,
    () =>
      `Your OTP is ${100000 + below(900000)}. Don’t share it with anyone – our staff will never ask for it.`,
    () =>
      `প্রিয় ${pick(BANGLA)}, আপনার ${amount()} টাকা জমা হয়েছে। আমাদের সাথে থাকার জন্য ধন্যবাদ।`,
    () => `Tk ${amount()} received. Thank you for your payment.`,
  ];
  const wrong = ["0170000012", "8.80171E+12", "01200000345", "N/A"];
  const rows = [["Mobile", "Message", "Sent at"]];
  for (let i = 1; i <= 2000; i++) {
    const kind = below(100);
    if (kind < 2 && rows.length > 1) {
      rows.push([...rows[rows.length - 1]]);
      continue;
    }
    const number = kind < 5 ? pick(wrong) : `01${3 + below(7)}000${String(i).padStart(5, "0")}`;
    const which = below(10);
    rows.push([
      number,
      make[which < 4 ? 0 : which < 7 ? 1 : which < 9 ? 2 : 3](),
      `2026-11-${String(1 + below(30)).padStart(2, "0")} ${10 + below(9)}:${10 + below(50)}`,
    ]);
  }
  return rows;
}
