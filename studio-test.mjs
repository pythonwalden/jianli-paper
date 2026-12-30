import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 850 },
    reducedMotion: "no-preference",
  });
  page.setDefaultTimeout(10000);
  await page.addInitScript(() => {
    window.showDirectoryPicker = undefined;
  });
  await page.goto(process.argv[2] || "http://localhost:5187/");
  await page.locator("article").first().waitFor();
  await page.evaluate(() => document.fonts.ready);
  const portrait = page.locator(".portrait");
  assert(await portrait.locator("img").evaluate((img) => img.naturalWidth > 0));
  await portrait.click();
  await page.waitForSelector(".portrait em");
  await page.waitForSelector(".portrait em", { state: "detached" });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await portrait.click();
  assert.equal(await page.locator(".portrait em").count(), 0);
  await page.locator('[data-row="0"]').hover();
  await page.waitForSelector('article [data-block="0"].linked');
  await page.locator('article [data-block="1"]').first().hover();
  await page.waitForSelector('[data-row="1"].current');
  await page.mouse.move(1, 1);
  await page.locator(".canvas").evaluate((e) => (e.scrollTop = 300));
  await page.waitForSelector(".module.current");
  const color = (selector) =>
    page
      .locator(selector + " h3")
      .first()
      .evaluate((e) => getComputedStyle(e).color);
  const initial = await color(".measure");
  await page.locator(".swatches button").nth(1).hover();
  assert.notEqual(await color("article"), initial);
  assert.equal(await color(".measure"), initial);
  await page.mouse.move(1, 1);
  assert.equal(await color("article"), initial);
  await page.getByRole("button", { name: "预览", exact: true }).click();
  assert.equal(await page.locator("article .linked").count(), 0);
  await page.emulateMedia({ media: "print" });
  assert.equal(await portrait.isVisible(), false);
  console.log(
    "PASS portrait, motion preference, module tracking, temporary colors and clean preview",
  );
} finally {
  await browser.close();
}
