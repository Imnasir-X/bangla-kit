import {
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  realpath,
  rm,
  symlink,
  truncate,
  writeFile,
} from "node:fs/promises";
import { constants } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { zipFiles } from "bangla-kit/office";
import { createServer, GROUPS, SETS, type ServerOptions } from "../src/index.js";
import { openInside } from "../src/files.js";
import evals from "../evals/questions.json";

async function connect(opts?: ServerOptions): Promise<Client> {
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "test", version: "1" });
  await Promise.all([createServer(opts).connect(a), client.connect(b)]);
  return client;
}
interface Answer {
  data: Record<string, never>;
  text: string;
  isError: boolean;
}
async function ask(client: Client, name: string, args: object): Promise<Answer> {
  const r = await client.callTool({ name, arguments: args as Record<string, unknown> });
  return {
    data: r.structuredContent as Answer["data"],
    text: (r.content as { text: string }[])[0]!.text,
    isError: r.isError === true,
  };
}

let folder: string;
let client: Client;
const data = async (name: string, args: object) => (await ask(client, name, args)).data;

beforeAll(async () => {
  folder = await mkdtemp(join(tmpdir(), "bangla-kit-"));
  client = await connect({ files: folder });
  // The client checks each structured answer against the schema the server published.
  await client.listTools();
});
afterAll(() => rm(folder, { recursive: true, force: true }));

describe("what an assistant is told", () => {
  it("publishes the shape of every answer", async () => {
    const { tools } = await client.listTools();
    expect(tools).toHaveLength(Object.values(GROUPS).flat().length);
    for (const t of tools) {
      expect(t.outputSchema?.properties, t.name).toBeTruthy();
      for (const [key, p] of Object.entries(t.inputSchema.properties ?? {}))
        expect((p as { description?: string }).description, `${t.name}.${key}`).toBeTruthy();
    }
  });

  it("names only tools that are loaded in the instructions", async () => {
    expect(client.getInstructions()).toContain("check_answer");
    const small = await connect({ only: ["units"] });
    expect(small.getInstructions()).not.toMatch(/to_taka|check_answer|Rules/);
    const sms = await connect({ only: ["sms"] });
    expect(sms.getInstructions()).toContain("check_sms_campaign");
  });

  it("has sets for one kind of work", async () => {
    for (const set of Object.keys(SETS)) {
      const { tools } = await (await connect({ only: [set] })).listTools();
      expect(tools.length, set).toBeGreaterThan(5);
      expect(tools.length, set).toBeLessThan(22);
    }
  });

  it("says how to put an error right", async () => {
    expect((await ask(client, "to_taka", { amount: "১২ লাখ" })).text).toContain("parse_amount");
    expect((await ask(client, "bangla_date", { date: "25/12/2026" })).text).toContain("2026-12-25");
    expect((await ask(client, "bd_district", { district: "Foo" })).text).toContain("division");
  });

  it("offers ready-made requests, each only with its tools", async () => {
    const { prompts } = await client.listPrompts();
    expect(prompts.map((p) => p.name).sort()).toEqual([
      "check_invoice",
      "complaint_report",
      "review_answer",
      "write_sms",
    ]);
    const text = async (name: string, args: Record<string, string>) => {
      const { messages } = await client.getPrompt({ name, arguments: args });
      return (messages[0]!.content as { text: string }).text;
    };
    expect(await text("check_invoice", { document: "৳৫" })).toContain("৳৫");
    expect(await text("write_sms", { about: "ঈদ" })).not.toContain("costPerSegment");
    expect(await text("write_sms", { about: "ঈদ", price: "0.5" })).toContain("costPerSegment 0.5");
    expect(await text("review_answer", { source: "A", answer: "B" })).toContain("check_answer");
    expect(await text("complaint_report", { messages: "x" })).toContain("read_customer_messages");
    const units = await connect({ only: ["units"] });
    expect(units.getServerCapabilities()?.prompts).toBeUndefined();
  });
});

