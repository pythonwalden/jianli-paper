import crests from "./crests.json" with { type: "json" };
import { chromium } from "playwright";
import assert from "node:assert/strict";
import marks from "./wordmarks.json" with { type: "json" };
const browser = await chromium.launch({ channel: "chrome" });
try {
  const p = await browser.newPage();
  p.setDefaultTimeout(18000);
  await p.addInitScript(() => {
    window.showDirectoryPicker = undefined;
  });
  await p.goto(process.argv[2] || "http://localhost:5187/");
  const click = (name) => p.getByRole("button", { name, exact: true }).click();
  await p.waitForSelector("article");
  for (const selector of ["article", ".measure"]) {
    const family = await p
      .locator(selector)
      .first()
      .evaluate((el) => getComputedStyle(el).fontFamily);
    assert.match(family, /Paper Latin.*Paper Serif/);
  }
  await p.evaluate(
    (files) =>
      Promise.all(
        files.map(async (src) => {
          const img = new Image();
          img.src = "wordmarks/" + src;
          await img.decode();
        }),
      ),
    Object.values(marks).map((m) => m.file),
  );
  await click("基本信息");
  await p.locator(".picker input").fill("西南交通大学");
  await click("保存");
  const builtIn = p.locator('article .wordmark[src^="data:"]').first();
  await builtIn.waitFor();
  assert(
    await builtIn.evaluate(async (img) => {
      await img.decode();
      const c = document.createElement("canvas");
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      const ctx = c.getContext("2d");
      ctx.drawImage(img, 0, 0);
      const bytes = ctx.getImageData(0, 0, c.width, c.height).data;
      let ink = 0,
        clear = 0;
      for (let i = 0; i < bytes.length; i += 4) {
        if (bytes[i + 3] === 0) clear++;
        if (bytes[i + 3] > 150 && bytes[i] < 90) ink++;
      }
      return (
        ink > bytes.length * 0.01 &&
        clear > bytes.length * 0.1 &&
        getComputedStyle(img.parentElement).backgroundColor ===
          "rgba(0, 0, 0, 0)"
      );
    }),
  );
  await click("基本信息");
  await p.locator(".picker input").fill("北京大学");
  await click("保存");
  assert.equal(
    await p.locator("article .school img").first().getAttribute("src"),
    crests.pku[0],
  );
  await click("基本信息");
  await p
    .locator(".word-actions input")
    .setInputFiles("public/wordmarks/hit.png");
  await p.waitForSelector(".word-actions button");
  await click("保存");
  assert.match(
    await p.locator("article .wordmark").first().getAttribute("src"),
    /^data:image\/png/,
  );
  await p.evaluate(() => {
    window.showSaveFilePicker = async (options) => {
      window.options = options;
      const folder = await navigator.storage.getDirectory();
      window.handle = await folder.getFileHandle("test.pdf", { create: true });
      return window.handle;
    };
  });
  await click("另存为 PDF");
  await p.getByRole("button", { name: "下载 PDF", exact: true }).waitFor();
  console.log(
    await p.evaluate(async () => (await window.handle.getFile()).size),
  );
  assert.equal(
    await p.evaluate(async () =>
      (await window.handle.getFile()).slice(0, 5).text(),
    ),
    "%PDF-",
  );
  assert.equal(
    await p.evaluate(() => window.options.suggestedName),
    "林知远的求职简历.pdf",
  );
  const pdfFonts = await p.evaluate(async () => {
    const data = await (await window.handle.getFile()).text();
    return data.match(/\/BaseFont\s*\/[^\s/]+/g);
  });
  assert.match(pdfFonts.join(" "), /Carlito/);
  assert.match(pdfFonts.join(" "), /NotoSerifSC/);
  let downloads = 0;
  p.on("download", () => downloads++);
  await p.evaluate(() => {
    window.showSaveFilePicker = async () => {
      throw new DOMException("cancel", "AbortError");
    };
  });
  await click("另存为 PDF");
  await p.waitForTimeout(200);
  assert.equal(downloads, 0);
  await p.evaluate(() => {
    window.showSaveFilePicker = undefined;
  });
  p.once("dialog", (d) => d.accept());
  const next = p.waitForEvent("download");
  await click("另存为 PDF");
  await next;
  for (let width of [320, 375, 390, 768, 1024, 1440]) {
    await p.setViewportSize({ width, height: 800 });
    assert.equal(await p.evaluate(() => document.body.scrollWidth), width);
  }
  console.log("PASS original marks, upload, save, cancel, fallback and widths");
} finally {
  await browser.close();
}
