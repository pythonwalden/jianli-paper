import {
  mkdir,
  readFile,
  writeFile,
  unlink,
  rename,
  readdir,
} from "node:fs/promises";
import { join, resolve } from "node:path";
import { randomUUID } from "node:crypto";

const settings = (dir) => join(dir, "sync.json");
export async function configure(dir, target) {
  await mkdir(dir, { recursive: true, mode: 0o700 });
  if (target === "off") {
    await unlink(settings(dir)).catch((e) => {
      if (e.code !== "ENOENT") throw e;
    });
    return { folder: null };
  }
  const folder = resolve(target);
  await mkdir(folder, { recursive: true, mode: 0o700 });
  await writeFile(settings(dir), JSON.stringify({ folder }), { mode: 0o600 });
  return { folder };
}
export async function syncPath(dir) {
  try {
    const cfg = JSON.parse(await readFile(settings(dir), "utf8"));
    if (!cfg.folder) throw Error("未指定同步文件夹");
    return cfg.folder;
  } catch (e) {
    if (e.code === "ENOENT") return null;
    throw e;
  }
}
export async function publish(folder, data, version, action) {
  if (!folder) throw Error("请先使用 sync 指定同步文件夹");
  const time = Date.now(),
    id = randomUUID();
  const name = "cli-" + time + "-" + id + ".jianli.json";
  const path = join(folder, name);
  const raw = JSON.stringify({
    format: "jianli-paper",
    version: 2,
    snapshot: { time, id, version, action },
    documents: [{ data }],
  });
  const temp = path + ".tmp";
  await writeFile(temp, raw, { mode: 0o600, flag: "wx" });
  try {
    await rename(temp, path);
  } finally {
    await unlink(temp).catch(() => {});
  }
  return path;
}
export async function versions(dir) {
  const folder = await syncPath(dir);
  if (!folder) throw Error("请先使用 sync 指定同步文件夹");
  const items = [];
  for (const entry of await readdir(folder, { withFileTypes: true })) {
    if (
      !entry.isFile() ||
      !/^(cli|web)-[\da-f-]+\.jianli\.json$/i.test(entry.name)
    )
      continue;
    const path = join(folder, entry.name);
    try {
      const x = JSON.parse(await readFile(path, "utf8"));
      if (x.format !== "jianli-paper") continue;
      items.push({
        path,
        source: x.snapshot ? "cli" : "web",
        title: x.documents[0].data.title,
        time: x.snapshot?.time ?? x.time,
        version: x.snapshot?.version,
      });
    } catch {
      items.push({ path, error: "无法读取" });
    }
  }
  return { folder, items: items.sort((a, b) => (b.time || 0) - (a.time || 0)) };
}
