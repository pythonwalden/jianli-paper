import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome" });
const p = await browser.newPage({ viewport: { width: 1440, height: 960 } });
p.setDefaultTimeout(45000);
const click = (name) => p.getByRole("button", { name, exact: true }).click();
const ready = () =>
  p.locator("nav .saved.complete").waitFor({ state: "attached" });
const log = [];
p.on("pageerror", (e) => log.push(e.message));
let newRole = "平台研发";
p.on("dialog", async (d) => {
  if (d.type() === "prompt") await d.accept(newRole);
  else if (d.type() === "confirm") await d.accept();
  else {
    log.push(d.message());
    await d.accept();
  }
});
try {
  await p.addInitScript(() => {
    let n = 0;
    window.showDirectoryPicker = async () => {
      if (!n++) throw new DOMException("cancel", "AbortError");
      return navigator.storage.getDirectory();
    };
  });
  await p.goto(process.argv[2], { waitUntil: "domcontentloaded" });
  await click("选择保存位置");
  assert.equal(await p.locator("article").count(), 0);
  await p.getByText(/尚未选择/).waitFor();
  await p.mouse.move(0, 0);
  await p.waitForTimeout(350);
  await p.screenshot({ path: "tmp/ux-start.png" });
  await click("选择保存位置");
  await p
    .locator("nav")
    .getByRole("button", { name: "保存", exact: true })
    .waitFor();
  const dirs = () =>
    p.evaluate(async () => {
      const root = await (
        await navigator.storage.getDirectory()
      ).getDirectoryHandle("简历");
      const result = {};
      for (const t of ["JSON", "PDF"]) {
        const d = await root.getDirectoryHandle(t);
        result[t] = [];
        for await (const name of d.keys()) result[t].push(name);
      }
      return result;
    });
  assert.deepEqual(await dirs(), { JSON: [], PDF: [] });
  const line = p.locator(".sheet .line").first();
  await line.dblclick();
  await p.locator(".ProseMirror:focus").waitFor();
  await p.keyboard.insertText("双击测试");
  await p.keyboard.press("Control+s");
  await ready();
  const names = await dirs();
  assert.equal(names.JSON.length, 1);
  assert.equal(names.PDF.length, 1);
  const json = () =>
    p.evaluate(async (name) => {
      const root = await (
        await navigator.storage.getDirectory()
      ).getDirectoryHandle("简历");
      const dir = await root.getDirectoryHandle("JSON");
      return JSON.parse(
        await (await dir.getFileHandle(name)).getFile().then((f) => f.text()),
      ).documents[0].data;
    }, names.JSON[0]);
  assert(JSON.stringify(await json()).includes("双击测试"));
  const lineHeight = p.getByRole("slider", { name: "正文行高" });
  await lineHeight.press("Home");
  await p.getByText("未保存", { exact: true }).waitFor();
  await p.keyboard.press("Control+s");
  await ready();
  assert.equal((await json()).style.line, 1.15);
  await p.evaluate(async (name) => {
    const root = await (
      await navigator.storage.getDirectory()
    ).getDirectoryHandle("简历");
    const dir = await root.getDirectoryHandle("JSON");
    const x = JSON.parse(
      await (await dir.getFileHandle(name)).getFile().then((f) => f.text()),
    );
    for (const title of [
      "AI 应用开发实习",
      "后端与全栈开发",
      "机器人与端侧 AI",
      "AI 产品实习",
    ]) {
      x.documents[0].data.title = title;
      const f = await dir.getFileHandle(title + ".json", { create: true });
      const w = await f.createWritable();
      await w.write(JSON.stringify(x));
      await w.close();
    }
  }, names.JSON[0]);
  await p.reload({ waitUntil: "domcontentloaded" });
  await ready();
  await click("我的简历");
  await p.locator(".doc-open").nth(4).waitFor();
  await p.getByTitle("新建岗位文件夹", { exact: true }).click();
  const idle = () => p.locator('.lib-scroll[aria-busy="false"]').waitFor();
  await p.getByTitle("平台研发", { exact: true }).waitFor();
  await idle();
  await clickByTitle("全部简历");
  await p
    .locator(".doc-card")
    .filter({ hasText: "林知远的求职简历" })
    .locator("select")
    .selectOption("平台研发");
  await idle();
  await clickByTitle("平台研发");
  await p.locator(".doc-open").first().waitFor();
  assert.equal(await p.locator(".doc-open").count(), 1);
  const checkPair = (role) =>
    p.evaluate(
      async ({ role, names }) => {
        const root = await (
          await navigator.storage.getDirectory()
        ).getDirectoryHandle("简历");
        for (const type of ["JSON", "PDF"]) {
          const parent = await root.getDirectoryHandle(type),
            dir = role ? await parent.getDirectoryHandle(role) : parent;
          const f = await (await dir.getFileHandle(names[type][0])).getFile();
          if (!f.size) throw Error("empty file");
          if (role)
            for await (const name of parent.keys())
              if (name === f.name) throw Error("stale copy");
        }
      },
      { role, names },
    );
  await checkPair("平台研发");
  newRole = "技术研发";
  await p.getByTitle("重命名岗位文件夹").click();
  await p.getByTitle(newRole, { exact: true }).waitFor();
  await idle();
  await checkPair(newRole);
  await p.evaluate(() => localStorage.clear());
  await p.reload({ waitUntil: "domcontentloaded" });
  await ready();
  await click("我的简历");
  await clickByTitle(newRole);
  await p.locator(".doc-open").first().waitFor();
  const title = await p.locator(".doc-open b").innerText();
  await p.locator(".doc-open").click();
  await click("我的简历");
  await clickByTitle("最近使用");
  await p.locator(".doc-open").first().waitFor();
  assert.equal(await p.locator(".doc-open b").first().innerText(), title);
  await clickByTitle("全部简历");
  for (const width of [1440, 390]) {
    await p.setViewportSize({ width, height: 880 });
    await p.waitForTimeout(400);
    await p
      .locator(".wide")
      .screenshot({ path: "tmp/ux-library-" + width + ".png" });
    assert(
      await p
        .locator(".lib-scroll")
        .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    );
  }
  await p.setViewportSize({ width: 1440, height: 900 });
  await clickByTitle(newRole);
  await p.getByTitle("删除岗位文件夹").click();
  await idle();
  await checkPair("");
  assert.deepEqual(log, []);
  console.log(
    "PASS mandatory setup, automatic folders, double-click caret, Ctrl+S, edit state, recents, role folders and responsive layout",
  );
} catch (e) {
  await p.screenshot({ path: "tmp/ux-failure.png" });
  console.error(log);
  throw e;
} finally {
  await browser.close();
}
async function clickByTitle(title) {
  await p.locator(".folder-tree").getByTitle(title, { exact: true }).click();
}
