import {
  mkdir,
  readFile,
  writeFile,
  unlink,
  rename,
  readdir,
  stat,
} from "node:fs/promises";
import { join, resolve, basename, dirname } from "node:path";
import { starFile, parseStars } from "./stars.js";
import { validate } from "./library.js";
import { createHash, randomUUID } from "node:crypto";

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
    if (cfg.root && !cfg.folder) return null;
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
async function scan(folder) {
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
        id: x.snapshot?.id,
      });
    } catch {
      items.push({ path, error: "无法读取" });
    }
  }
  return { folder, items: items.sort((a, b) => (b.time || 0) - (a.time || 0)) };
}

export const versionOf = (raw, i) =>
  createHash("sha256")
    .update(raw)
    .update(":" + i)
    .digest("hex")
    .slice(0, 20);

export async function catalogRoot(dir) {
  try {
    return JSON.parse(await readFile(settings(dir), "utf8")).root;
  } catch (e) {
    if (e.code !== "ENOENT") throw e;
  }
}
async function atomic(path, value) {
  const tmp = path + "." + randomUUID() + ".tmp";
  try {
    await writeFile(tmp, JSON.stringify(value), { flag: "wx", mode: 0o600 });
    await rename(tmp, path);
  } finally {
    await unlink(tmp).catch(() => {});
  }
}
// Only IDs cross into the browser. No source paths or resume content in the index.
export async function versions(dir, target) {
  const folder = await syncPath(dir);
  const root = target ? resolve(target) : await catalogRoot(dir);
  if (root && basename(root).toUpperCase() === "JSON") {
    const stars = await readFile(join(dirname(root), starFile), "utf8")
      .then(parseStars)
      .catch(() => new Map());
    const items = [];
    const roles = [
      "",
      ...(await readdir(root, { withFileTypes: true }))
        .filter(
          (f) =>
            f.isDirectory() && f.name !== "历史归档" && !f.name.startsWith("."),
        )
        .map((f) => f.name),
    ];
    for (const role of roles) {
      for (const f of await readdir(join(root, role), {
        withFileTypes: true,
      })) {
        if (
          !f.isFile() ||
          !f.name.match(/\.json$/i) ||
          f.name.endsWith(".jianli.json")
        )
          continue;
        const path = join(root, role, f.name);
        try {
          const raw = await readFile(path, "utf8"),
            x = JSON.parse(raw.replace(/^\uFEFF/, ""));
          if (
            x.documents &&
            (x.documents.length !== 1 || x.documents[0].deleted)
          )
            continue;
          const data = validate(x.documents ? x.documents[0].data : x);
          items.push({
            path,
            sourceFile: path,
            starred: stars.get(role) === f.name,
            role,
            pdfPath: join(
              dirname(root),
              "PDF",
              role,
              f.name.replace(/\.json$/i, ".pdf"),
            ),
            time: (await stat(path)).mtimeMs,
            source: "file",
            title: data.title,
            version: versionOf(raw, 0),
          });
        } catch (e) {
          items.push({ path, role, error: e.message, time: 0 });
        }
      }
    }
    if (target) {
      await mkdir(dir, { recursive: true });
      await atomic(settings(dir), { root });
    }
    return { root, items: items.sort((a, b) => b.time - a.time), drafts: [] };
  }
  if (!folder) throw Error("请先使用 catalog 指定 JSON 目录");
  if (!root) return scan(folder);
  const lock = join(folder, "catalog.lock");
  await writeFile(lock, "", { flag: "wx", mode: 0o600 });
  try {
    const { items } = await scan(folder);
    const selected = [],
      used = new Set();
    const entries = await readdir(root, { withFileTypes: true });
    for (const e of entries) {
      if (
        !e.isFile() ||
        !e.name.toLowerCase().endsWith(".json") ||
        e.name.endsWith(".jianli.json")
      )
        continue;
      const source = join(root, e.name);
      const raw = await readFile(source, "utf8");
      const x = JSON.parse(raw.replace(/^\uFEFF/, ""));
      if (x.format !== "jianli-paper" && !(x.person && x.sections)) continue;
      const docs = x.documents ?? [{ data: x }];
      if (docs.length !== 1 || docs[0].deleted) continue;
      const data = validate(docs[0].data);
      const version = versionOf(raw, 0);
      let item = items.find(
        (i) => i.source === "cli" && i.version === version && !used.has(i.id),
      );
      if (!item) {
        const path = await publish(folder, data, version, "catalog");
        const { snapshot } = JSON.parse(await readFile(path, "utf8"));
        item = {
          path,
          source: "cli",
          title: data.title,
          time: snapshot.time,
          version,
          id: snapshot.id,
        };
      }
      used.add(item.id);
      selected.push({ ...item, sourceFile: source });
    }
    selected.sort((a, b) => b.time - a.time);
    const index = join(folder, "catalog.jianli.json");
    const value = {
      format: "jianli-catalog-v1",
      ids: selected.map((i) => i.id),
    };
    const prev = await readFile(index, "utf8").catch((e) => {
      if (e.code !== "ENOENT") throw e;
    });
    if (prev !== JSON.stringify(value)) await atomic(index, value);
    if (target) await atomic(settings(dir), { folder, root });
    return {
      folder,
      root,
      items: selected,
      drafts: items.filter((i) => i.source === "web"),
    };
  } finally {
    await unlink(lock);
  }
}
