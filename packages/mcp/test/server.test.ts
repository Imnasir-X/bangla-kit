import { describe, expect, it, beforeAll } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createServer, VERSION } from "../src/index.js";

let client: Client;

beforeAll(async () => {
  const [clientT, serverT] = InMemoryTransport.createLinkedPair();
  await createServer().connect(serverT);
  client = new Client({ name: "test", version: "0.0.0" });
  await client.connect(clientT);
});

async function call(name: string, args: Record<string, unknown>) {
  const res = (await client.callTool({ name, arguments: args })) as {
    content: { type: string; text: string }[];
    isError?: boolean;
  };
  return { text: res.content[0]?.text ?? "", isError: res.isError ?? false };
}

describe("bangla-kit MCP server", () => {
  it("lists one tool per function, each with a description and schema", async () => {
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual([
      "bangla_date",
      "clean_text",
      "convert_digits",
      "format_lakh",
      "from_words",
      "to_ordinal",
      "to_taka",
      "to_words",
      "verify_amount",
    ]);
    for (const t of tools) {
      expect(t.description?.length).toBeGreaterThan(30);
      expect(t.inputSchema.type).toBe("object");
      expect(t.annotations?.readOnlyHint).toBe(true);
    }
  });
  it("to_words", async () => {
    expect((await call("to_words", { number: 1250000 })).text).toBe("বারো লক্ষ পঞ্চাশ হাজার");
    expect((await call("to_words", { number: "১০০", hundred: "colloquial" })).text).toBe("একশো");
    expect((await call("to_words", { number: "0.123456", maxFractionDigits: 2 })).text).toBe(
      "শূন্য দশমিক এক দুই",
    );
  });
  it("to_taka", async () => {
    expect((await call("to_taka", { amount: "1250.50" })).text).toBe(
      "এক হাজার দুই শত পঞ্চাশ টাকা পঞ্চাশ পয়সা মাত্র",
    );
  });
  it("format_lakh", async () => {
    expect((await call("format_lakh", { number: 1234567, digits: "bn" })).text).toBe("১২,৩৪,৫৬৭");
  });
  it("convert_digits", async () => {
    expect((await call("convert_digits", { text: "২০২৬", to: "en" })).text).toBe("2026");
  });
  it("clean_text", async () => {
    expect((await call("clean_text", { text: "আমি  ভাত খাই ।" })).text).toBe("আমি ভাত খাই।");
  });
  it("bangla_date", async () => {
    const d = JSON.parse((await call("bangla_date", { date: "2026-11-07" })).text);
    expect(d.formatted).toBe("২২ কার্তিক ১৪৩৩");
    const today = JSON.parse((await call("bangla_date", {})).text);
    expect(today.year).toBeGreaterThan(1430);
  });
  it("from_words", async () => {
    expect((await call("from_words", { text: "বারো লক্ষ পঞ্চাশ হাজার" })).text).toBe("1250000");
  });
  it("to_ordinal", async () => {
    expect((await call("to_ordinal", { n: 4, style: "short" })).text).toBe("৪র্থ");
  });
  it("verify_amount reports match", async () => {
    const r = JSON.parse(
      (
        await call("verify_amount", {
          figure: "৳1,250.50",
          words: "এক হাজার দুই শত পঞ্চাশ টাকা পঞ্চাশ পয়সা মাত্র",
        })
      ).text,
    );
    expect(r.status).toBe("match");
    expect(r.figureValue).toBe("1250.50");
    expect(r.wordsValue).toBe("1250.50");
  });
  it("verify_amount reports mismatch with expected words", async () => {
    const r = JSON.parse(
      (
        await call("verify_amount", {
          figure: "1250",
          words: "এক হাজার দুই শত ষাট টাকা মাত্র",
        })
      ).text,
    );
    expect(r.status).toBe("mismatch");
    expect(r.expectedWords).toContain("পঞ্চাশ");
  });
  it("verify_amount reports unreadable", async () => {
    const r = JSON.parse(
      (await call("verify_amount", { figure: "12.345", words: "বারো টাকা" })).text,
    );
    expect(r.status).toBe("unreadable");
    expect(r.reason).toContain("two decimal places");
  });
  it("reports its version from package.json", () => {
    expect(VERSION).toMatch(/^\d+\.\d+\.\d+$/);
  });
  it("returns a tool error for bad input instead of crashing", async () => {
    const r = await call("to_words", { number: "abc" });
    expect(r.isError).toBe(true);
    expect(r.text).toMatch(/^Error:/);
  });
});
