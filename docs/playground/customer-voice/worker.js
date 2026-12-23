/* global self */
import { extendPack, readMessages, readTable, TELCO_PACK, writeWorkbook } from "../lib/messages.js";

let table = [];
let last;
const jobs = {
  async open({ file, lines }) {
    table = lines ? lines.map((l) => [l]) : await readTable(file);
    const width = table.slice(0, 200).reduce((n, r) => Math.max(n, r.length), 0);
    // The column with the longest text is almost always the message.
    const size = Array.from({ length: width }, (_, c) =>
      table.slice(1, 200).reduce((n, r) => n + (r[c] ?? "").length, 0),
    );
    return {
      count: table.length,
      first: Array.from({ length: width }, (_, i) => table[0][i] ?? ""),
      guess: size.indexOf(Math.max(...size)),
    };
  },
  read({ column, header, own }) {
    const messages = table.slice(header ? 1 : 0).map((r) => r[column] ?? "");
    const report = readMessages(messages, extendPack(TELCO_PACK, own));
    last = { report, messages };
    const { counts, topics, unread, unreadWords } = report;
    return { counts, topics, unread: unread.slice(0, 30), unreadWords };
  },
  save() {
    const label = new Map(TELCO_PACK.topics.map((t) => [t.id, t.label]));
    const { report, messages } = last;
    return writeWorkbook([
      {
        name: "Messages",
        rows: [
          ["Message", "About", "Words that decided it"],
          ...report.readings.map((r, i) => [
            messages[i],
            r.topics.map((t) => label.get(t.id)).join("; ") ||
              (r.praise ? "Praise" : messages[i].trim() ? "Not understood" : ""),
            r.topics.map((t) => t.because.join(" + ")).join("; "),
          ]),
        ],
        widths: [90, 40, 40],
      },
      {
        name: "Summary",
        rows: [
          ["About", "Messages", "Percent of all"],
          ...report.topics.map((t) => [t.label, t.count, Number(t.percent)]),
          ["Praise", report.counts.praise, ""],
          ["Not understood", report.counts.unread, ""],
        ],
        widths: [40, 12, 14],
      },
    ]);
  },
};
self.onmessage = async ({ data: { id, job, input } }) => {
  try {
    self.postMessage({ id, result: await jobs[job](input ?? {}) });
  } catch (e) {
    self.postMessage({ id, error: e.message });
  }
};
