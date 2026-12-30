import { chromium } from "playwright";
import assert from "node:assert/strict";
import schools from "./schools.json" with { type: "json" };
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 960 },
  });
  await page.addInitScript(() => {
    window.showDirectoryPicker = undefined;
  });
  await page.goto(process.argv[2] || "http://localhost:5187/");
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).first().click();
  await click("基本信息");
  const field = page.locator(".picker input");
  const logo = page.locator(".badge-setup .school");
  const sheet = [];
  for (const mode of ["校名横标", "仅校徽"]) {
    await click(mode);
    for (const name of Object.keys(schools)) {
      await field.fill(name);
      const result = await logo.evaluate(async (el) => {
        const images = [...el.querySelectorAll("img")];
        for (const img of images) {
          try {
            await img.decode();
          } catch {
            /* Reverse marks replace src on load. */
          }
          await img.decode();
          if (img.dataset.crop) {
            const [x, y, w, h] = img.dataset.crop.split(",").map(Number);
            if (
              x < 0 ||
              y < 0 ||
              x + w > img.naturalWidth ||
              y + h > img.naturalHeight
            )
              throw Error(img.alt);
          }
        }
        const first = images[0];
        if (
          first.naturalWidth <
          (first.alt === "中国石油大学（华东）" ? 162 : 300)
        )
          throw Error(first.alt + " low resolution");
        const rect = (
          first.dataset.crop ? first.parentElement : first
        ).getBoundingClientRect();
        return { html: el.outerHTML, height: rect.height, width: rect.width };
      });
      assert(
        (result.width <= 71 ||
          ["中央美术学院", "中央戏剧学院"].includes(name)) &&
          result.height >= 49 &&
          result.height <= 61,
        name + JSON.stringify([result.width, result.height]),
      );
      if (mode === "校名横标" || result.html.includes("data-crop"))
        sheet.push(result.html);
    }
  }
  await field.fill("苏州大学");
  const scale = page.getByLabel("校徽大小");
  for (const [key, size] of [
    ["Home", 36],
    ["End", 81],
  ]) {
    await scale.press(key);
    assert.equal((await logo.locator("img").boundingBox()).width, size);
  }
  await click("保存");
  await page.reload();
  await page.waitForSelector("article .school img");
  assert.equal(
    await page
      .locator("article .school img")
      .first()
      .evaluate((e) => e.offsetWidth),
    81,
  );
  await page.evaluate((rows) => {
    document.body.innerHTML = "";
    document.body.style.cssText =
      "display:grid;grid-template-columns:repeat(7,262px);background:white;width:max-content;height:auto;overflow:visible;zoom:.75;align-content:start";
    for (const [i, html] of rows.entries()) {
      let cell = document.createElement("div");
      cell.style =
        "display:flex;align-items:center;height:70px;font-size:10px;border:1px solid #eee";
      cell.innerHTML = i + html;
      document.body.append(cell);
    }
  }, sheet);
  await page.screenshot({ path: "tmp/verified-logos.png", fullPage: true });
  console.log(
    "Verified both logo modes for",
    Object.keys(schools).length,
    "schools and persisted 135%",
  );
} finally {
  await browser.close();
}
