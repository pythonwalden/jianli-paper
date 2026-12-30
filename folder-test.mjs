import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const p = await browser.newPage({ viewport: { width: 1360, height: 880 } });
  p.setDefaultTimeout(25000);
  await p.addInitScript(() => {
    window.showDirectoryPicker = undefined;
    const picker = async () =>
      (await navigator.storage.getDirectory()).getDirectoryHandle("简历导出", {
        create: true,
      });
    // Existing browser-only session gains access to a picker after boot.
    const watch = new MutationObserver(() => {
      if (document.querySelector("nav")) {
        window.showDirectoryPicker = picker;
        watch.disconnect();
      }
    });
    watch.observe(document, { childList: true, subtree: true });
  });
  await p.goto(process.argv[2] || "http://localhost:5187/");
  const click = (name) => p.getByRole("button", { name, exact: true }).click();
  await click("命名与下载");
  await click("选择文件夹");
  await p.getByText("简历导出", { exact: true }).waitFor();
  await click("保存");
  await p.locator(".dialog").waitFor({ state: "hidden" });
  await p.reload();
  await click("命名与下载");
  await p.getByText("简历导出", { exact: true }).waitFor();
  await p.screenshot({ path: "tmp/folder.png" });
  await p.evaluate(() => {
    window.showDirectoryPicker = async () => {
      throw new DOMException("cancel", "AbortError");
    };
  });
  await click("更换文件夹");
  await click("保存");
  const file = "林知远的求职简历";
  for (const suffix of ["", " (1)"]) {
    const name = file + suffix + ".pdf";
    await click("下载 PDF");
    await p.getByText("已保存至 简历导出 / " + name, { exact: true }).waitFor();
    assert.equal(
      await p.evaluate(async (name) => {
        const dir = await (
          await navigator.storage.getDirectory()
        ).getDirectoryHandle("简历导出");
        const f = await (await dir.getFileHandle(name)).getFile();
        return f.slice(0, 5).text();
      }, name),
      "%PDF-",
    );
    await click("知道了");
  }
  await p.evaluate(() => {
    window.showSaveFilePicker = async () =>
      (await navigator.storage.getDirectory()).getFileHandle("other.pdf", {
        create: true,
      });
  });
  await click("另存为 PDF");
  await p.getByRole("button", { name: "下载 PDF", exact: true }).waitFor();
  assert(
    (await p.evaluate(
      async () =>
        (
          await (
            await (
              await navigator.storage.getDirectory()
            ).getFileHandle("other.pdf")
          ).getFile()
        ).size,
    )) > 5000,
  );
  await click("命名与下载");
  await p.getByText("简历导出", { exact: true }).waitFor();
  await p.setViewportSize({ width: 360, height: 780 });
  await p.waitForTimeout(300);
  await p.screenshot({ path: "tmp/folder-mobile.png" });
  assert(
    await p
      .locator(".fields")
      .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
  );
  await click("恢复默认");
  await click("保存");
  await p.locator(".dialog").waitFor({ state: "hidden" });
  await p.reload();
  const dl = p.waitForEvent("download");
  await click("下载 PDF");
  assert.equal((await dl).suggestedFilename(), file + ".pdf");
  console.log(
    "PASS default PDF directory, reload, cancellation, suffix, Save As, mobile and reset",
  );
} finally {
  await browser.close();
}
