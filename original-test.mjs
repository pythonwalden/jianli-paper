import { chromium } from "playwright";
import assert from "node:assert/strict";
import { demo, row, section } from "./sample.js";
const b = await chromium.launch({ channel: "chrome" });
try {
  const p = await b.newPage({ viewport: { width: 1440, height: 940 } });
  p.setDefaultTimeout(14000);
  p.on("pageerror", (e) => console.error(e.message));
  const alerts = [];
  p.on("dialog", async (d) => {
    alerts.push(d.message());
    console.log(d.message());
    await d.accept();
  });
  await p.addInitScript(() => {
    const storage = navigator.storage;
    const dir = storage.getDirectory.bind(storage);
    storage.getDirectory = async () =>
      (await dir()).getDirectoryHandle("简历", { create: true });
    window.showDirectoryPicker = async () => storage.getDirectory();
  });
  await p.goto(process.argv[2]);
  const data = {
    ...demo,
    sections: [
      section(
        "项目经历",
        "project",
        Array.from({ length: 6 }, (_, i) =>
          row("项目" + i, "", "", "", "开发" + i),
        ),
      ),
    ],
  };
  await p.evaluate(async (data) => {
    const root = await navigator.storage.getDirectory();
    for (const type of ["JSON", "PDF"]) {
      const dir = await root.getDirectoryHandle(type, { create: true });
      const out = await (
        await dir.getFileHandle("源文件." + type.toLowerCase(), {
          create: true,
        })
      ).createWritable();
      await out.write(
        type === "JSON"
          ? JSON.stringify({
              format: "jianli-paper",
              version: 2,
              documents: [{ data, history: [] }],
            })
          : "old",
      );
      await out.close();
    }
  }, data);
  const click = (name) => p.getByRole("button", { name, exact: true }).click();
  await click("选择保存位置");
  const save = p
    .locator("nav")
    .getByRole("button", { name: "保存", exact: true });
  await save.waitFor();
  const edit = async (text) => {
    await p.locator('.sheet .line[data-item="3"]').first().click();
    const item = p.locator(".dialog .item").nth(3);
    await item.waitFor();
    assert(
      await item.evaluate((el) => {
        const pane = el.closest(".fields");
        return (
          pane.scrollTop > 0 &&
          Math.abs(
            el.getBoundingClientRect().top - pane.getBoundingClientRect().top,
          ) < 25
        );
      }),
    );
    await item.locator("input").first().fill(text);
    await p
      .locator(".dialog")
      .getByRole("button", { name: "保存", exact: true })
      .click();
    await p.getByText("草稿已暂存", { exact: true }).waitFor();
  };
  await edit("新项目");
  await save.click();
  await p.getByText(/已覆盖保存/).waitFor();
  const read = () =>
    p.evaluate(async () => {
      const r = await navigator.storage.getDirectory(),
        result = {};
      for (const t of ["JSON", "PDF"]) {
        const dir = await r.getDirectoryHandle(t);
        const files = [];
        for await (const name of dir.keys()) files.push(name);
        const f = await (
          await dir.getFileHandle("源文件." + t.toLowerCase())
        ).getFile();
        result[t] = [
          files,
          t === "JSON"
            ? JSON.parse(await f.text()).documents[0]
            : await f.slice(0, 5).text(),
          f.lastModified,
        ];
      }
      return result;
    });
  const saved = await read();
  assert.deepEqual(saved.JSON[0], ["源文件.json"]);
  assert.deepEqual(saved.PDF[0], ["源文件.pdf"]);
  assert.equal(saved.PDF[1], "%PDF-");
  assert.equal(saved.JSON[1].data.sections[0].items[3].title, "新项目");
  assert.equal(
    saved.JSON[1].history[0].data.sections[0].items[3].title,
    "项目3",
  );
  await p.reload();
  await click("我的简历");
  await p.locator(".doc-open").first().waitFor();
  assert.equal(await p.locator(".doc-open").count(), 1);
  await p.locator(".doc-open").first().click();
  await p
    .locator(".sheet")
    .getByText("新项目", { exact: true })
    .first()
    .waitFor();
  await edit("不能覆盖");
  await p.evaluate(async () => {
    const dir = await (
      await navigator.storage.getDirectory()
    ).getDirectoryHandle("JSON");
    const f = await dir.getFileHandle("源文件.json");
    const raw = await (await f.getFile()).text();
    const w = await f.createWritable();
    await w.write(raw.replace("新项目", "外部修改"));
    await w.close();
  });
  await save.click();
  await save.waitFor();
  await p.waitForFunction(
    () => !document.querySelector("nav .primary").disabled,
  );
  assert(alerts.some((x) => x.includes("文件已被修改")));
  const other = await read();
  assert.deepEqual(other.PDF, saved.PDF);
  assert.equal(other.JSON[1].data.sections[0].items[3].title, "外部修改");
  await p.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    await (await root.getDirectoryHandle("PDF")).removeEntry("源文件.pdf");
  });
  await click("我的简历");
  await p.locator(".doc-open").first().click();
  await p
    .locator(".sheet")
    .getByText("外部修改", { exact: true })
    .first()
    .waitFor();
  await save.click();
  await p.getByText(/已覆盖保存/).waitFor();
  const restored = await read();
  assert.equal(restored.PDF[1], "%PDF-");
  const bytes = () =>
    p.evaluate(async () => {
      const pdf = await (
        await navigator.storage.getDirectory()
      ).getDirectoryHandle("PDF");
      return [
        ...new Uint8Array(
          await crypto.subtle.digest(
            "SHA-256",
            await (
              await (await pdf.getFileHandle("源文件.pdf")).getFile()
            ).arrayBuffer(),
          ),
        ),
      ];
    });
  const before = await bytes();
  await edit("写入失败");
  await p.evaluate(() => {
    const create = FileSystemFileHandle.prototype.createWritable;
    FileSystemFileHandle.prototype.createWritable = function (...args) {
      if (this.name === "源文件.json") throw Error("模拟写入失败");
      return create.apply(this, args);
    };
  });
  await save.click();
  await p.waitForFunction(
    () => !document.querySelector("nav .primary").disabled,
  );
  assert(alerts.includes("模拟写入失败"));
  assert.deepEqual(await bytes(), before);
  assert.deepEqual((await read()).JSON, restored.JSON);
  console.log(
    "PASS direct directory, entry scroll, overwrite both, reopen, conflict, missing PDF and rollback",
  );
} finally {
  await b.close();
}
