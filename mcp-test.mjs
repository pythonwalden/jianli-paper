import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import {
  mkdtemp,
  rm,
  readFile,
  writeFile,
  symlink,
  unlink,
  readdir,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import assert from "node:assert/strict";
const root = await mkdtemp(join(tmpdir(), "jianli-mcp-"));
const client = new Client({ name: "integration", version: "1" });
const used = new Set();
const cli = async (...args) =>
  JSON.parse(
    (
      await promisify(execFile)(process.execPath, ["cli.mjs", ...args], {
        env: { ...process.env, JIANLI_DIR: join(root, "cli") },
      })
    ).stdout,
  );
async function run(name, args = {}, fail = false) {
  const result = await client.callTool({ name, arguments: args });
  assert.equal(
    !!result.isError,
    fail,
    name + " " + result.content[0].text.slice(0, 180),
  );
  if (fail) return;
  used.add(name);
  assert.deepEqual(
    JSON.parse(result.content[0].text),
    result.structuredContent,
  );
  return { ...result.structuredContent, images: result.content.slice(1) };
}
try {
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: [resolve("mcp.mjs"), "--root", root],
    }),
  );
  const tools = (await client.listTools()).tools;
  assert.equal(tools.length, 25);
  const role = "平台开发",
    name = "样例.json";
  await run("create_role", { role });
  await run("create_role", { role: "../outside" }, true);
  await run("create_role", { role: "D:bad" }, true);
  await run("create_role", { role: "NUL" }, true);
  await symlink(tmpdir(), join(root, "JSON", "jump"), "junction");
  await run("create_resume", { role: "jump", name }, true);
  await unlink(join(root, "JSON", "jump"));
  let doc = await run("create_resume", {
    role,
    name,
    changes: { "person.name": "测试用户" },
  });
  const ref = () => ({ role: doc.role, name: doc.name, version: doc.version });
  const update = async (tool, args = {}) => {
    doc = await run(tool, { ...ref(), ...args });
    return doc;
  };
  const first = ref();
  assert.equal((await run("list_resumes")).items.length, 1);
  await run("get_resume", { role }, true);
  await update("star_resume", { starred: true });
  assert.equal(
    (await run("get_resume", { role })).data.person.name,
    "测试用户",
  );
  assert((await cli("catalog", join(root, "JSON"))).items[0].starred);
  await update("update_resume", {
    changes: {
      "person.name": "林知远",
      "sections.0.items.0.title": "测试大学",
    },
  });
  await run("update_resume", { ...first, changes: { title: "过期" } }, true);
  await run(
    "update_resume",
    { ...ref(), changes: { "__proto__.x": true } },
    true,
  );
  await run("set_photo", { ...ref(), path: "../pic.jpg" }, true);
  await update("manage_section", {
    action: "add",
    value: { title: "代表项目", type: "project" },
  });
  await update("manage_entry", {
    action: "add",
    section: 4,
    value: { title: "小项目", body: "工程实践 验证工具" },
  });
  await update("format_text", {
    section: 4,
    entry: 0,
    text: "工程实践",
    mark: "bold",
  });
  await update("set_style", {
    style: { preset: "academic", size: 12.5, line: 1.65 },
  });
  await writeFile(join(root, "avatar.jpg"), await readFile("public/demo.jpg"));
  await update("set_photo", { path: "avatar.jpg" });
  await update("set_school", {
    school: "哈尔滨工业大学",
    mode: "auto",
    position: "right",
  });
  const data = (await run("get_resume", { role })).data;
  assert(data.hasPhoto && !data.person.photo);
  assert.equal(data.sections[4].items[0].body, "[b]工程实践[/b] 验证工具");
  assert.equal(data.style.size, 12.5);
  assert.equal(data.person.school, "哈尔滨工业大学");
  assert((await run("check_resume", { role })).pages >= 1);
  const { images, pages } = await run("preview_resume", { role });
  assert.equal(images.length, pages);
  assert.equal(images[0].type, "image");
  const img = Buffer.from(images[0].data, "base64");
  assert.equal(img.readUInt32BE(16), 794);
  assert.equal(img.readUInt32BE(20), 1123);
  assert(img.length > 15000);
  assert((await run("list_history", { role })).history.length >= 7);
  assert(
    (await run("compare_resume", { role, historyIndex: 0 })).differences.some(
      (d) => d.path === "person.school",
    ),
  );
  await update("restore_version", { historyIndex: 0 });
  assert.equal((await run("get_resume", { role })).data.person.school, "");
  await run("duplicate_resume", { ...ref(), newName: "副本" });
  await run("duplicate_resume", { ...ref(), newName: "副本" }, true);
  await update("rename_resume", { newName: "测试版本" });
  assert(doc.starred);
  await update("move_resume", { newRole: "研发" });
  assert(doc.starred);
  const group = (await run("list_roles")).roles.find((g) => g.role === "研发");
  await run("rename_role", {
    role: "研发",
    newRole: "软件",
    version: group.version,
  });
  doc = await run("get_resume", { role: "软件" });
  assert(doc.starred);
  const found = (await cli("versions")).items.find((i) => i.starred);
  assert.equal(found.role, "软件");
  assert.equal(found.title, doc.title);
  for (const ext of ["json", "pdf"]) {
    const args = { role: doc.role, outputName: "测试导出" };
    const out = await run("export_" + ext, args);
    const file = await readFile(join(root, out.path));
    if (ext === "pdf") assert.equal(file.subarray(0, 5).toString(), "%PDF-");
    else assert.equal(JSON.parse(file).documents[0].data.person.name, "林知远");
    await run("export_" + ext, args, true);
  }
  await writeFile(found.pdfPath, "external");
  await run("update_resume", { ...ref(), changes: { title: "旧值" } }, true);
  assert.equal(await readFile(found.pdfPath, "utf8"), "external");
  doc = await run("get_resume", { role: doc.role });
  const archived = await run("archive_resume", { ...ref(), confirm: true });
  assert.equal((await readdir(join(root, archived.archived, ".."))).length, 2);
  assert.equal((await run("list_resumes")).items.length, 1);
  assert.deepEqual([...used].sort(), tools.map((t) => t.name).sort());
  console.log(
    "PASS 25 MCP tools over stdio, CLI interoperability, conflict handling, directory containment and A4 image",
  );
} finally {
  await client.close();
  await rm(root, { recursive: true, force: true });
}
