#!/usr/bin/env node
import {
  mkdir,
  readFile,
  writeFile,
  rename,
  unlink,
  stat,
} from "node:fs/promises";
import { resolve, join, dirname, basename } from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
import { dimensions } from "./typography.js";
import { blank, validate } from "./library.js";
import { applyChanges } from "./changes.js";
import {
  configure,
  syncPath,
  publish,
  versions,
  versionOf,
  catalogRoot,
} from "./cli-sync.mjs";
const args = process.argv.slice(2);
function option(key) {
  const i = args.indexOf(key);
  if (i === -1) return;
  if (!args[i + 1]) throw Error("缺少参数 " + key);
  return args.splice(i, 2)[1];
}
const help = `node cli.mjs [--file 简历.json] [--index 0] 命令
--file latest get          读取目录中最新的一份简历
patch 版本 修改.json --out 新版.json [--pdf 新版.pdf]  另存并检查
new                       创建一份空白简历，不覆盖已有文件
sync 目录                  旧版同步，off 清除目录配置
catalog 目录              扫描 JSON 根目录及岗位子目录
remove 版本               将 --file 指定的目录简历移入历史归档
versions                  列出本地简历和文件版本
publish                   将当前版本单独发布到同步目录
list                      列出备份中的简历
get                       读取内容与版本
set 版本 字段路径 值         修改一项
patch 版本 文件.json        批量修改（- 表示标准输入）
undo 版本                  恢复上一版
check                     检查内容和页数
pdf 输出路径.pdf            新建 PDF，拒绝覆盖`;
const parse = (text) => JSON.parse(text.replace(/^\uFEFF/, ""));
const print = (value) => console.log(JSON.stringify(value, null, 2));