describe("whole jobs", () => {
  it("marks exam answers and leaves the doubtful ones to a person", async () => {
    const r = await data("check_exam_answers", {
      answers: [
        { key: "১/৩", answer: "এক তৃতীয়াংশ" },
        { key: "৫ সেমি", answer: "৫ মিটার" },
        { key: "9.8", answer: "10" },
        { key: "মাইটোকন্ড্রিয়া", answer: "কোষের শক্তিঘর" },
      ],
      tolerance: 0.03,
    });
    expect(r).toMatchObject({ right: 2, wrong: 1, unsure: 1 });
    expect((r.results as unknown as { why: string }[]).map((x) => x.why)).toEqual([
      "same-value",
      "other-value",
      "rounded",
      "words",
    ]);
    expect(await data("check_reaction", { reaction: "H₂ + O₂ → H₂O" })).toMatchObject({
      balanced: false,
    });
    expect((await ask(client, "check_reaction", { reaction: "hello" })).text).toContain(
      "Not a reaction",
    );
  });

  it("finds a wrong figure in an answer", async () => {
    const r = await data("check_answer", {
      source: "বিল: ৳১,২৫০, জরিমানা ৳৫০",
      answer: "বিল এক হাজার দুইশত পঞ্চাশ টাকা, জরিমানা ৭৫ টাকা",
    });
    expect(r).toMatchObject({ ok: false });
    expect(r.figures).toMatchObject([{ status: "found" }, { value: "75", status: "not-found" }]);
  });

  it("hides private details and does not repeat them", async () => {
    const r = await ask(client, "hide_private_details", {
      text: "আমি রহিম, 01712345678, pin 4321",
      names: ["Rahim"],
    });
    expect(r.data.text).toBe("আমি [NAME_1], [PHONE_1], pin [CODE_1]");
    expect(r.text).not.toMatch(/01712345678|4321/);
  });

  it("checks a list of SMS", async () => {
    const bill = "Your bill is “due” today";
    const r = await data("check_sms_campaign", {
      rows: [
        { number: "01712345678", message: bill },
        { number: "0171234567", message: bill },
        { number: "01712345678", message: bill },
      ],
      costPerSegment: "0.35",
      banglaCostPerSegment: "0.40",
    });
    expect(r).toMatchObject({
      counts: { send: 1, wrong: 1, repeat: 1 },
      cost: { before: "0.80", after: "0.35" },
      problems: [
        { row: 1, status: "wrong", reason: "Too short" },
        { row: 2, status: "repeat", sameAsRow: 0 },
      ],
    });
    const one = await data("check_sms_campaign", {
      rows: [{ number: "01712345678", message: "আমি" }],
      costPerSegment: 1,
    });
    expect(one.cost).toMatchObject({ before: "1.00" });
  });

  it("counts complaints", async () => {
    const messages = ["balance theke taka kete nise keno", "signal nai", "আজ কী বার"];
    const r = await data("read_customer_messages", { messages });
    expect(r.counts).toMatchObject({ total: 3, problem: 2, unread: 1 });
    expect(r.byMessage).toEqual([["money-cut"], ["signal"], []]);
    const many = await data("read_customer_messages", { messages: Array(201).fill("signal nai") });
    expect(many.byMessage).toBeUndefined();
  });

  it("compares papers and works out an age", async () => {
    expect(
      await data("compare_papers", { kind: "date", values: ["12/03/1999", "1999-12-03"] }),
    ).toMatchObject({ verdict: "different", swapped: true });
    expect(await data("exact_age", { birth: "১২ মার্চ ১৯৯৯", on: "01/01/2027" })).toEqual({
      years: 27,
      months: 9,
      days: 20,
    });
    expect((await ask(client, "exact_age", { birth: "x", on: "2026-01-01" })).isError).toBe(true);
  });

  it("finds upazilas", async () => {
    expect((await data("bd_upazila", { name: "শিবগঞ্জ" })).upazilas).toHaveLength(2);
    expect(
      (await data("bd_upazila", { name: "Shibganj", district: "Bogra" })).upazilas,
    ).toHaveLength(1);
    const all = (await data("bd_upazila", { district: "Bogura" })).upazilas as unknown as unknown[];
    expect(all.length).toBeGreaterThan(5);
    expect((await ask(client, "bd_upazila", {})).isError).toBe(true);
    expect((await ask(client, "bd_upazila", { name: "Foo" })).text).toContain("only the district");
  });

  it("does not fill the chat with thousands of problems", async () => {
    const r = await data("check_bangla", { text: "া".repeat(1000) });
    expect(r.total).toBeGreaterThan(400);
    expect(r.issues).toHaveLength(100);
  });
});

