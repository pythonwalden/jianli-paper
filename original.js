import { fileKey } from "./resume-files.js";
import { preference, allowFolder } from "./destination";
import { addSnapshot, current, filename, openDoc } from "./library";

export const workspace = (value) => preference("localWorkspace", value);
async function digest(input) {
  const bytes =
    typeof input === "string"
      ? new TextEncoder().encode(input)
      : await input.arrayBuffer();
  return Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
    (x) => x.toString(16).padStart(2, "0"),
  ).join("");
}
async function optional(dir, name) {
  try {
    return await dir.getFileHandle(name);
  } catch (e) {
    if (e.name !== "NotFoundError") throw e;
  }
}
const pdfName = (name) => name.replace(/\.json$/i, ".pdf");
const conflict = () => {
  throw Error("文件已被修改或移走。请在「我的简历」打开最新版，或另存为副本。");
};
async function readEntry(space, json, pdfs, role) {
  const file = await json.getFile();
  if (file.size > 100 * 1024 * 1024) throw Error("文件过大");
  const raw = await file.text(),
    x = JSON.parse(raw);
  if (x.documents && (x.documents.length !== 1 || x.documents[0].deleted))
    throw Error("仅支持单份简历");
  const data = x.documents ? x.documents[0].data : x;
  if (!data.person || !data.sections) throw Error("非简历文件");
  const pdf = await optional(pdfs, pdfName(file.name));
  const source = {
    folder: space.id,
    name: file.name,
    ...(role ? { role } : {}),
    hash: await digest(file),
    pdf: pdf ? await digest(await pdf.getFile()) : null,
  };
  const id = await digest(JSON.stringify(source));
  const snapshot = {
    id,
    time: file.lastModified,
    version: source.hash.slice(0, 20),
    source,
    history: x.documents?.[0]?.history,
  };
  const record = await addSnapshot(snapshot, data);
  return { id: "snapshot-" + id, source, record, time: file.lastModified };
}
async function roots(space, role = "", create = false) {
  const dir = await space.root.getDirectoryHandle("JSON"),
    pdfs = await space.root.getDirectoryHandle("PDF", { create: true });
  if (!role) return { dir, pdfs };
  return {
    dir: await dir.getDirectoryHandle(role, { create }),
    pdfs: await pdfs.getDirectoryHandle(role, { create: true }),
  };
}
export async function diskRoles() {
  const space = await workspace();
  if (!space) return [];
  const dir = await space.root.getDirectoryHandle("JSON");
  const names = [];
  for await (const [name, entry] of dir.entries())
    if (
      entry.kind === "directory" &&
      name !== "历史归档" &&
      !name.startsWith(".")
    )
      names.push(name);
  return names;
}
export async function scanWorkspace(space) {
  const entries = [];
  let skipped = 0;
  for (const role of ["", ...(await diskRoles())]) {
    try {
      const { dir, pdfs } = await roots(space, role);
      for await (const [name, file] of dir.entries()) {
        if (
          file.kind !== "file" ||
          !/\.json$/i.test(name) ||
          /\.jianli\.json$/i.test(name)
        )
          continue;
        try {
          entries.push(await readEntry(space, file, pdfs, role));
        } catch {
          skipped++;
        }
      }
    } catch {
      skipped++;
    }
  }
  entries.sort((a, b) => b.time - a.time);
  const ids = entries.map((e) => e.id);
  await preference("catalogIds", ids);
  const active = current();
  const updated =
    entries.find((e) => fileKey(e) === fileKey(active)) ||
    entries.find(
      (e) =>
        e.source.name === active?.source?.name &&
        e.source.hash === active.source.hash,
    );
  const next =
    active?.source && !active.snapshot && active.source.folder === space.id
      ? null
      : updated ||
        entries.find((e) => e.record) ||
        (!ids.includes(active?.id) && active?.snapshot ? entries[0] : null);
  return {
    latest: next && next.id !== active?.id ? next : null,
    warning: skipped ? skipped + " 个文件无法读取" : "",
  };
}
async function write(handle, data) {
  const out = await handle.createWritable();
  try {
    await out.write(data);
    await out.close();
  } catch (e) {
    await out.abort().catch(() => {});
    throw e;
  }
}
export async function saveOriginal(doc, render) {
  const space = await workspace(),
    source = doc.source;
  if (!space || (source && space.id !== source.folder))
    throw Error("请先在「我的简历」打开原来的简历文件夹。");
  if (!(await allowFolder(space.root))) throw Error("未获得文件写入权限");
  const role = source?.role || doc.jobFolder || "";
  const { dir, pdfs } = await roots(space, role);
  if (!source) {
    const name = filename(doc.data),
      jsonName = name.replace(/\.pdf$/i, ".json");
    const blob = await render();
    if ((await optional(dir, jsonName)) || (await optional(pdfs, name)))
      throw Error(
        "已有同名 JSON 或 PDF。请更改简历名，或从「我的简历」打开原件。",
      );
    const next = JSON.stringify(
      {
        format: "jianli-paper",
        version: 2,
        documents: [{ data: doc.data, time: Date.now(), history: doc.history }],
      },
      null,
      2,
    );
    const pdf = await pdfs.getFileHandle(name, { create: true });
    await write(pdf, blob);
    let json;
    try {
      json = await dir.getFileHandle(jsonName, { create: true });
      await write(json, next);
    } catch (e) {
      if ((await digest(await pdf.getFile())) === (await digest(blob)))
        await pdfs.removeEntry(name);
      throw e;
    }
    const saved = await readEntry(space, json, pdfs, role);
    await preference("catalogIds", [
      saved.id,
      ...((await preference("catalogIds")) || []),
    ]);
    return saved.id;
  }
  const json = await optional(dir, source.name);
  if (!json) conflict();
  const old = await json.getFile();
  if ((await digest(old)) !== source.hash) conflict();
  const previous = JSON.parse(await old.text());
  const item = previous.documents?.[0] || { data: previous };
  const time = Date.now();
  const next = JSON.stringify(
    {
      format: "jianli-paper",
      version: 2,
      documents: [
        {
          ...item,
          data: doc.data,
          time,
          rev: (item.rev || 0) + 1,
          history: [
            { data: item.data, time: item.time || old.lastModified },
            ...(item.history || []),
          ].slice(0, 20),
        },
      ],
    },
    null,
    2,
  );
  const blob = await render();
  const name = pdfName(source.name);
  let pdf = await optional(pdfs, name);
  const oldPdf = pdf ? await pdf.getFile() : null;
  if ((oldPdf ? await digest(oldPdf) : null) !== source.pdf) conflict();
  const backup = oldPdf ? await oldPdf.arrayBuffer() : null;
  const check = async () => {
    if (
      (await optional(dir, source.name + ".lock")) ||
      (await digest(await json.getFile())) !== source.hash
    )
      conflict();
  };
  await check();
  let pdfDone = false;
  try {
    pdf ??= await pdfs.getFileHandle(name, { create: true });
    await write(pdf, blob);
    pdfDone = true;
    await check();
    await write(json, next);
  } catch (e) {
    if (
      pdfDone &&
      (await digest(await pdf.getFile())) === (await digest(blob))
    ) {
      if (backup) await write(pdf, backup);
      else await pdfs.removeEntry(name);
    }
    throw e;
  }
  const saved = await readEntry(space, json, pdfs, role);
  const ids = (await preference("catalogIds")) || [];
  await preference("catalogIds", [
    saved.id,
    ...ids.filter((id) => id !== (doc.sourceId || doc.id) && id !== saved.id),
  ]);
  return saved.id;
}

