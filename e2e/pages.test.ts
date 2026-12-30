import { expect, test } from "./site.js";

const PAGES = [
  "",
  "application-desk/",
  "voice/",
  "banglish/",
  "bijoy-to-unicode/",
  "sms-calculator/",
  "sms-campaign/",
  "customer-voice/",
  "order-reader/",
  "factory-voice/",
  "ai-guard/",
  "name-match/",
  "functions/",
  "review/",
];

for (const path of PAGES) {
  test(`/${path} opens and fits a phone`, async ({ page, site }) => {
    await page.setViewportSize({ width: 360, height: 760 });
    await page.goto(site.url + path, { waitUntil: "networkidle" });
    await expect(page.locator("h1:visible")).toHaveCount(1);
    const sideways = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(sideways).toBeLessThanOrEqual(0);
  });
}

test("Bijoy text pasted while the page still loads is converted", async ({ page, site }) => {
  await page.route("**/lib/*.js", async (r) => {
    await new Promise((done) => setTimeout(done, 300));
    await r.continue();
  });
  await page.goto(`${site.url}bijoy-to-unicode/`, { waitUntil: "commit" });
  await page.fill("#bj", "¯_vbxq miKvi");
  await expect(page.locator("#uni")).toHaveValue("স্থানীয় সরকার");
});

test("Banglish is read by the sentence, and an unsure word can be changed", async ({
  page,
  site,
}) => {
  await page.goto(`${site.url}banglish/`);
  await page.fill("#in", "ami boi pore ghumabo");
  await expect(page.locator("#engine")).toContainText("Reading whole sentences");
  await expect(page.locator("#out")).toHaveText("আমি বই পড়ে ঘুমাবো");
  await page.fill("#in", "pore");
  await expect(page.locator("#out")).toHaveText("পরে");
  await page.click("#out button");
  await page.click("#choices button:nth-child(2)");
  await expect(page.locator("#out")).not.toHaveText("পরে");
  await expect(page.locator("#out button")).toHaveCount(0);
});

test("Banglish still works when the sentence model does not load", async ({ page, site }) => {
  await page.route("**/model.bin.gz", (r) => r.abort());
  await page.goto(`${site.url}banglish/`);
  await page.fill("#in", "taka kete nise keno");
  await expect(page.locator("#engine")).toContainText("one word at a time");
  await expect(page.locator("#out")).toHaveText("টাকা কেটে নিছে কেন");
});

test("a spoken sentence fills the form, and asks when a word means two things", async ({
  page,
  site,
}) => {
  // Stands in for the browser's own speech recognition, which needs a microphone and the internet.
  await page.addInitScript(() => {
    class Fake {
      onresult?: (e: unknown) => void;
      onend?: () => void;
      start(): void {
        const transcript = "রহিমকে দেড় হাজার টাকা পাঠাও কাল বিকাল চারটায়";
        this.onresult?.({ results: [[{ transcript }]] });
        this.onend?.();
      }
    }
    Object.assign(window, { SpeechRecognition: Fake, webkitSpeechRecognition: Fake });
  });
  await page.goto(`${site.url}voice/`);
  await page.click("#speak");
  const field = (label: string) => page.locator(".field", { hasText: label });
  await expect(field("Amount").locator("strong")).toHaveText("৳১,৫০০");
  await expect(field("To ·").locator("strong")).toHaveText("রহিম");
  await expect(field("Time").locator("strong")).toHaveText("বিকাল ৪:০০");
  await expect(field("Date")).toHaveClass(/ask/);
  await field("Date").locator("button").nth(1).click();
  await expect(field("Date")).toHaveClass(/filled/);
  await expect(page.locator("#aloud")).toContainText("এক হাজার দুইশো পঞ্চাশ টাকা পঞ্চাশ পয়সা");
});

test("a spoken line becomes an entry, and what is unclear is asked", async ({ page, site }) => {
  await page.setViewportSize({ width: 360, height: 760 });
  await page.goto(`${site.url}factory-voice/`);
  await expect(page.locator(".who")).toHaveText("শেফালি আক্তার");
  await expect(page.locator(".value")).toHaveText("১,৫০০ টাকা");
  await expect(page.locator("#state")).toHaveClass("ok");

  await page.fill("#line", "রহিমকে হাসশো টাকা দিছি");
  await expect(page.locator("#state")).toHaveClass("wait");
  await page.getByRole("button", { name: "৭০০ টাকা" }).click();
  await expect(page.locator(".value")).toHaveText("৭০০ টাকা");
  await expect(page.locator("#state")).toHaveClass("ok");

  // Two workers are called Karim. Another one can still be picked.
  await page.fill("#line", "করিমরে দুইশো টাকা দিছি");
  await expect(page.locator(".choices button")).toHaveCount(2);
  await page.locator(".choices select").selectOption({ label: "জসিম উদ্দিন" });
  await expect(page.locator(".who")).toHaveText("জসিম উদ্দিন");

  const sideways = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  expect(sideways).toBeLessThanOrEqual(0);
});

test("a customer's message becomes an order, and what is unclear is asked", async ({
  page,
  site,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.setViewportSize({ width: 360, height: 760 });
  await page.goto(`${site.url}order-reader/`);
  const box = (id: string) => page.locator(".field", { has: page.locator(`#f-${id}`) });

  await page.fill(
    "#message",
    "nam Rakib, basa 12 road 5 uttara dhaka, 01700000001, kalo panjabi 42 size, 1250 tk",
  );
  await expect(page.locator("#f-phone")).toHaveValue("01700000001");
  await expect(page.locator("#f-area")).toHaveValue("Uttara, Dhaka");
  await expect(page.locator(".field.sure")).toHaveCount(6);
  await page.click("#copy");
  await expect(page.locator("#copy")).toHaveText("কপি হয়েছে");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    "নাম: Rakib\nফোন: 01700000001\nঠিকানা: basa 12 road 5 uttara dhaka\n" +
      "থানা ও জেলা: Uttara, Dhaka\nপণ্য: kalo panjabi 42 size\nটাকা: 1250",
  );

  // Two numbers, a thana in many districts, and part of the money is paid.
  await page.locator(".example").nth(2).click();
  await expect(box("phone")).toHaveClass(/check/);
  await expect(box("area")).toHaveClass(/check/);
  await expect(box("amount")).toHaveClass(/check/);
  await expect(page.locator("#f-area")).toHaveValue("");
  await box("phone").getByRole("button", { name: "01600000003" }).click();
  await expect(page.locator("#f-phone")).toHaveValue("01600000003");
  await expect(box("phone")).toHaveClass(/done/);
  await page.fill("#f-area", "Kaliganj, Gazipur");
  await expect(box("area")).toHaveClass(/done/);
  // What nobody has looked at yet stays marked in the copy.
  await page.click("#copy");
  const copied = () => page.evaluate(() => navigator.clipboard.readText());
  await expect.poll(copied).toMatch(/^ফোন: 01600000003$/m);
  expect(await copied()).toMatch(/^থানা ও জেলা: Kaliganj, Gazipur$/m);
  expect(await copied()).toMatch(/^টাকা: \d+ \(দেখে নিন\)$/m);

  const sideways = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  expect(sideways).toBeLessThanOrEqual(0);
});
