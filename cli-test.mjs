import { mkdtemp, writeFile, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import assert from "node:assert/strict";
import { demo } from "./sample.js";
const dir = await mkdtemp(join(tmpdir(), "jianli-test-"));
const cli = async (...args) =>
  JSON.parse(
    (
      await promisify(execFile)(process.execPath, ["cli.mjs", ...args], {
        env: { ...process.env, JIANLI_DIR: dir },
        timeout: 45000,
      })
    ).stdout,
  );
try {
  const { version } = await cli("new");
  assert.equal((await cli("get")).data.style.preset, "academic");
  await assert.rejects(cli("new"), /EEXIST/);
  const next = await cli("set", version, "person.name", "测试名字");
  assert.equal((await cli("get")).data.person.name, "测试名字");
  await assert.rejects(cli("set", version, "person.name", "过期"), /版本不符/);
  await assert.rejects(cli("set", next.version, "style.size", "90"), /无效/);
  await assert.rejects(cli("set", next.version, "__proto__.test", "1"), /无效/);
  const changes = join(dir, "changes.json");
  await writeFile(
    changes,
    JSON.stringify({
      "sections.0.items.0.title": "测试大学",
      "style.theme": "哈尔滨工业大学",
      "style.itemGap": 7,
      "style.preset": "classic",
      "style.photoPosition": "right",
    }),
  );
  const updated = await cli("patch", next.version, changes);
  const custom = (await cli("get")).data.style;
  assert.equal(custom.preset, "classic");
  assert.equal(custom.itemGap, 7);
  assert.equal(custom.photoPosition, "right");
  assert.equal((await cli("get")).data.sections[0].items[0].title, "测试大学");
  await cli("undo", updated.version);
  assert.equal((await cli("get")).data.style.preset, "academic");
  assert.equal((await cli("get")).data.sections[0].items[0].title, "");
  const other = join(dir, "backup.json");
  await writeFile(
    other,
    JSON.stringify({ documents: [{ data: demo }, { data: demo }] }),
  );
  await assert.rejects(cli("--file", other, "get"), /index/);
  const selected = (...a) => cli("--file", other, "--index", "1", ...a);
  const old = await selected("get");
  const copy = await selected("set", old.version, "title", "副本");
  await selected("set", copy.version, "style.dateSize", "11.5");
  assert.equal((await selected("get")).data.style.dateSize, 11.5);
  assert.equal((await cli("--file", other, "list"))[0].title, demo.title);
  assert.equal((await selected("get")).data.title, "副本");
  assert((await selected("check")).issues.length > 0);
  const output = join(dir, "result.pdf");
  assert.equal((await selected("pdf", output)).pages, 1);
  assert.equal((await readFile(output)).subarray(0, 5).toString(), "%PDF-");
  console.log(
    "PASS standalone CLI, revision conflicts, field validation, multi-document backups, undo, check and PDF",
  );
} finally {
  await rm(dir, { recursive: true, force: true });
}