// External file handles do not universally support move(). Copy and verify every
// target before removing any source. Never remove unrecognized directory entries.
export async function changeRole({ from, to, docs, whole, create }) {
  const space = await workspace();
  if (!space || !(await allowFolder(space.root)))
    throw Error("请重新授权简历目录");
  if (
    to &&
    (/^[.]|[. ]$|[<>:"/\\|?*\x00-\x1f]|^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(
      to,
    ) ||
      to === "历史归档")
  )
    throw Error("请使用有效的文件夹名称。");
  if (from === to && !create) return;
  const active = current();
  if (
    active?.source &&
    !active.snapshot &&
    docs.some((d) => fileKey(d) === fileKey(active))
  )
    throw Error("请先保存当前草稿，再移动对应简历。");
  const base = await roots(space);
  if (create && to) {
    for (const dir of [base.dir, base.pdfs]) {
      for await (const name of dir.keys())
        if (name.toLowerCase() === to.toLowerCase())
          throw Error("已有同名岗位文件夹，请选择其他名称。");
    }
  }
  const src = await roots(space, from);
  const plan = [];
  for (const d of docs) {
    const f = d.source;
    if (!f || f.folder !== space.id || (f.role || "") !== from) conflict();
    if (await optional(src.dir, f.name + ".lock")) conflict();
    for (const [key, name, hash] of [
      ["dir", f.name, f.hash],
      ["pdfs", pdfName(f.name), f.pdf],
    ]) {
      const h = await optional(src[key], name);
      if (!h && !hash) continue;
      if (!h || !hash) conflict();
      const bytes = await (await h.getFile()).arrayBuffer();
      const blob = new Blob([bytes]);
      if ((await digest(blob)) !== hash) conflict();
      plan.push({ key, name, hash, blob, h });
    }
  }
  if (whole) {
    for (const key of ["dir", "pdfs"])
      for await (const name of src[key].keys()) {
        if (!plan.some((f) => f.key === key && f.name === name))
          throw Error("该目录还有其他文件，请先在本机整理后再操作。");
      }
  }
  const dst = await roots(space, to, create);
  for (const d of docs) {
    if (
      (await optional(dst.dir, d.source.name)) ||
      (await optional(dst.pdfs, pdfName(d.source.name))) ||
      (await optional(dst.dir, d.source.name + ".lock"))
    )
      throw Error("目标岗位已有同名文件，未覆盖任何简历。");
  }
  const copied = [],
    removed = [];
  try {
    for (const f of plan) {
      if (await optional(dst[f.key], f.name)) conflict();
      const target = await dst[f.key].getFileHandle(f.name, { create: true });
      await write(target, f.blob);
      if ((await digest(await target.getFile())) !== f.hash) conflict();
      copied.push(f);
    }
    for (const f of plan) {
      if ((await digest(await f.h.getFile())) !== f.hash) conflict();
      await src[f.key].removeEntry(f.name);
      removed.push(f);
    }
  } catch (e) {
    for (const f of removed) {
      if (await optional(src[f.key], f.name)) conflict();
      await write(
        await src[f.key].getFileHandle(f.name, { create: true }),
        f.blob,
      );
    }
    for (const f of copied) {
      const target = await optional(dst[f.key], f.name);
      if (target && (await digest(await target.getFile())) === f.hash)
        await dst[f.key].removeEntry(f.name);
    }
    throw e;
  }
  if (whole && from) {
    await base.pdfs.removeEntry(from);
    await base.dir.removeEntry(from);
  }
  if (docs.some((d) => d.id === active?.id)) {
    const entry = await readEntry(
      space,
      await dst.dir.getFileHandle(active.source.name),
      dst.pdfs,
      to,
    );
    await openDoc(entry.id);
  }
}
