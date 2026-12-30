import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdtemp, readFile, writeFile, rm, readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
const dir = await mkdtemp(join(tmpdir(), "jianli-versions-"));
const folder = join(dir, "versions");
const cli = async (...args) =>
  JSON.parse(
    (
      await promisify(execFile)(process.execPath, ["cli.mjs", ...args], {
        env: { ...process.env, JIANLI_DIR: dir },
      })
    ).stdout,
  );
const b = await chromium.launch({
  channel: "chrome",
  args: ["--no-proxy-server"],
});
try {
  await cli("sync", folder);
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  p.setDefaultTimeout(18000);
  p.on("pageerror", (e) => console.log("page error", e.message));
  await p.addInitScript(() => {
    window.showDirectoryPicker = undefined;
    const picker = async () =>
      (await navigator.storage.getDirectory()).getDirectoryHandle("versions", {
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
  const click = (name) =>
    p.getByRole("button", { name, exact: true }).first().click();
  const copy = async (file) => {
    const contents = await readFile(file, "utf8");
    await p.evaluate(
      async ({ contents, name }) => {
        const d = await window.showDirectoryPicker();
        const w = await (
          await d.getFileHandle(name, { create: true })
        ).createWritable();
        await w.write(contents);
        await w.close();
      },
      { contents, name: file.split(/[\\/]/).at(-1) },
    );
  };
  const url = process.argv[2] || "http://localhost:5187/";
  await p.goto(url);
  await click("我的简历");

  await click("更多");
  await click("旧版同步");
  await click("更多");
  await p.locator(".synced").waitFor();
  await p.waitForFunction(async () => {
    for await (const name of (await window.showDirectoryPicker()).keys())
      if (name.startsWith("web-")) return true;
    return false;
  });
  const mirror = await p.evaluate(async () => {
    for await (const [name, f] of (
      await window.showDirectoryPicker()
    ).entries())
      if (name.startsWith("web-")) return (await f.getFile()).text();
  });
  const web = join(dir, "webdraft.json");
  await writeFile(web, mirror);
  assert.equal((await cli("--file", web, "get")).data.person.name, "林知远");
  await click("关闭");
  let r = await cli("new");
  await copy(r.snapshot);
  for (let i = 1; i <= 21; i++) {
    r = await cli("set", r.version, "title", "求职简历 " + i);
    await copy(r.snapshot);
  }
  assert.equal((await readdir(folder)).length, 22);
  const versions = await cli("versions");
  assert.equal(versions.items.length, 22);
  assert.equal(versions.items[0].title, "求职简历 21");
  await assert.rejects(
    cli("--file", r.snapshot, "set", r.version, "title", "覆盖"),
    /只读/,
  );
  await p.reload();
  const title = p.getByLabel("简历名称", { exact: true });
  await p.waitForFunction(
    () => document.querySelector("nav input")?.value === "求职简历 21",
  );
  await click("我的简历");

  await p.waitForFunction(
    () => document.querySelectorAll(".doc-card[data-snapshot]").length === 22,
  );
  assert.equal(
    await p.locator(".doc-card[data-snapshot] b").first().innerText(),
    "求职简历 21",
  );
  await p.screenshot({ path: "tmp/sync-desktop.png" });
  await p.setViewportSize({ width: 375, height: 805 });
  await p.waitForTimeout(350);
  assert(
    await p
      .locator(".wide")
      .evaluate((e) => e.scrollWidth <= e.clientWidth + 1),
  );
  await p.screenshot({ path: "tmp/sync-mobile.png" });
  await p.setViewportSize({ width: 1440, height: 900 });
  await click("关闭");
  const source = await cli("--file", "latest", "get");
  const pdf = join(dir, "新版.pdf"),
    out = join(dir, "新版.json");
  const patch = join(dir, "修改.json");
  await writeFile(
    patch,
    JSON.stringify({
      title: "自动更新测试",
      "style.preset": "classic",
      "style.entryGap": 13,
    }),
  );
  const revision = await cli(
    "--file",
    "latest",
    "patch",
    source.version,
    patch,
    "--out",
    out,
    "--pdf",
    pdf,
  );
  assert.equal(revision.pages, 1);
  assert.equal((await readFile(pdf)).subarray(0, 5).toString(), "%PDF-");
  assert.equal((await cli("--file", out, "get")).data.title, "自动更新测试");
  assert.equal(
    (await cli("--file", source.path, "get")).data.title,
    "求职简历 21",
  );
  await copy(revision.snapshot);
  await p.evaluate(() => window.dispatchEvent(new Event("focus")));
  await p.waitForFunction(
    () => document.querySelector("nav input")?.value === "自动更新测试",
  );
  assert.equal(await p.getByLabel("排版预设").inputValue(), "classic");
  assert.equal(
    await p.getByRole("slider", { name: "经历之间" }).inputValue(),
    "13",
  );
  await title.fill("网页另存");
  await p.getByText("已保存至本地浏览器", { exact: true }).waitFor();
  await p.waitForFunction(async () => {
    // A mirror can be replaced between enumeration and getFile. Poll the new entry.
    try {
      for await (const [name, f] of (
        await window.showDirectoryPicker()
      ).entries())
        if (
          name.startsWith("web-") &&
          (await (await f.getFile()).text()).includes("网页另存")
        )
          return true;
    } catch (error) {
      if (error.name !== "NotFoundError") throw error;
    }
    return false;
  });
  await p.reload();
  await click("我的简历");

  await p.waitForFunction(
    () => document.querySelectorAll(".doc-card[data-snapshot]").length === 23,
  );
  assert.equal(
    await p.locator(".doc-card[data-snapshot] b").first().innerText(),
    "自动更新测试",
  );
  await click("更多");
  await click("停止同步");
  await p.getByText("打开简历文件夹", { exact: true }).waitFor();
  await cli("sync", "off");
  assert(!(await cli("undo", r.version)).snapshot);
  console.log(
    "PASS CLI snapshots, website mirror, auto-open, 22 versions, immutable originals, reload deduplication and stop",
  );
} finally {
  await b.close();
  await rm(dir, { recursive: true, force: true });
}
