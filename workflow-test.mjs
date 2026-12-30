import { chromium } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";
fs.mkdirSync("tmp", { recursive: true });
const b = await chromium.launch({ channel: "chrome" }),
  url = process.argv[2] || "http://localhost:5187/";
const setup = async (p) => {
  p.setDefaultTimeout(8000);
  p.on("pageerror", (e) => {
    throw e;
  });
  await p.addInitScript(() => {
    window.showDirectoryPicker = undefined;
  });
  await p.goto(url, { timeout: 40000 });
  await p.waitForSelector("article");
};
const click = (p, n) =>
  p.getByRole("button", { name: n, exact: true }).first().click();
const settled = (p) =>
  p
    .locator(".saved")
    .filter({ hasText: "已保存至本地浏览器" })
    .waitFor({ state: "attached" });
const change = async (p, n) => {
  await click(p, "基本信息");
  await p.getByRole("textbox", { name: "姓名", exact: true }).fill(n);
  await click(p, "保存");
  await settled(p);
};
const title = (p) => p.locator("article strong").first().innerText();
async function download(p, label, path) {
  const [f] = await Promise.all([
    p.waitForEvent("download", { timeout: 30000 }),
    click(p, label),
  ]);
  await f.saveAs("tmp/" + path);
  return f.suggestedFilename();
}
try {
  const c = await b.newContext(),
    p = await c.newPage(),
    q = await c.newPage();
  await setup(p);
  await setup(q);
  await p.bringToFront();
  await change(p, "测试甲");
  await q.bringToFront();
  await q.locator(".swatches button").nth(1).click();
  await q.getByRole("alert").waitFor();
  await q.close();
  await p.bringToFront();
  await p.reload();
  await p.waitForSelector("article");
  assert.equal(await title(p), "测试甲");
  await click(p, "我的简历");
  await p.locator(".doc-card").nth(1).waitFor();
  assert.match(await p.locator(".cards").innerText(), /冲突副本/);
  await p.locator('.doc-card.active [title="复制简历"]').click();
  await settled(p);
  await change(p, "测试乙");
  await click(p, "我的简历");
  await click(p, "历史版本");
  await p.locator(".version").first().waitFor();
  await click(p, "恢复此版");
  assert.equal(await title(p), "测试甲");
  await settled(p);
  await click(p, "我的简历");
  await p.locator('.doc-card.active [title="移至回收站"]').click();
  await p.locator(".wide").waitFor({ state: "hidden" });
  await click(p, "我的简历");
  await click(p, "回收站");
  await click(p, "还原");
  await p.getByText("回收站为空").waitFor();
  await click(p, "简历");
  assert.equal(await p.locator(".doc-card").count(), 3);
  await click(p, "更多");
  await download(p, "备份全部", "library-test.json");
  await p.locator(".lib-actions input").setInputFiles("tmp/library-test.json");
  await p.locator(".wide").waitFor({ state: "hidden" });
  await click(p, "我的简历");
  await p.locator(".doc-card").nth(5).waitFor();
  assert.equal(await p.locator(".doc-card").count(), 6);
  await p.screenshot({ path: "tmp/library-qa.png", animations: "disabled" });
  await click(p, "关闭");
  console.log("PASS conflict, copy, history, trash and backup round trip");
  await click(p, "基本信息");
  const info = p.locator("textarea");
  await info.fill("https://example.com/test  abc@example.com");
  p.once("dialog", (d) => d.dismiss());
  await info.press("Escape");
  assert.equal(
    await info.inputValue(),
    "https://example.com/test  abc@example.com",
  );
  await p.getByLabel("校徽大小").fill("110");
  await p.getByLabel("校徽位置").selectOption("left");
  await click(p, "保存");
  await click(p, "命名与下载");
  await p.getByLabel("应聘岗位").fill("后端开发");
  await p.getByLabel("目标公司").fill("示例公司");
  await p.getByLabel("下载文件名规则").fill("{姓名}-{岗位}-{公司}");
  await click(p, "保存");
  await click(p, "个人总结");
  const body = p.getByRole("textbox", { name: "详细内容" });
  async function select(start, end) {
    await body.evaluate(
      (el, [start, end]) => {
        el.focus();
        const point = (idx) => {
          const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
          for (let n = w.nextNode(); n; n = w.nextNode()) {
            if (idx <= n.length) return [n, idx];
            idx -= n.length;
          }
          throw Error("超出文本范围");
        };
        window.getSelection().setBaseAndExtent(...point(start), ...point(end));
      },
      [start, end],
    );
    await p.waitForTimeout(70);
  }
  async function format(start, end, k) {
    await select(start, end);
    await click(p, k);
  }
  const pressed = async (label, v) =>
    assert.equal(
      await p.getByTitle(label, { exact: true }).getAttribute("aria-pressed"),
      String(v),
    );
  const sample = "机器人软件";
  for (const title of ["加粗", "斜体", "下划线"]) {
    await body.fill(sample);
    await format(0, 5, title);
    await pressed(title, true);
    await click(p, title);
    await pressed(title, false);
    assert.equal(await body.textContent(), sample);
    assert.equal(await p.evaluate(() => String(getSelection())), sample);
  }
  await body.fill("");
  await body.evaluate((e) => {
    const clipboardData = new DataTransfer();
    clipboardData.setData(
      "text/plain",
      "**机器人软件**　C++、ROS\n**推理部署**　LoRA、INT8",
    );
    e.dispatchEvent(
      new ClipboardEvent("paste", {
        clipboardData,
        bubbles: true,
        cancelable: true,
      }),
    );
  });
  assert.deepEqual(await body.locator("strong").allTextContents(), [
    sample,
    "推理部署",
  ]);
  assert(!(await body.innerText()).includes("**"));
  await format(0, 5, "斜体");
  await pressed("加粗", true);
  await click(p, "加粗");
  assert.equal(await body.locator("em").innerText(), sample);
  await pressed("斜体", true);
  await body.press("Control+i");
  assert.equal(await body.locator("em").count(), 0);
  await format(0, 5, "加粗");
  await format(3, 5, "加粗");
  assert.equal(await body.locator("strong").first().innerText(), "机器人");
  await body.press("Control+a");
  await click(p, "项目符号");
  assert.equal(await body.locator(".listed").count(), 2);
  await click(p, "项目符号");
  await body.press("Control+a");
  await body.press("Backspace");
  await click(p, "清除格式");
  await body.press("Control+b");
  await pressed("加粗", true);
  await p.keyboard.insertText("输入");
  await body.press("Control+b");
  await p.keyboard.insertText("正文");
  assert.equal(await body.locator("strong").innerText(), "输入");
  assert.equal(await body.textContent(), "输入正文");
  await body.fill("测试加粗 斜体字 下划线 示例链接");
  // A contenteditable replacement can inherit the first character's marks.
  await body.press("Control+a");
  await click(p, "清除格式");
  await format(0, 4, "加粗");
  let n = (await body.textContent()).indexOf("斜体字");
  await format(n, n + 3, "斜体");
  n = (await body.textContent()).indexOf("下划线");
  await format(n, n + 3, "下划线");
  n = (await body.textContent()).indexOf("示例链接");
  p.once("dialog", (d) => d.accept("https://example.org/job"));
  await format(n, n + 4, "插入链接");
  await click(p, "保存");
  assert.equal(
    await p.locator('article a[href="https://example.org/job"]').count(),
    1,
  );
  await click(p, "个人总结");
  assert.equal(await body.locator("strong").innerText(), "测试加粗");
  assert.equal(await body.locator("em").innerText(), "斜体字");
  assert.equal(await body.locator("u").innerText(), "下划线");
  assert.equal(await body.locator("a").innerText(), "示例链接");
  await click(p, "保存");
  const file = await download(p, "下载 PDF", "workflow.pdf");
  assert(file.endsWith("-后端开发-示例公司.pdf"));
  await click(p, "简历检查");
  assert.match(await p.locator(".audit").innerText(), /手机号/);
  await click(p, "关闭");
  await p.getByLabel("正文", { exact: true }).press("End");
  await p.getByLabel("正文行高", { exact: true }).press("End");
  await p.waitForTimeout(200);
  assert((await p.locator(".sheet").count()) > 1);
  await click(p, "一页优化");
  await p.waitForTimeout(250);
  assert.equal(await p.locator(".sheet").count(), 1);
  await click(p, "恢复排版");
  await p.waitForTimeout(200);
  assert((await p.locator(".sheet").count()) > 1);
  console.log(
    "PASS protected editing, naming, formatting, PDF, checks, fit and restore",
  );
  await p.setViewportSize({ width: 390, height: 844 });
  await p.evaluate(() => {
    IDBDatabase.prototype.transaction = () => {
      throw new DOMException("quota", "QuotaExceededError");
    };
  });
  await click(p, "样式");
  await p.locator(".swatches button").nth(4).click();
  await p.getByRole("alert").waitFor();
  assert.match(await p.getByRole("alert").innerText(), /保存失败/);
  console.log("PASS simulated mobile storage error");
  const e = await b.newPage();
  await setup(e);
  await e.evaluate(() => {
    window.framesMs = [];
    let last;
    function tick(t) {
      if (last) window.framesMs.push(t - last);
      last = t;
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  });
  const box = await e.getByLabel("模块标题上方", { exact: true }).boundingBox();
  await e.mouse.move(box.x + 8, box.y + 2);
  await e.mouse.down();
  await e.mouse.move(box.x + box.width - 6, box.y + 2, { steps: 55 });
  await e.mouse.up();
  console.log(
    "slider frame ms",
    await e.evaluate(() => {
      let a = window.framesMs.sort((a, b) => a - b);
      return [a.length, a[Math.floor(a.length * 0.95)], Math.max(...a)];
    }),
  );
  await e.emulateMedia({ reducedMotion: "reduce" });
  await click(e, "我的简历");
  assert.equal(
    await e
      .locator(".dialog")
      .evaluate((x) => getComputedStyle(x).animationName),
    "none",
  );
} finally {
  await b.close();
}
