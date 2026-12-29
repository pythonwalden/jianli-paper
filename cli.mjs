#!/usr/bin/env node
import {
  mkdir,
  readFile,
  writeFile,
  rename,
  unlink,
  copyFile,
  constants,
} from "node:fs/promises";
import { resolve, join } from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
const dir = resolve(
  process.env.JIANLI_DIR ||
    fileURLToPath(new URL("./jianli-local", import.meta.url)),
);
const file = (name) => join(dir, name);
const [action, ...args] = process.argv.slice(2);
const help = `node cli.mjs init                         创建连接目录
node cli.mjs get                          读取当前简历和版本号
node cli.mjs set 版本号 字段路径 值         修改一个字段
node cli.mjs patch 版本号 文件.json         批量修改，文件名 - 从标准输入读取
node cli.mjs check                        检查当前简历
node cli.mjs pdf 路径.pdf                  导出到新文件`;
const read = async (path) =>
  JSON.parse((await readFile(path, "utf8")).replace(/^\uFEFF/, ""));
async function main() {
  if (!action || action === "help" || action === "--help")
    return console.log(help);
  if (action === "init") {
    await mkdir(dir, { recursive: true, mode: 0o700 });
    try {
      await writeFile(file("jianli.json"), '{"format":"jianli-cli-1"}', {
        flag: "wx",
        mode: 0o600,
      });
    } catch (e) {
      if (e.code !== "EEXIST") throw e;
    }
    if ((await read(file("jianli.json"))).format !== "jianli-cli-1")
      throw Error("请选择其他专用目录");
    return console.log("请在简页中点击「连接 Codex」，选择 " + dir);
  }
  const arity = { get: 0, check: 0, pdf: 1, set: 3, patch: 2 };
  if (!Object.hasOwn(arity, action) || arity[action] !== args.length)
    throw Error(help);
  let changes;
  if (action === "set") {
    const [, key, raw] = args;
    const value =
      /^style\.(?:size|heading|line|gap|pad|nameSize)$|^person\.scale$/.test(
        key,
      )
        ? Number(raw)
        : key.endsWith(".hidden")
          ? JSON.parse(raw)
          : raw;
    changes = { [key]: value };
  }
  if (action === "patch") {
    if (args[1] === "-") {
      let input = "";
      process.stdin.setEncoding("utf8");
      for await (const chunk of process.stdin) input += chunk;
      changes = JSON.parse(input.replace(/^\uFEFF/, ""));
    } else changes = await read(args[1]);
  }
  if (action === "pdf" && !/\.pdf$/i.test(args[0]))
    throw Error("请指定新 PDF 文件路径");
  const { session } = await read(file("session.json")).catch(() => ({}));
  if (!session)
    throw Error("未连接，请运行 node cli.mjs init 并在网页选择专用目录");
  const id = randomUUID(),
    req = file("request.json"),
    tmp = file(id + ".tmp"),
    out = file(id + ".json"),
    pdf = file(id + ".pdf");
  const expires = Date.now() + 20000;
  const command = {
    id,
    action,
    session,
    version: changes ? args[0] : undefined,
    changes,
    expires,
  };
  const lock = file("cli.lock");
  await writeFile(lock, id, { flag: "wx", mode: 0o600 }).catch((e) => {
    if (e.code === "EEXIST") throw Error("另一条命令仍在执行");
    throw e;
  });
  try {
    await writeFile(tmp, JSON.stringify(command), { flag: "wx", mode: 0o600 });
    await rename(tmp, req);
    const deadline = expires + (action === "pdf" ? 90000 : 5000);
    while (Date.now() < deadline) {
      // getFileHandle(create:true) exposes an empty file until the writable closes.
      const text = await readFile(out, "utf8").catch((e) => {
        if (!["ENOENT", "EBUSY", "EPERM"].includes(e.code)) throw e;
      });
      const result = text && JSON.parse(text);
      if (result) {
        if (result.error) throw Error(result.error);
        if (action === "pdf") {
          await copyFile(pdf, args[0], constants.COPYFILE_EXCL);
          result.path = resolve(args[0]);
        }
        return console.log(JSON.stringify(result, null, 2));
      }
      await delay(175);
    }
    throw Error(
      "未收到响应，请检查连接和网页是否在前台，先 get 核对版本再重试",
    );
  } finally {
    for (const path of [tmp, req, out, pdf, lock])
      await unlink(path).catch(() => {});
  }
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
