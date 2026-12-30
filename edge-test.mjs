import { chromium } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";
fs.mkdirSync("tmp", { recursive: true });
const url = process.argv[2] || "http://localhost:5187/";
const b = await chromium.launch({ channel: "chrome" });
try {
  const p = await b.newPage();
  p.setDefaultTimeout(15000);
  await p.addInitScript(() =>
    localStorage.setItem(
      "jianli-paper-v1",
      JSON.stringify({
        title: "迁移测试",
        person: {
          name: "测试𠮷",
          info: "🚀 https://example.com/demo",
          photo: "",
          school: "清华大学",
        },
        sections: [],
        style: {
          color: "#005375",
          size: 14,
          pad: 34,
          gap: 16,
          nameSize: 29,
          heading: 17,
          line: 1.65,
        },
      }),
    ),
  );
  await p.addInitScript(() => {
    window.showDirectoryPicker = undefined;
  });
  await p.goto(url);
  await p.waitForSelector("article");
  assert.equal(await p.locator("article strong").first().innerText(), "测试𠮷");
  assert(await p.evaluate(() => localStorage.getItem("jianli-paper-v1")));
  const click = (n) =>
    p.getByRole("button", { name: n, exact: true }).first().click();
  p.once("dialog", (d) => {
    assert.match(d.message(), /系统字形/);
    return d.accept();
  });
  const [dl] = await Promise.all([
    p.waitForEvent("download"),
    click("下载 PDF"),
  ]);
  await dl.saveAs("tmp/glyph.pdf");
  await click("我的简历");
  await click("更多");
  p.once("dialog", (d) => d.accept());
  await p.locator(".lib-actions input").setInputFiles({
    name: "bad.json",
    mimeType: "application/json",
    buffer: Buffer.from('{"documents":[{"data":{"title":"bad"}}]}'),
  });
  await p.waitForTimeout(250);
  assert.equal(await p.locator(".doc-card").count(), 1);
  await click("关闭");
  await click("新建空白简历");
  await p.waitForFunction(
    () => document.querySelector("article strong").textContent === "姓名",
  );
  await click("简历检查");
  assert.match(await p.locator(".audit").innerText(), /填写姓名/);
  await click("关闭");
  for (const width of [320, 375, 390, 540, 768, 980, 1024, 1150, 1280, 1440]) {
    await p.setViewportSize({ width, height: 800 });
    await p.waitForTimeout(100);
    assert.equal(await p.evaluate(() => document.body.scrollWidth), width);
    const clipped = await p.evaluate(() =>
      ["nav", ".bar"].filter((selector) => {
        const e = document.querySelector(selector);
        return e.scrollWidth > e.clientWidth + 1;
      }),
    );
    assert.deepEqual(clipped, [], String(width));
  }
  const q = await b.newPage();
  await q.addInitScript(() => {
    window.showDirectoryPicker = undefined;
  });
  await q.goto(url);
  await q.waitForSelector("article");
  await q.route("**/serif-400-v1.ttf", (r) => r.abort());
  await q.evaluate(() => {
    window.print = () => (window.printed = true);
  });
  q.once("dialog", (d) => d.accept());
  await q.getByRole("button", { name: "下载 PDF", exact: true }).click();
  await q.waitForFunction(() => window.printed);
  await q.pdf({
    path: "tmp/print-fallback.pdf",
    preferCSSPageSize: true,
    printBackground: true,
  });
  console.log(
    "PASS legacy migration, missing glyph warning, invalid imports, blank creation, toolbar widths and offline print",
  );
} finally {
  await b.close();
}
