import { chromium } from "playwright";
import assert from "node:assert/strict";
import { demo } from "./sample.js";
const b = await chromium.launch({ channel: "chrome" });
try {
  const p = await b.newPage({ viewport: { width: 1440, height: 960 } });
  p.setDefaultTimeout(50000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("dialog", async (d) => {
    errors.push(d.message());
    await d.dismiss();
  });
  await p.addInitScript(() => {
    window.showDirectoryPicker = async () =>
      (await navigator.storage.getDirectory()).getDirectoryHandle("简历");
  });
  await p.goto(process.argv[2], { waitUntil: "domcontentloaded" });
  await p.evaluate(async (demo) => {
    const root = await (
      await navigator.storage.getDirectory()
    ).getDirectoryHandle("简历", { create: true });
    for (const type of ["JSON", "PDF"]) {
      const parent = await root.getDirectoryHandle(type, { create: true });
      for (const role of ["算法", "产品", "空文件夹"]) {
        const dir = await parent.getDirectoryHandle(role, { create: true });
        if (role === "空文件夹") continue;
        const f = await dir.getFileHandle("实习." + type.toLowerCase(), {
          create: true,
        });
        const w = await f.createWritable();
        await w.write(
          type === "JSON"
            ? JSON.stringify({ ...demo, title: role + "实习" })
            : "旧文件" + role,
        );
        await w.close();
      }
    }
  }, demo);
  const click = (name) => p.getByRole("button", { name, exact: true }).click();
  const folder = (name) =>
    p.locator(".folder-tree").getByTitle(name, { exact: true }).click();
  const card = (name) => p.locator(".doc-card").filter({ hasText: name });
  await click("选择保存位置");
  await click("我的简历");
  await card("算法实习").locator("select").selectOption("产品");
  await p.getByText(/目标岗位已有同名文件/).waitFor();
  await folder("算法");
  await card("算法实习").locator(".doc-open").click();
  await p.getByRole("slider", { name: "正文行高" }).press("Home");
  await p.locator("nav .saved.pending").waitFor();
  await p.keyboard.press("Control+s");
  await p.locator("nav .saved.complete").waitFor();
  const result = await p.evaluate(async () => {
    const root = await (
        await navigator.storage.getDirectory()
      ).getDirectoryHandle("简历"),
      result = {};
    for (const type of ["JSON", "PDF"]) {
      const parent = await root.getDirectoryHandle(type);
      for (const role of ["算法", "产品"]) {
        const dir = await parent.getDirectoryHandle(role);
        const f = await (
          await dir.getFileHandle("实习." + type.toLowerCase())
        ).getFile();
        result[role + type] =
          type === "PDF"
            ? await f.slice(0, 40).text()
            : JSON.parse(await f.text());
      }
    }
    return result;
  });
  assert.equal(result.算法JSON.documents[0].data.style.line, 1.15);
  assert(result.算法PDF.startsWith("%PDF-"));
  assert.equal(result.产品JSON.title, "产品实习");
  assert.equal(result.产品PDF, "旧文件产品");
  await click("我的简历");
  await folder("空文件夹");
  await click("新建简历");
  await p.getByLabel("简历名称", { exact: true }).fill("测试新版");
  await p.locator(".saved.pending").waitFor();
  await p.keyboard.press("Control+s");
  await p.locator(".saved.complete").waitFor();
  assert(
    await p.evaluate(async () => {
      const root = await (
        await navigator.storage.getDirectory()
      ).getDirectoryHandle("简历");
      for (const t of ["JSON", "PDF"]) {
        const dir = await (
          await root.getDirectoryHandle(t)
        ).getDirectoryHandle("空文件夹");
        if (
          !(
            await (
              await dir.getFileHandle("测试新版." + t.toLowerCase())
            ).getFile()
          ).size
        )
          return false;
      }
      return true;
    }),
  );
  assert.deepEqual(errors, []);
  console.log(
    "PASS fresh profile, role discovery, same-name conflict, isolated save, new file pair under chosen role",
  );
} finally {
  await b.close();
}
