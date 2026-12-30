import { preference, allowFolder } from "./destination";
import { addSnapshot, current, filename } from "./library";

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
async function readEntry(space, json, pdfs) {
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
export async function scanWorkspace(space) {
  const dir = await space.root.getDirectoryHandle("JSON"),
    pdfs = await space.root.getDirectoryHandle("PDF", { create: true });
  const entries = [];
  let skipped = 0;
  for await (const [name, file] of dir.entries()) {
    if (
      file.kind !== "file" ||
      !/\.json$/i.test(name) ||
      /\.jianli\.json$/i.test(name)
    )
      continue;
    try {
      entries.push(await readEntry(space, file, pdfs));
    } catch {
      skipped++;
    }
  }
  entries.sort((a, b) => b.time - a.time);
  const ids = entries.map((e) => e.id);
  await preference("catalogIds", ids);
  const active = current();
  const updated = entries.find((e) => e.source.name === active?.source?.name);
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
  const dir = await space.root.getDirectoryHandle("JSON"),
    pdfs = await space.root.getDirectoryHandle("PDF", { create: true });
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
    const saved = await readEntry(space, json, pdfs);
    await preference("catalogIds", [
      saved.id,
      ...((await preference("catalogIds")) || []),
    ]);
    return saved.id;
  }
  const json = await optional(dir, source.name);
  if (!json) conflict();
  const old = await json.getFile(),
    backupJSON = await old.arrayBuffer();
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
  const saved = await readEntry(space, json, pdfs);
  const ids = (await preference("catalogIds")) || [];
  await preference("catalogIds", [
    saved.id,
    ...ids.filter((id) => id !== (doc.sourceId || doc.id) && id !== saved.id),
  ]);
  return saved.id;
}