describe("convert_bijoy_file", () => {
  const word = (font: string, more = "") =>
    zipFiles([
      {
        name: "word/document.xml",
        data: new TextEncoder().encode(
          `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:rPr><w:rFonts w:ascii="${font}" w:hAnsi="${font}"/></w:rPr><w:t>Avgvi †mvbvi</w:t>${more}</w:r></w:p></w:body></w:document>`,
        ),
      },
    ]);
  const convert = (path: string) => ask(client, "convert_bijoy_file", { path });

  it("is there only when the user named a folder", async () => {
    const { tools } = await (await connect()).listTools();
    expect(tools.map((t) => t.name)).not.toContain("convert_bijoy_file");
    const mine = (await client.listTools()).tools.find((t) => t.name === "convert_bijoy_file");
    expect(mine?.annotations?.readOnlyHint).toBe(false);
  });

  it("saves a new file and never replaces one", async () => {
    await mkdir(join(folder, "old"));
    // A symbol that the font alone knows.
    const before = await word("SutonnyMJ", '<w:sym w:font="SutonnyMJ" w:char="F001"/>');
    await writeFile(join(folder, "old", "letter.docx"), before);
    const first = await convert("old/letter.docx");
    expect(first.data).toMatchObject({
      saved: join("old", "letter-unicode.docx"),
      words: 2,
      preview: "আমার সোনার",
      notes: ["1 inserted symbols were left as they are"],
    });
    expect((await convert("old/letter.docx")).data.saved).toBe(
      join("old", "letter-unicode-2.docx"),
    );
    expect(await readdir(join(folder, "old"))).toHaveLength(3);
    expect(new Uint8Array(await readFile(join(folder, "old", "letter.docx")))).toEqual(before);
  });

  it("stays inside the folder", async () => {
    const outside = await mkdtemp(join(tmpdir(), "bangla-kit-out-"));
    await writeFile(join(outside, "secret.docx"), await word("SutonnyMJ"));
    await symlink(join(outside, "secret.docx"), join(folder, "link.docx"));
    for (const path of [
      join(outside, "secret.docx"),
      `../${outside.split("/").pop()}/secret.docx`,
      "link.docx",
    ])
      expect((await convert(path)).text, path).toContain("outside the folder");
    expect(await readdir(outside)).toEqual(["secret.docx"]);
    await rm(outside, { recursive: true });
  });

  it("checks the opened file, in case a link took its place after the first check", async () => {
    const outside = await mkdtemp(join(tmpdir(), "bangla-kit-out-"));
    await writeFile(join(outside, "secret.docx"), "x");
    await writeFile(join(folder, "mine.docx"), "x");
    const base = await realpath(folder);
    await symlink(outside, join(base, "swapped"));
    // The name is inside the folder, and the file is not.
    const secret = join(base, "swapped", "secret.docx");
    await expect(openInside(base, secret, constants.O_RDONLY)).rejects.toThrow(
      "outside the folder",
    );
    const mine = await openInside(base, join(base, "mine.docx"), constants.O_RDONLY);
    expect((await mine.readFile()).toString()).toBe("x");
    await mine.close();
    await rm(outside, { recursive: true });
  });

  it("says when the folder itself is gone", async () => {
    const gone = await connect({ files: join(folder, "gone") });
    const r = await ask(gone, "convert_bijoy_file", { path: "a.docx" });
    expect(r.text).toContain("choose it again");
  });

  it("explains what it cannot convert", async () => {
    await writeFile(join(folder, "plain.docx"), await word("Arial"));
    await writeFile(join(folder, "huge.docx"), "");
    await truncate(join(folder, "huge.docx"), 51 * 1024 * 1024);
    await writeFile(join(folder, "note.txt"), "hi");
    await mkdir(join(folder, "folder"));
    expect((await convert("missing.docx")).text).toContain("There is no file");
    expect((await convert("folder")).text).toContain("is not a file");
    expect((await convert("huge.docx")).text).toContain("larger than 50 MB");
    expect((await convert("plain.docx")).text).toContain("No Bijoy text");
    expect((await convert("note.txt")).isError).toBe(true);
  });
});

// Each question for an assistant comes with the calls that answer it, so the answers stay true.
describe("evaluation questions", () => {
  it.each(evals)("$question", async ({ calls, found }) => {
    let last = "";
    for (const { tool, args } of calls) {
      const r = await ask(client, tool, args);
      expect(r.isError, r.text).toBe(false);
      last = r.text;
    }
    expect(last).toContain(found);
  });
});
