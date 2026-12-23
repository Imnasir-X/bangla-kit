/* global self */
// Does the heavy work away from the page, so that a list of 100,000 rows does not freeze it.
import {
  checkCampaign,
  guessCampaignColumns,
  readTable,
  writeWorkbook,
  WRONG_NUMBER_REASONS,
} from "../lib/campaign.js";

let table = [];
let last;

const jobs = {
  async open({ file, rows }) {
    table = rows ?? (await readTable(file));
    if (table.length === 0) throw new Error("This file has no rows");
    const width = table.slice(0, 200).reduce((n, r) => Math.max(n, r.length), 0);
    return {
      guess: guessCampaignColumns(table),
      first: Array.from({ length: width }, (_, i) => table[0][i] ?? ""),
      count: table.length,
    };
  },

  check({ header, number, message, date, text, options }) {
    const body = table.slice(header ? 1 : 0);
    const titles = header ? table[0].map((t) => t.trim().toLowerCase()) : [];
    const fill = (row) =>
      text.replace(/\{([^{}]+)\}/g, (all, name) => {
        const at = titles.indexOf(name.trim().toLowerCase());
        return at < 0 ? all : (row[at] ?? "").trim();
      });
    const messages = body.map((r) => ({
      number: r[number] ?? "",
      message: message < 0 ? fill(r) : (r[message] ?? ""),
      ...(date >= 0 && { date: r[date] ?? "" }),
    }));
    const report = checkCampaign(messages, options);
    last = { report, messages, skip: header ? 2 : 1 };
    const wrong = {};
    for (const r of report.rows) if (r.wrong) wrong[r.wrong] = (wrong[r.wrong] ?? 0) + 1;
    const { counts, sameNumber, segments, cost, operators, groups } = report;
    return {
      counts,
      sameNumber,
      segments,
      cost,
      operators,
      groups: groups.slice(0, 20),
      groupCount: groups.length,
      wrong: Object.entries(wrong)
        .sort((a, b) => b[1] - a[1])
        .map(([code, n]) => [WRONG_NUMBER_REASONS[code], n]),
    };
  },

  async save() {
    const { report, messages, skip } = last;
    const send = [["Number", "Message", "SMS each", "Text changed"]];
    const problems = [["Row in your file", "Number", "Problem", "Message"]];
    report.rows.forEach((r, i) => {
      const { number, message } = messages[i];
      if (r.status === "send")
        send.push([r.number, r.text, r.segmentsAfter, r.text === message ? "" : "yes"]);
      else
        problems.push([
          i + skip,
          number,
          r.status === "wrong"
            ? WRONG_NUMBER_REASONS[r.wrong]
            : r.status === "empty"
              ? "No message"
              : `Same number and message as row ${r.repeatOf + skip}`,
          message,
        ]);
    });
    return writeWorkbook([
      { name: "Send", rows: send, widths: [16, 90, 10, 13] },
      { name: "Problems", rows: problems, widths: [16, 20, 38, 90] },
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
