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
  for (let i = 0; i < 6; i++) {
    try {
      await p.goto(url, { waitUntil: "domcontentloaded" });
      await p
        .getByRole("button", { name: "我的简历", exact: true })
        .first()
        .waitFor();
      break;
    } catch (e) {
      if (i === 5) throw e;
    }
  }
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

  await click("关闭");
  const root = join(dir, "sources");
  const a = join(root, "a.json"),
    other = join(root, "b.json");
  const old = await cli("--file", a, "new");
  await copy(old.snapshot);
  const updated = await cli(
    "--file",
    a,
    "set",
    old.version,
    "title",
    "目录测试",
  );
  await copy(updated.snapshot);
  await p.reload({ waitUntil: "domcontentloaded" });
  await click("我的简历");
  const cards = p.locator(".doc-card");
  const count = async (n) =>
    p.waitForFunction(
      (n) => document.querySelectorAll(".doc-card").length === n,
      n,
    );
  await count(3);
  await writeFile(other, await readFile(a));
  await writeFile(join(root, "notes.json"), "{}");
  const index = join(folder, "catalog.jianli.json");
  const sync = async () => {
    await copy(index);
    await p.evaluate(() => window.dispatchEvent(new Event("focus")));
  };
  const r = await cli("catalog", root);
  assert.equal(r.items.length, 2);
  for (const item of r.items) await copy(item.path);
  await sync();
  await count(2);
  assert.deepEqual(await cards.locator("b").allInnerTexts(), [
    "目录测试",
    "目录测试",
  ]);
  await click("其他版本");
  await count(2);
  await click("简历");
  await assert.rejects(cli("--file", a, "remove", old.version), /版本不符/);
  const removed = await cli("--file", a, "remove", updated.version);
  assert.equal(removed.remaining, 1);
  assert.equal(
    await readFile(removed.archived, "utf8"),
    await readFile(other, "utf8"),
  );
  await sync();
  await count(1);
  await p.reload({ waitUntil: "domcontentloaded" });
  await click("我的简历");
  await count(1);
  const next = await cli(
    "--file",
    other,
    "set",
    updated.version,
    "title",
    "新版",
  );
  await copy(next.snapshot);
  await sync();
  await p.locator(".doc-card b", { hasText: "新版" }).waitFor();
  assert.equal(await cards.count(), 1);
  await p.setViewportSize({ width: 390, height: 900 });
  assert(await p.evaluate(() => document.body.scrollWidth <= 390));
  await cli("--file", other, "remove", next.version);
  await sync();
  await count(0);
  await p.getByText("暂无简历", { exact: true }).waitFor();
  await click("其他版本");
  assert((await cards.count()) >= 4);
  console.log(
    "PASS catalog migration, identical copies, guarded removal, reload, replacement, empty directory and retained drafts",
    url,
  );
} finally {
  await b.close();
  await rm(dir, { recursive: true, force: true });
}
