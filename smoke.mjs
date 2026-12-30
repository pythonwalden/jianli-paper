import crests from "./crests.json" with { type: "json" };
import { chromium } from "playwright";
import fs from "node:fs";
fs.mkdirSync("tmp", { recursive: true });
const schools = Object.values(JSON.parse(fs.readFileSync("schools.json")));
for (const s of schools)
  if (!fs.existsSync("public/" + crests[s.id][0])) throw Error(s.id);
import assert from "node:assert/strict";
const b = await chromium.launch({ channel: "chrome" });
try {
  let p = await b.newPage({ viewport: { width: 1440, height: 1000 } });
  p.on("dialog", (d) => {
    console.log(d.message());
    d.dismiss();
  });
  p.on("pageerror", (e) => console.log(e.message));
  p.on(
    "console",
    (e) => e.type() === "error" && console.log(e.text().slice(0, 550)),
  );
  p.setDefaultTimeout(12000);
  await p.addInitScript(() => {
    window.showDirectoryPicker = undefined;
  });
  await p.goto(process.argv[2] || "http://localhost:5187/", { timeout: 60000 });
  await p.waitForSelector(".sheet");
  await p.evaluate(() =>
    Promise.all([...document.images].map((i) => i.decode())),
  );
  await p.waitForTimeout(700);
  const dots = await p.locator(".measure .bullet-dot").evaluateAll((items) =>
    items.map((dot) => {
      const rect = dot.getBoundingClientRect();
      const line = dot.parentElement;
      const offset =
        rect.top + rect.height / 2 - line.getBoundingClientRect().top;
      return (
        rect.width === rect.height &&
        rect.width >= 4 &&
        Math.abs(offset - parseFloat(getComputedStyle(line).lineHeight) / 2) <
          0.5
      );
    }),
  );
  assert(
    dots.length && dots.every(Boolean),
    "Round bullets align to the first line",
  );
  console.log(
    await p.locator(".paperinfo").innerText(),
    await p.locator(".measure").boundingBox(),
  );
  await p.screenshot({ path: "tmp/desktop.png" });
  const click = (t) =>
    p.getByRole("button", { name: t, exact: true }).first().click();
  async function pdf(n) {
    const dl = p.waitForEvent("download", { timeout: 60000 });
    await click("下载 PDF");
    await (await dl).saveAs("tmp/" + n + ".pdf");
  }
  await pdf("one");
  await p.locator("article section").nth(1).hover();
  await p.locator("article section").nth(1).locator("button").click();
  await p.locator(".picker input").first().fill("北京大学");
  await click("保存");
  await p
    .locator(".saved")
    .filter({ hasText: "已保存至本地浏览器" })
    .waitFor({ state: "attached" });
  await p.reload();
  await p.waitForSelector("article");
  assert.match(await p.locator("article").first().innerText(), /北京大学/);
  await click("添加模块");
  await click("自定义模块");
  await p
    .getByRole("textbox", { name: "详细内容" })
    .fill("跨页中文测试".repeat(650) + "结束");
  await click("保存");
  console.log(await p.locator(".paperinfo").innerText());
  await pdf("long");
  await click("撤销");
  await p.setViewportSize({ width: 390, height: 844 });
  await p.waitForTimeout(400);
  await p.screenshot({ path: "tmp/mobile.png" });
  await click("模块");
  await click("基本信息");
  await click("取消");
  await click("样式");
  assert(await p.locator(".right").isVisible());
  console.log("ok");
} finally {
  await b.close();
}
