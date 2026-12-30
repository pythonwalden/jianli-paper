import crests from "./crests.json" with { type: "json" };
import { chromium } from "playwright";
import {
  catalog,
  byName,
  palette,
  luminance,
  brands,
  universities,
} from "./themes.js";
import assert from "node:assert/strict";
import fs from "node:fs";
fs.mkdirSync("tmp", { recursive: true });
assert.equal(catalog.length, byName.size);
assert.equal(
  new Set(catalog.map((x) => JSON.stringify(palette(x)))).size,
  catalog.length,
);
for (const item of catalog) {
  assert.match(item.color, /^#[0-9a-f]{6}$/i);
  const { ink, band, tag } = palette(item);
  for (const bg of [tag, band, "#ffffff"])
    assert((luminance(bg) + 0.05) / (luminance(ink) + 0.05) >= 4.5, item.name);
}
const b = await chromium.launch({ channel: "chrome" });
try {
  const p = await b.newPage({ viewport: { width: 1440, height: 980 } });
  p.setDefaultTimeout(15000);
  p.on("pageerror", (e) => console.error(e.message));
  await p.addInitScript(() => {
    window.showDirectoryPicker = undefined;
  });
  await p.goto(process.argv[2] || "http://localhost:5187/", { timeout: 60000 });
  const click = (name) => p.getByRole("button", { name, exact: true }).click();
  const search = (q) => p.getByLabel("搜索配色").fill(q);
  const shot = async (name) => {
    await p.mouse.move(1, 1);
    await p.waitForTimeout(300);
    await p.screenshot({ path: "tmp/" + name + ".png" });
  };
  await click("高校");
  assert.equal(
    await p.locator(".theme-list button").count(),
    universities.length,
  );
  await click("哈尔滨工业大学");
  await shot("school");
  await search("thu");
  await click("清华大学");
  assert.equal(
    await p.locator("article .school img").first().getAttribute("src"),
    crests.hit[0],
  );
  await click("企业 " + brands.length);
  assert.equal(await p.locator(".theme-list button").count(), brands.length);
  await click("美团");
  await shot("company");
  await click("完成");
  assert.equal(
    await p
      .locator("article h3")
      .first()
      .evaluate((e) => getComputedStyle(e).borderLeftColor),
    "rgb(255, 209, 0)",
  );
  const dl = p.waitForEvent("download", { timeout: 60000 });
  await click("下载 PDF");
  await (await dl).saveAs("tmp/brand.pdf");
  await p
    .locator(".saved")
    .filter({ hasText: "已保存至本地浏览器" })
    .waitFor({ state: "attached" });
  await p.reload();
  await p.getByLabel("选择美团配色").waitFor();
  await p.setViewportSize({ width: 390, height: 844 });
  await click("样式");
  await click("企业");
  await p.getByLabel("行业").selectOption("硬件与芯片");
  await search("nvidia");
  await click("英伟达");
  await shot("theme-mobile");
  await click("完成");
  await p.locator(".veil").click({ position: { x: 10, y: 120 } });
  await p.locator('[title="撤销"]').click();
  await click("样式");
  await p.getByLabel("选择美团配色").waitFor();
  await p.locator(".swatches button").first().click();
  assert.equal(await p.locator(".themed").count(), 0);
  console.log("PASS", universities.length, brands.length);
} finally {
  await b.close();
}
