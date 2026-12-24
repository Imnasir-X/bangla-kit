import type { Page } from "@playwright/test";
import { expect, test } from "./site.js";

/** A photo of the given size as a file, drawn in the browser. */
async function photo(page: Page, name = "photo.png", colour = "#cc3366") {
  const data = await page.evaluate((c) => {
    const canvas = document.createElement("canvas");
    canvas.width = 900;
    canvas.height = 1200;
    const x = canvas.getContext("2d")!;
    x.fillStyle = c;
    x.fillRect(0, 0, 900, 1200);
    for (let i = 0; i < 4000; i++) {
      x.fillStyle = `hsl(${(i * 47) % 360} 60% 50%)`;
      x.fillRect((i * 131) % 900, (i * 197) % 1200, 9, 9);
    }
    return canvas.toDataURL("image/png").split(",")[1]!;
  }, colour);
  return { name, mimeType: "image/png", buffer: Buffer.from(data, "base64") };
}

test("finds the difference between two papers", async ({ page, site }) => {
  await page.goto(`${site.url}application-desk/#papers`);
  await page.fill("#nid-name", "MD. ABDUL KARIM");
  await page.fill("#ssc-name", "MOHAMMAD ABDUL KARIM");
  await page.click("#paperForm button.primary");
  await expect(page.locator("#lines")).toContainText("MOHAMMAD");
  await page.fill("#ssc-name", "MD. ABDUL KARIM");
  await expect(page.locator("#found")).toBeHidden(); // an old answer never stays beside new text
});

test("typed text is shown as text, never run", async ({ page, site }) => {
  await page.goto(`${site.url}application-desk/#papers`);
  await page.fill("#nid-name", "<img src=x onerror=alert(1)>");
  await page.fill("#ssc-name", "ABDUL");
  await page.click("#paperForm button.primary");
  await expect(page.locator("#found")).toBeVisible();
  await expect(page.locator("#found img")).toHaveCount(0);
});

test("makes a photo in the exact pixels and under the limit", async ({ page, site }) => {
  await page.goto(`${site.url}application-desk/#photo`);
  await page.setInputFiles("#file", await photo(page));
  await page.fill("#p-w", "300");
  await page.fill("#p-h", "300");
  await page.fill("#p-max", "40");
  await expect(page.locator("#photoSize")).toContainText("৩০০ × ৩০০");
  await expect(page.locator("#save")).toHaveAttribute("download", "photo-300x300.jpg");
  const made = await page.evaluate(async () => {
    const link = document.querySelector<HTMLAnchorElement>("#save")!;
    const blob = await (await fetch(link.href)).blob();
    const { width, height } = await createImageBitmap(blob);
    return { width, height, small: blob.size <= 40 * 1024, type: blob.type };
  });
  expect(made).toEqual({ width: 300, height: 300, small: true, type: "image/jpeg" });
});

test("a photo that is still opening does not return for the next customer", async ({
  page,
  site,
}) => {
  await page.addInitScript(() => {
    const decode = Image.prototype.decode;
    Image.prototype.decode = async function () {
      await decode.call(this);
      await new Promise((done) => setTimeout(done, 400));
    };
  });
  page.on("dialog", (d) => d.accept());
  await page.goto(`${site.url}application-desk/#photo`);
  await page.setInputFiles("#file", await photo(page));
  await page.click("#next");
  await page.waitForTimeout(700);
  await page.fill("#p-w", "300");
  await page.fill("#p-h", "300");
  await page.waitForTimeout(200);
  await expect(page.locator("#photoOut")).toBeHidden();
});

test("keeps nothing about a customer", async ({ page, site }) => {
  page.on("dialog", (d) => d.accept());
  await page.goto(`${site.url}application-desk/#form`);
  await page.fill("#f-name", "SALMA KHATUN");
  expect(await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }))).toBe(
    "{}",
  );
  await page.click("#next");
  await expect(page.locator("#f-name")).toHaveValue("");
});

test("works with the internet off, after one visit", async ({ context, page, site }) => {
  await page.goto(`${site.url}application-desk/`);
  await expect(page.locator("#offline")).toBeVisible();
  const picture = await photo(page);
  await site.stop();
  await page.close();

  const again = await context.newPage();
  await again.goto(`${site.url}application-desk/`);
  await again.click('a[href="#papers"]');
  await again.click("#sample");
  await expect(again.locator("#summary")).not.toBeEmpty();
  await again.goto(`${site.url}application-desk/#photo`);
  await again.setInputFiles("#file", picture);
  await again.fill("#p-w", "300");
  await again.fill("#p-h", "80");
  await expect(again.locator("#photoSize")).toContainText("৩০০ × ৮০");
  await again.goto(`${site.url}application-desk/#home`);
  await again.click('a[href="../bijoy-to-unicode/"]');
  await again.fill("#bj", "miKvi");
  await expect(again.locator("#uni")).toHaveValue("সরকার");
});
