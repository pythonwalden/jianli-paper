import { chromium } from "playwright";
import { mkdtemp, readFile, writeFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import assert from "node:assert/strict";
const dir = await mkdtemp(join(tmpdir(), "jianli-test-"));
const cli = async (...args) =>
  (
    await promisify(execFile)(process.execPath, ["cli.mjs", ...args], {
      env: { ...process.env, JIANLI_DIR: dir },
      timeout: 40000,
    })
  ).stdout;
const b = await chromium.launch({ channel: "chrome" });
try {
  await cli("init");
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  p.setDefaultTimeout(10000);
  // Replace only the native folder picker and map its handles to a temporary test directory.
  await p.exposeFunction("disk", async (op, name, bytes) => {
    assert.match(name, /^[a-zA-Z0-9.-]+$/);
    const path = join(dir, name);
    if (op === "write") return writeFile(path, Buffer.from(bytes, "base64"));
    if (op === "remove") return rm(path, { force: true });
    return readFile(path, "base64").catch(() => null);
  });
  await p.addInitScript(() => {
    window.showDirectoryPicker = async () => ({
      name: "test",
      removeEntry: (name) => window.disk("remove", name),
      async getFileHandle(name, { create } = {}) {
        const text = await window.disk("read", name);
        if (text === null && !create)
          throw new DOMException("No file", "NotFoundError");
        return {
          getFile: async () =>
            new File(
              [Uint8Array.from(atob(text), (c) => c.charCodeAt(0))],
              name,
            ),
          async createWritable() {
            let encoded;
            return {
              async write(blob) {
                const reader = new FileReader();
                encoded = await new Promise((resolve) => {
                  reader.onload = () => resolve(reader.result.split(",")[1]);
                  reader.readAsDataURL(new Blob([blob]));
                });
              },
              close: () => window.disk("write", name, encoded),
              abort: async () => {},
            };
          },
        };
      },
    });
  });
  await p.goto(process.argv[2] || "http://localhost:5187/");
  const click = (name) =>
    p.getByRole("button", { name, exact: true }).first().click();
  await click("连接 Codex");
  await click("选择专用文件夹");
  await p.getByText("断开 Codex", { exact: true }).waitFor();
  const first = JSON.parse(await cli("get"));
  assert(!Object.hasOwn(first.data.person, "photo"));
  const next = JSON.parse(
    await cli("set", first.version, "person.name", "测试名字"),
  );
  await p
    .locator("article .identity strong")
    .first()
    .getByText("测试名字")
    .waitFor();
  await assert.rejects(
    cli("set", first.version, "person.name", "过期修改"),
    /版本不符/,
  );
  await assert.rejects(cli("set", next.version, "style.size", "200"), /无效/);
  await assert.rejects(
    cli("set", next.version, "__proto__.polluted", "true"),
    /无效/,
  );
  const patch = join(dir, "test.json");
  await writeFile(
    patch,
    JSON.stringify({
      "sections.0.items.0.title": "示例院校",
      "style.theme": "哈尔滨工业大学",
    }),
  );
  await cli("patch", next.version, patch);
  assert.equal(
    JSON.parse(await cli("get")).data.sections[0].items[0].title,
    "示例院校",
  );
  await p.locator('[title="撤销"]').click();
  assert.equal(
    JSON.parse(await cli("get")).data.sections[0].items[0].title,
    first.data.sections[0].items[0].title,
  );
  assert(Array.isArray(JSON.parse(await cli("check")).issues));
  const output = join(dir, "out.pdf");
  await cli("pdf", output);
  assert.equal((await readFile(output)).subarray(0, 5).toString(), "%PDF-");
  await click("断开 Codex");
  await p.waitForTimeout(550);
  await assert.rejects(cli("get"), /未连接/);
  assert.deepEqual((await readdir(dir)).sort(), [
    "jianli.json",
    "out.pdf",
    "test.json",
  ]);
  console.log(
    "PASS CLI get, set, patch, stale version, validation, undo, check, PDF and disconnect",
  );
} finally {
  await b.close();
  await rm(dir, { recursive: true, force: true });
}
