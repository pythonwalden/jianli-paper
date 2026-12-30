import { workspace, scanWorkspace } from "./original";
import { preference } from "./destination";
import { addSnapshot, list, current } from "./library";
export const syncFolder = async () =>
  (await workspace())?.root || preference("versionsFolder");
export async function openWorkspace(root) {
  await authorized(root);
  if (["json", "pdf", "简页同步"].includes(root.name.toLowerCase()))
    throw Error("请选择包含 JSON 和 PDF 的上级目录「简历」。");
  await root.getDirectoryHandle("JSON", { create: true });
  await root.getDirectoryHandle("PDF", { create: true });
  await exclusive(async () => {
    const prev = await workspace();
    await workspace({
      root,
      id:
        prev && (await root.isSameEntry(prev.root))
          ? prev.id
          : crypto.randomUUID(),
    });
    await preference("versionsFolder", null);
  });
}
const pattern = /^cli-(\d{13})-([0-9a-f-]{36})\.jianli\.json$/;
export const exclusive = (fn) =>
  navigator.locks ? navigator.locks.request("jianli-versions", fn) : fn();

export async function enableSync(dir) {
  if (
    dir.requestPermission &&
    (await dir.requestPermission({ mode: "readwrite" })) !== "granted"
  )
    throw Error("未获得同步文件夹读写权限");
  await exclusive(() => preference("versionsFolder", dir));
}
export const catalogIds = () => preference("catalogIds");
export const stopSync = () =>
  exclusive(async () => {
    await workspace(null);
    await preference("versionsFolder", null);
    await preference("catalogIds", null);
  });
async function authorized(dir) {
  if (
    dir.queryPermission &&
    (await dir.queryPermission({ mode: "readwrite" })) !== "granted"
  )
    throw Error("需重新授权，请到「我的简历」点「重新授权」");
}
async function mirror(dir, doc) {
  if (!doc || doc.snapshot || doc.deleted) return;
  const name = "web-" + doc.id + ".jianli.json";
  const handle = await dir.getFileHandle(name, { create: true });
  const previous = await handle.getFile();
  if (previous.size) {
    const old = JSON.parse(await previous.text());
    if (old.webId !== doc.id) throw Error("文件名冲突，未覆盖 " + name);
    if (old.rev >= doc.rev) return;
  }
  const writer = await handle.createWritable();
  try {
    await writer.write(
      JSON.stringify({
        format: "jianli-paper",
        version: 2,
        webId: doc.id,
        rev: doc.rev,
        time: doc.time,
        documents: [{ data: doc.data }],
      }),
    );
    await writer.close();
  } catch (e) {
    await writer.abort().catch(() => {});
    throw e;
  }
}
export function mirrorDraft(doc) {
  return exclusive(async () => {
    const dir = await preference("versionsFolder");
    if (!dir || (await workspace())) return;
    await authorized(dir);
    await mirror(dir, doc);
  });
}
export function synchronize({ pullOnly = false } = {}) {
  return exclusive(async () => {
    const space = await workspace();
    if (space) {
      await authorized(space.root);
      return scanWorkspace(space);
    }
    const dir = await syncFolder();
    if (!dir) return {};
    await authorized(dir);
    const seen = new Set((await preference("seenSnapshots")) || []);
    const pending = [];
    const present = new Set();
    let index;

    for await (const [name, file] of dir.entries()) {
      if (name === "catalog.jianli.json") index = file;
      const match = name.match(pattern);
      if (match && file.kind === "file") present.add(match[2]);
      if (match && file.kind === "file" && !seen.has(match[2]))
        pending.push({ name, file, id: match[2], time: Number(match[1]) });
    }

    let ids = null;
    if (index) {
      const file = await index.getFile();
      if (file.size > 1024 * 1024) throw Error("目录清单过大");
      const manifest = JSON.parse(await file.text());
      if (
        manifest.format !== "jianli-catalog-v1" ||
        !Array.isArray(manifest.ids) ||
        !manifest.ids.every(
          (id) => typeof id === "string" && /^[0-9a-f-]{36}$/.test(id),
        )
      )
        throw Error("目录清单无效");

      ids = manifest.ids
        .filter((id) => present.has(id))
        .map((id) => "snapshot-" + id);
    }
    const previous = await catalogIds();
    const selected = ids && new Set(ids);
    pending.sort((a, b) => a.time - b.time || a.name.localeCompare(b.name));
    let latest,
      skipped = 0;
    for (const item of pending) {
      if (selected && !selected.has("snapshot-" + item.id)) continue;
      try {
        const file = await item.file.getFile();
        if (file.size > 100 * 1024 * 1024) throw Error();
        const x = JSON.parse(await file.text());
        const s = x.snapshot;
        if (
          x.format !== "jianli-paper" ||
          s?.id !== item.id ||
          s.time !== item.time ||
          !/^[a-f0-9]{20}$/.test(s.version) ||
          x.documents.length !== 1
        )
          throw Error();
        const record = await addSnapshot(s, x.documents[0].data);
        if (record) latest = record;
        seen.add(item.id);
      } catch {
        skipped++;
      }
    }
    if (pending.length) await preference("seenSnapshots", [...seen]);
    if (!skipped) {
      if (JSON.stringify(previous) !== JSON.stringify(ids))
        await preference("catalogIds", ids);
      if (selected && !latest) {
        const active = current();
        if (
          !previous ||
          (active?.snapshot &&
            previous.includes(active.id) &&
            !selected.has(active.id))
        ) {
          latest = (await list()).find(
            (doc) => !doc.deleted && selected.has(doc.id),
          );
        }
      }
    }
    let failed = 0;
    for (const doc of pullOnly ? [] : await list()) {
      try {
        await mirror(dir, doc);
      } catch {
        failed++;
      }
    }
    return {
      latest,
      warning: [
        skipped && skipped + " 份版本读取失败",
        failed && failed + " 份网页草稿同步失败",
      ]
        .filter(Boolean)
        .join("，"),
    };
  });
}