async function main() {
  const dir =
    process.env.JIANLI_DIR ||
    fileURLToPath(new URL("./jianli-local", import.meta.url));
  const source = option("--file");
  const out = option("--out"),
    pdf = option("--pdf");
  const indexArg = option("--index");
  const [action, ...values] = args;
  if (!action || action === "help" || action === "--help")
    return console.log(help);
  if ((pdf && !out) || (out && !["set", "patch"].includes(action)))
    throw Error("--out 用于 set 或 patch，--pdf 需同时指定 --out");
  if (out && !/\.json$/i.test(out)) throw Error("请指定新的 JSON 文件");
  if (pdf && !/\.pdf$/i.test(pdf)) throw Error("请指定新的 PDF 文件");
  let path;
  if (source === "latest") {
    const first = (await versions(dir)).items.find((item) => !item.error);
    if (!first)
      throw Error(
        "暂无简历，请先用 catalog 配置 JSON 目录或用 --file 指定文件",
      );
    path = first.path;
  } else path = resolve(source || join(dir, "resume.json"));
  if (action === "sync" && values.length === 1)
    return print(await configure(dir, values[0]));
  if (action === "versions" && !values.length)
    return print(await versions(dir));
  if (action === "catalog" && values.length === 1)
    return print(await versions(dir, values[0]));
  const arity = {
    remove: 1,
    new: 0,
    init: 0,
    get: 0,
    list: 0,
    publish: 0,
    check: 0,
    pdf: 1,
    set: 3,
    patch: 2,
    undo: 1,
  };
  if (!Object.hasOwn(arity, action) || arity[action] !== values.length)
    throw Error(help);
  if (!/\.json$/i.test(path)) throw Error("请使用 JSON 文件");
  const create = action === "new" || action === "init";
  const rootPath = await catalogRoot(dir);
  const pairedRoot =
    rootPath && basename(rootPath).toUpperCase() === "JSON" ? rootPath : null;
  if (!create && pairedRoot && source && dirname(path) === pairedRoot) {
    const exists = await stat(path).catch((e) => {
      if (e.code !== "ENOENT") throw e;
      return null;
    });
    if (!exists) {
      const matches = (await versions(dir)).items.filter(
        (i) => basename(i.path) === basename(path),
      );
      if (matches.length > 1)
        throw Error("多个岗位有同名简历，请指定包含岗位目录的路径");
      if (matches.length === 1) path = matches[0].path;
    }
  }
  const role =
    pairedRoot && dirname(dirname(path)) === pairedRoot
      ? basename(dirname(path))
      : "";
  const paired =
    pairedRoot &&
    dirname(path) === join(pairedRoot, role) &&
    role !== "历史归档" &&
    !role.startsWith(".");
  const pairedPdf = paired
    ? join(
        dirname(pairedRoot),
        "PDF",
        role,
        basename(path).replace(/\.json$/i, ".pdf"),
      )
    : null;
  const editing = ["set", "patch", "undo", "remove"].includes(action);
  if (
    editing &&
    !out &&
    /(?:^|[\\/])(?:cli|web)-[^\\/]+\.jianli\.json$/i.test(path)
  )
    throw Error("同步版本只读，请用 --out 指定新的文件名");
  const folder =
    editing || create || action === "publish" ? await syncPath(dir) : null;
  async function saved(data, version, index = 0, details = {}) {
    const result = {
      path: out ? resolve(out) : path,
      index,
      version,
      ...details,
    };
    if (folder) {
      try {
        result.snapshot = await publish(folder, data, version, action);
        if (await catalogRoot(dir)) await versions(dir);
      } catch (e) {
        result.warning =
          "本地已保存，同步失败。请修复目录后使用 publish 重试。" + e.message;
        process.exitCode = 2;
      }
    }
    print(result);
  }
  if (create) {
    await mkdir(dirname(path), { recursive: true, mode: 0o700 });
    if (pairedPdf)
      await mkdir(dirname(pairedPdf), { recursive: true, mode: 0o700 });
  }
  const lock = (out ? resolve(out) : path) + ".lock",
    temp = path + "." + randomUUID() + ".tmp";
  if (editing) await writeFile(lock, "", { flag: "wx", mode: 0o600 });
  try {
    if (create) {
      const raw = JSON.stringify(
        {
          format: "jianli-paper",
          version: 2,
          documents: [{ data: blank(), history: [] }],
        },
        null,
        2,
      );
      await writeFile(path, raw, { flag: "wx", mode: 0o600 });
      return await saved(blank(), versionOf(raw, 0));
    }
    const raw = await readFile(path, "utf8").catch((e) => {
      if (e.code === "ENOENT")
        throw Error("未找到 " + path + "，请用 new 新建或 --file 指定简页备份");
      throw e;
    });
    const parsed = parse(raw);
    const backup = Array.isArray(parsed.documents)
      ? parsed
      : {
          format: "jianli-paper",
          version: 2,
          documents: [{ data: parsed, history: [] }],
        };
    const docs = backup.documents;
    if (action === "list")
      return print(
        docs.map((d, index) => ({
          index,
          title: d.data.title,
          deleted: !!d.deleted,
        })),
      );
    if (indexArg === undefined && docs.length !== 1)
      throw Error("请先 list，再用 --index 指定简历");
    const index = Number(indexArg ?? 0);
    const doc = docs[index];
    if (!Number.isInteger(index) || !doc || doc.deleted)
      throw Error("简历不存在或已移入回收站");
    const data = validate(doc.data),
      version = versionOf(raw, index);
    if (action === "publish") {
      if (!folder) throw Error("请先使用 sync 指定同步文件夹");
      return await saved(data, version, index);
    }
    if (action === "get") {
      const { photo, wordmark, ...person } = data.person;
      return print({
        path,
        index,
        version,
        data: { ...data, person },
        ...(paired ? { role, pdfPath: pairedPdf } : {}),
        hasPhoto: !!photo,
        hasWordmark: !!wordmark,
      });
    }
    if (action === "check" || action === "pdf") {
      if (action === "pdf" && !/\.pdf$/i.test(values[0]))
        throw Error("请指定新的 PDF 路径");
      const { render } = await import("./cli-render.mjs");
      const { bytes, ...result } = await render(data, action === "pdf");
      if (bytes) {
        const output = resolve(values[0]);
        await writeFile(output, bytes, { flag: "wx", mode: 0o600 });
        result.path = output;
      }
      return print({ version, ...result });
    }
    if (version !== values[0]) throw Error("版本不符，请先 get 核对最新内容");
    if (action === "remove") {
      if (!source || source === "latest" || !(await catalogRoot(dir)))
        throw Error("请指定目录中的简历原件");
      const { items, root } = await versions(dir);
      if (!items.some((x) => x.sourceFile === path && x.version === version))
        throw Error("仅可归档目录中的简历原件");
      const archive = join(root, "历史归档", randomUUID());
      await mkdir(archive, { recursive: true });
      const dest = join(archive, basename(path));
      if ((await readFile(path, "utf8")) !== raw)
        throw Error("文件已更改，请重新读取");
      const archivedPdf = pairedPdf && join(archive, basename(pairedPdf));
      if (pairedPdf)
        await rename(pairedPdf, archivedPdf).catch((e) => {
          if (e.code !== "ENOENT") throw e;
        });
      try {
        await rename(path, dest);
      } catch (e) {
        if (archivedPdf)
          await rename(archivedPdf, pairedPdf).catch((err) => {
            if (err.code !== "ENOENT") throw err;
          });
        throw e;
      }
      print({ archived: dest, remaining: (await versions(dir)).items.length });
      return;
    }
    const history = doc.history ?? [];
    if (action === "undo") {
      if (!history.length) throw Error("没有可恢复的历史");
      doc.data = validate(history[0].data);
      doc.history = history.slice(1);
    } else {
      let changes;
      if (action === "set") {
        const [, key, value] = values;
        changes = {
          [key]:
            (key.startsWith("style.") &&
              Object.hasOwn(dimensions, key.slice(6))) ||
            /^style\.(?:size|heading|line|gap|pad|nameSize)$|^person\.scale$/.test(
              key,
            )
              ? Number(value)
              : key.endsWith(".hidden")
                ? JSON.parse(value)
                : value,
        };
      } else if (values[1] === "-") {
        let input = "";
        process.stdin.setEncoding("utf8");
        for await (const chunk of process.stdin) input += chunk;
        changes = parse(input);
      } else changes = parse(await readFile(values[1], "utf8"));
      doc.data = applyChanges(data, changes);
      doc.history = [{ time: doc.time || Date.now(), data }, ...history].slice(
        0,
        20,
      );
    }
    doc.rev = (doc.rev || 0) + 1;
    doc.time = Date.now();
    if (out) {
      const { render } = await import("./cli-render.mjs");
      const { bytes, ...report } = await render(doc.data, !!pdf);
      if ((await readFile(path, "utf8")) !== raw)
        throw Error("原件已更新，请重新读取");
      const copy = JSON.stringify(
        { format: "jianli-paper", version: 2, documents: [doc] },
        null,
        2,
      );
      await writeFile(out, copy, { flag: "wx", mode: 0o600 });
      if (bytes) {
        try {
          await writeFile(pdf, bytes, { flag: "wx", mode: 0o600 });
          report.pdf = resolve(pdf);
        } catch (e) {
          report.pdfError = "新版已保存，PDF 未写入：" + e.message;
          process.exitCode = 2;
        }
      }
      return await saved(doc.data, versionOf(copy, 0), 0, report);
    }
    const next = JSON.stringify(backup, null, 2);
    await writeFile(temp, next, { flag: "wx", mode: 0o600 });
    if ((await readFile(path, "utf8")) !== raw)
      throw Error("文件已更改，请重新读取");
    if (paired && docs.length === 1) {
      const output = pairedPdf;
      const readPdf = () =>
        readFile(output).catch((e) => {
          if (e.code !== "ENOENT") throw e;
          return null;
        });
      const old = await readPdf();
      const { render } = await import("./cli-render.mjs");
      const { bytes, ...report } = await render(doc.data, true);
      await mkdir(dirname(output), { recursive: true });
      const tmpPdf = output + "." + randomUUID() + ".tmp";
      try {
        await writeFile(tmpPdf, bytes, { flag: "wx", mode: 0o600 });
        const latest = await readPdf();
        if (
          (old ? !latest?.equals(old) : latest) ||
          (await readFile(path, "utf8")) !== raw
        )
          throw Error("原件已更新，请重新读取");
        await rename(tmpPdf, output);
        try {
          await rename(temp, path);
        } catch (e) {
          if ((await readPdf())?.equals(bytes)) {
            if (old) await writeFile(output, old);
            else await unlink(output);
          }
          throw e;
        }
      } finally {
        await unlink(tmpPdf).catch(() => {});
      }
      return await saved(doc.data, versionOf(next, index), index, {
        ...report,
        pdf: output,
      });
    }
    await rename(temp, path);
    await saved(doc.data, versionOf(next, index), index);
  } finally {
    if (editing) {
      await unlink(temp).catch(() => {});
      await unlink(lock);
    }
  }
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
