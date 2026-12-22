import { describe, expect, it } from "vitest";
import { optimizeSms, smsInfo } from "../src/index.js";

describe("optimizeSms", () => {
  it("brings an English message with typed quotes and ৳ back to the 160 limit", () => {
    const text =
      "Dear customer, your bill of ৳1,250 is due on 15 July – please pay by Sunday to avoid a “late fee”. Thank you…";
    const r = optimizeSms(text, {
      costPerSegment: { "GSM-7": "0.35", "UCS-2": "0.35" },
      recipients: 1000,
    });
    expect(r.before.segments).toBe(2);
    expect(r.after).toMatchObject({ encoding: "GSM-7", segments: 1, cost: "350.00" });
    expect(r.before.cost).toBe("700.00");
    expect(r.savedSegments).toBe(1);
    expect(r.text).toBe(
      'Dear customer, your bill of Tk 1,250 is due on 15 July - please pay by Sunday to avoid a "late fee". Thank you...',
    );
    expect(r.changes).toContainEqual({ code: "taka", from: "৳", to: "Tk", count: 1 });
    expect(r.changes.filter((c) => c.code === "plain").map((c) => c.from)).toEqual([
      "–",
      "“",
      "”",
      "…",
    ]);
    expect(r.unitsToNextSaving).toBe(0);
  });

  it("spaces Tk correctly", () => {
    const pad = "x".repeat(80);
    expect(optimizeSms(`${pad} ৳ 500`).text).toBe(`${pad} Tk 500`);
    expect(optimizeSms(`${pad} 500৳`).text).toBe(`${pad} 500 Tk`);
  });

  it("returns the message unchanged when nothing is saved", () => {
    const text = "Your “code” is 1234  ";
    const r = optimizeSms(text);
    expect(r.text).toBe(text);
    expect(r.changes).toEqual([]);
    expect(r.after).toBe(r.before);
  });

  it("uses prices when they differ by encoding", () => {
    const text = "Offer – call now";
    const same = optimizeSms(text, { costPerSegment: "0.30" });
    expect(same.changes).toEqual([]);
    const r = optimizeSms(text, { costPerSegment: { "GSM-7": "0.20", "UCS-2": "0.30" } });
    expect(r.after.encoding).toBe("GSM-7");
    expect(r.savedSegments).toBe(0);
    expect(r.changes).toHaveLength(1);
    expect(optimizeSms(text, { costPerSegment: { "GSM-7": "0.60", "UCS-2": "0.30" } }).text).toBe(
      text,
    );
    // A price for one encoding only: compare by segments
    expect(optimizeSms(text, { costPerSegment: { "UCS-2": "0.30" } }).changes).toEqual([]);
  });

  it("names the emoji that keeps an English message Unicode, and leaves the quotes alone", () => {
    const text = `“Sale” today 🎉 ${"x".repeat(70)}`;
    const r = optimizeSms(text);
    expect(r.blockers).toEqual(["🎉"]);
    expect(r.text).toBe(text);
    expect(optimizeSms("Pay ১০০ now").blockers).toEqual(["১", "০"]);
  });

  it("never changes Bangla words", () => {
    const text = "আপনার বিল ৳৫০০ – ধন্যবাদ";
    const r = optimizeSms(text);
    expect(r.text).toBe(text);
    expect(r.blockers).toEqual([]);
  });

  it("stores Bangla letters as one character when that saves a segment", () => {
    // য় as two characters, 40 times
    const two = "য\u09BC";
    const text = "ক".repeat(32) + two.repeat(20) + "ড\u09BCঢ\u09BCকে\u09BEকে\u09D7";
    const r = optimizeSms(text);
    expect(r.before.segments).toBe(2);
    expect(r.after.segments).toBe(1);
    expect(r.text.normalize("NFD")).toBe(text.normalize("NFD"));
    expect(r.changes.find((c) => c.to === "\u09DF")).toMatchObject({ code: "compact", count: 20 });
  });

  it("removes invisible characters and spare spaces", () => {
    const body = "ক".repeat(64);
    const r = optimizeSms(`  \u200B${body}  \n\n\n\nখ  গ `);
    expect(r.before.segments).toBe(2);
    expect(r.text).toBe(`${body}\n\nখ গ`);
    expect(r.after.segments).toBe(1);
    expect(new Set(r.changes.map((c) => c.code))).toEqual(new Set(["hidden", "space"]));
  });

  it("keeps the joiner that র‍্যা needs", () => {
    const text = "র\u200D্যাব " + "ক".repeat(66) + "  ";
    expect(optimizeSms(text).text).toContain("র\u200D্যা");
  });

  it("says how many units to cut for the next saving", () => {
    expect(optimizeSms("a".repeat(163)).unitsToNextSaving).toBe(3);
    expect(optimizeSms("a".repeat(153 * 2 + 5)).unitsToNextSaving).toBe(5);
    expect(optimizeSms("ক".repeat(75)).unitsToNextSaving).toBe(5);
    const limits = { "GSM-7": { single: 100, multi: 90 } };
    expect(optimizeSms("a".repeat(104), { limits }).unitsToNextSaving).toBe(4);
  });

  it("the advice is true: cutting that many units saves a segment", () => {
    for (let n = 1; n < 700; n++) {
      const r = optimizeSms("a".repeat(n));
      if (r.unitsToNextSaving === 0) expect(r.after.segments).toBe(1);
      else {
        expect(smsInfo("a".repeat(n - r.unitsToNextSaving)).segments).toBe(r.after.segments - 1);
        expect(smsInfo("a".repeat(n - r.unitsToNextSaving + 1)).segments).toBe(r.after.segments);
      }
    }
  });
});
