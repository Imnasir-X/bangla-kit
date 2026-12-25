import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

const say = (text: string) => ({
  messages: [{ role: "user" as const, content: { type: "text" as const, text } }],
});

/** Ready-made requests, which many apps show as slash commands. Each needs its tools. */
export function registerPrompts(server: McpServer, has: (tool: string) => boolean): void {
  if (has("verify_amount"))
    server.registerPrompt(
      "check_invoice",
      {
        title: "Check a Bangla invoice or cheque",
        description: "Compare every amount with its words, and add up the total.",
        argsSchema: { document: z.string().describe("The text of the invoice or cheque.") },
      },
      ({ document }) =>
        say(
          `Check this document. For every amount that is also written in Bangla words, call verify_amount with both as written. Read amounts with parse_amount before you add them up, and compare the sum with the total. Answer with a table: what it is, the figure, the words, and whether they agree. Say first how many problems you found. Do not correct the document yourself.\n\n<document>\n${document}\n</document>`,
        ),
    );
  if (has("optimize_sms"))
    server.registerPrompt(
      "write_sms",
      {
        title: "Write a Bangla SMS that costs less",
        description: "Three versions of a message, each with its real length and cost.",
        argsSchema: {
          about: z.string().describe("What the message should say."),
          price: z.string().optional().describe("Your price for one SMS in taka."),
        },
      },
      ({ about, price }) =>
        say(
          `Write three short versions of this SMS in plain, polite Bangla: ${about}\n\nCall optimize_sms for each${price ? ` with costPerSegment ${price}` : ""}. Bangla allows 70 characters in one SMS, so aim for one. Show each version with its characters, its number of SMS${price ? " and its cost" : ""}, and say which one you would send. Do not invent an offer, a price or a date that I did not give.`,
        ),
    );
  if (has("check_answer"))
    server.registerPrompt(
      "review_answer",
      {
        title: "Review a reply before it is sent",
        description: "Check the figures in a Bangla reply against the record it is about.",
        argsSchema: {
          source: z.string().describe("The bill, policy or record."),
          answer: z.string().describe("The reply to the customer."),
        },
      },
      ({ source, answer }) =>
        say(
          `Review this reply to a customer before it is sent. Call check_answer with the source and the answer. For each figure that is not found, say whether it is a sum that can be explained or a mistake. Then read the words yourself: does the reply say anything that the source does not? End with "send" or "do not send", and the corrected reply if it needs one.\n\n<source>\n${source}\n</source>\n\n<answer>\n${answer}\n</answer>`,
        ),
    );
  if (has("read_customer_messages"))
    server.registerPrompt(
      "complaint_report",
      {
        title: "Report on customer complaints",
        description: "Count what mobile customers complain about, and what to do first.",
        argsSchema: { messages: z.string().describe("The messages, one on each line.") },
      },
      ({ messages }) =>
        say(
          `These are messages from mobile customers, one on each line. Call read_customer_messages with all of them and use its counts, not your own. Report the three largest problems with their share, one example of each, and what to look into first. Then say how many messages fitted no topic, and what those seem to be about. Leave out names and phone numbers.\n\n<messages>\n${messages}\n</messages>`,
        ),
    );
}
