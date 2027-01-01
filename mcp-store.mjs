import {
  lstat,
  realpath,
  mkdir,
  readdir,
  readFile,
  writeFile,
  rename,
  unlink,
  rmdir,
  link,
} from "node:fs/promises";
import { join, dirname, basename, relative, resolve, sep } from "node:path";
import { randomUUID, createHash } from "node:crypto";
import { starFile, parseStars } from "./stars.js";
import { validate } from "./library.js";
import { render } from "./cli-render.mjs";

export function segment(s, role = false) {
  if (role && s === "") return "";
  if (
    typeof s !== "string" ||
    !s ||
    s !== s.trim() ||
    s.length > (role ? 32 : 130) ||
    /^[.]|[.]$|[<>:"/\\|?*\x00-\x1f]|^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(
      s,
    ) ||
    (role &&
      ["历史归档", "全部简历", "未分类", "最近使用", "+", "@"].includes(s)) ||
    (!role && /\.jianli$/i.test(s))
  )
    throw Error("请使用有效名称，不含路径、保留名或扩展名");
  return s;
}
const hash = (...values) => {
  const h = createHash("sha256");
  for (const value of values)
    h.update(value == null ? "-" : value.length + ":").update(value ?? "");
  return h.digest("hex").slice(0, 32);
};
const same = (a, b) => a === b || (!!a && !!b && a.equals(b));
async function info(path) {
  try {
    return await lstat(path);
  } catch (e) {
    if (e.code !== "ENOENT") throw e;
    return null;
  }
}
export async function openStore(rootPath) {
  if (!rootPath) throw Error("需要 --root 指向简历根目录");
  const root = await realpath(resolve(rootPath));
  if (!(await lstat(root)).isDirectory()) throw Error("请选择简历根目录");
  const star = join(root, starFile);
  async function guard(path) {
    const rel = relative(root, path);
    if (
      !rel ||
      rel.startsWith(".." + sep) ||
      rel === ".." ||
      resolve(root, rel) !== path
    )
      throw Error("超出简历目录");
    let part = root;
    for (const component of rel.split(sep)) {
      part = join(part, component);
      const meta = await info(part);
      if (!meta) break;
      if (
        meta.isSymbolicLink() ||
        (meta.isFile() && meta.nlink > 1) ||
        (!meta.isFile() && !meta.isDirectory())
      )
        throw Error("不允许链接文件或特殊设备");
    }
  }
  async function dir(path) {
    await guard(path);
    if (!(await info(path))) await mkdir(path, { mode: 0o700 });
    if (!(await lstat(path)).isDirectory()) throw Error("文件夹名称已占用");
  }
  for (const kind of ["JSON", "PDF"]) await dir(join(root, kind));
  async function read(path) {
    await guard(path);
    const meta = await info(path);
    if (!meta) return null;
    if (!meta.isFile() || meta.size > 104857600)
      throw Error("文件过大或类型不支持");
    return readFile(path);
  }
  async function stars() {
    const raw = await read(star);
    return { raw, map: raw ? parseStars(String(raw)) : new Map() };
  }
  function starChange({ raw, map }) {
    return [
      star,
      raw,
      Buffer.from(
        JSON.stringify({ version: 1, stars: Object.fromEntries(map) }, null, 2),
      ),
    ];
  }
  async function roleDirs(role, create = false) {
    segment(role, true);
    const paths = ["JSON", "PDF"].map((kind) => join(root, kind, role));
    for (const p of paths) {
      await guard(p);
      const meta = await info(p);
      if (meta) {
        if (
          !meta.isDirectory() ||
          (role && !(await readdir(dirname(p))).includes(role))
        )
          throw Error("岗位名称或大小写冲突");
      } else if (create) await dir(p);
    }
    return paths;
  }
  async function paths(role, name) {
    segment(name);
    const [a, b] = await roleDirs(role);
    return [join(a, name + ".json"), join(b, name + ".pdf")];
  }
  // Stage writes beside each target. A fresh destination is published exclusively.
  async function replace(path, before, after) {
    if (!same(await read(path), before)) throw Error("文件已变更，请重新读取");
    if (after === null) return unlink(path);
    const tmp = join(dirname(path), "." + randomUUID() + ".tmp");
    await writeFile(tmp, after, { flag: "wx", mode: 0o600 });
    try {
      if (before === null) await link(tmp, path);
      else {
        if (!same(await read(path), before))
          throw Error("文件已变更，请重新读取");
        await rename(tmp, path);
      }
    } finally {
      await unlink(tmp).catch(() => {});
    }
  }
  async function commit(ops, locks = []) {
    const held = [],
      done = [];
    try {
      for (const p of [...new Set(locks)].sort()) {
        await guard(p);
        await writeFile(p + ".lock", "", { flag: "wx", mode: 0o600 });
        held.push(p + ".lock");
      }
      for (const [p, old] of ops)
        if (!same(await read(p), old))
          throw Error("文件已变更或目标已存在，未覆盖");
      for (const op of ops) {
        if (same(op[1], op[2])) continue;
        await replace(...op);
        done.push(op);
      }
    } catch (e) {
      let failed = false;
      for (const [p, old, value] of done.reverse())
        try {
          await replace(p, value, old);
        } catch {
          failed = true;
        }
      if (failed) throw Error("回滚未完成，请核对原件和目标文件");
      throw e;
    } finally {
      for (const lock of held) await unlink(lock).catch(() => {});
    }
  }
  async function load({ role = "", name, version }, starData) {
    const marks = starData || (await stars());
    name = name ?? marks.map.get(role);
    if (!name) throw Error("该岗位没有标星主简历，请明确指定 name");
    if (!/\.json$/i.test(name)) name += ".json";
    const base = name.slice(0, -5);
    const [json, pdf] = await paths(role, base);
    const raw = await read(json);
    if (!raw || !(await readdir(dirname(json))).includes(basename(json)))
      throw Error("没有找到指定简历，请核对岗位和文件名");
    const bytes = await read(pdf);
    const rev = hash(Buffer.from(role + "/" + name), raw, bytes);
    if (version && version !== rev) throw Error("版本冲突，请重新读取");
    const x = JSON.parse(String(raw).replace(/^\uFEFF/, ""));
    if (x.documents && (x.documents.length !== 1 || x.documents[0].deleted))
      throw Error("仅支持单份有效简历");
    const item = x.documents?.[0] || { data: x };
    const data = validate(item.data);
    const summary = {
      role,
      name: basename(json),
      title: data.title,
      version: rev,
      starred: marks.map.get(role) === basename(json),
      hasPdf: !!bytes,
    };
    return {
      role,
      name: basename(json),
      summary,
      marks,
      json,
      pdf,
      raw,
      bytes,
      item,
      data,
    };
  }
  async function list(role) {
    const roles =
      role === undefined
        ? [
            "",
            ...(await readdir(join(root, "JSON"), { withFileTypes: true }))
              .filter(
                (d) =>
                  d.isDirectory() &&
                  d.name !== "历史归档" &&
                  !d.name.startsWith("."),
              )
              .map((d) => d.name),
          ]
        : [role];
    const marks = await stars(),
      items = [],
      groups = [];
    for (const job of roles) {
      const [folder] = await roleDirs(job);
      const group = [];
      for (const name of (await readdir(folder)).sort()) {
        if (
          !name.endsWith(".json") ||
          name.endsWith(".jianli.json") ||
          name.startsWith(".")
        )
          continue;
        try {
          group.push((await load({ role: job, name }, marks)).summary);
        } catch {
          group.push({ name, role: job, error: "无法读取" });
        }
      }
      items.push(...group);
      groups.push({
        role: job,
        count: group.length,
        starred: marks.map.get(job) ?? null,
        version: hash(Buffer.from(JSON.stringify(group))),
      });
    }
    return { items, groups };
  }
  async function save(data, { role = "", name }, old) {
    name = segment(name.replace(/\.json$/i, ""));
    const [json, pdf] = await paths(role, name);
    if (!old && ((await info(json)) || (await info(pdf))))
      throw Error("目标文件已存在");
    data = validate(data);
    const { bytes, ...report } = await render(data, true);
    const time = Date.now();
    const history = old
      ? [
          { time: old.item.time || time, data: old.data },
          ...(old.item.history || []),
        ].slice(0, 20)
      : [];
    const item = {
      ...old?.item,
      data,
      time,
      rev: (old?.item.rev || 0) + 1,
      history,
    };
    const raw = Buffer.from(
      JSON.stringify(
        { format: "jianli-paper", version: 2, documents: [item] },
        null,
        2,
      ),
    );
    await roleDirs(role, true);
    await commit(
      [
        [pdf, old?.bytes ?? null, bytes],
        [json, old?.raw ?? null, raw],
      ],
      [json],
    );
    return {
      ...(await load({ role, name: name + ".json" })).summary,
      ...report,
    };
  }
  async function move(doc, to, name, archive = false) {
    name = segment(name.replace(/\.json$/i, ""));
    const files = archive ? [] : await paths(to, name);
    if (archive) {
      const parent = join(root, "JSON", "历史归档");
      await dir(parent);
      const target = join(parent, randomUUID());
      await dir(target);
      files.push(join(target, doc.name), join(target, basename(doc.pdf)));
    } else await roleDirs(to, true);
    const [json, pdf] = files;
    const ops = [
      [json, null, doc.raw],
      [pdf, null, doc.bytes],
      [doc.json, doc.raw, null],
      [doc.pdf, doc.bytes, null],
    ];
    const marks = doc.marks;
    if (doc.summary.starred) {
      marks.map.delete(doc.role);
      if (!archive && !marks.map.has(to)) marks.map.set(to, basename(json));
    }
    ops.push(starChange(marks));
    await commit(ops, [doc.json, json]);
    return archive
      ? { archived: relative(root, json) }
      : (await load({ role: to, name: basename(json) })).summary;
  }
  async function changeStar(doc, enabled) {
    const marks = doc.marks;
    if (enabled) marks.map.set(doc.role, doc.name);
    else if (doc.summary.starred) marks.map.delete(doc.role);
    await commit([[doc.json, doc.raw, doc.raw], starChange(marks)], [doc.json]);
    return { ...doc.summary, starred: enabled };
  }
  async function job(role, newRole, version) {
    if (!role || newRole === "") throw Error("不能更名未分类目录");
    if (newRole === undefined) {
      const paths = await roleDirs(role);
      for (const p of paths) if (await info(p)) throw Error("岗位已存在");
      await roleDirs(role, true);
      return { role };
    }
    const { groups, items } = await list(role);
    if (version !== groups[0].version || items.some((i) => i.error))
      throw Error("岗位内容已变更或含异常简历");
    const src = await roleDirs(role),
      dst = await roleDirs(newRole);
    const marks = await stars();
    if (marks.map.has(newRole)) throw Error("目标岗位已有标星");
    for (const p of dst) if (await info(p)) throw Error("目标岗位已存在");
    for (const [i, p] of src.entries()) {
      if (!(await info(p))) continue;
      const expected = items
        .filter((d) => !i || d.hasPdf)
        .map((d) => (i ? d.name.slice(0, -5) + ".pdf" : d.name));
      if ((await readdir(p)).some((n) => !expected.includes(n)))
        throw Error("岗位目录含其他文件或正在写入");
    }
    await roleDirs(role, true);
    if (marks.map.has(role)) {
      marks.map.set(newRole, marks.map.get(role));
      marks.map.delete(role);
    }
    await rename(src[0], dst[0]);
    try {
      await rename(src[1], dst[1]);
      try {
        await commit([starChange(marks)]);
      } catch (e) {
        await rename(dst[1], src[1]);
        throw e;
      }
    } catch (e) {
      await rename(dst[0], src[0]);
      throw e;
    }
    return { role: newRole, count: items.length };
  }
  async function output(doc, kind, name) {
    const parent = join(root, "导出");
    await dir(parent);
    const dest = join(parent, segment(name) + "." + kind);
    const bytes =
      kind === "pdf"
        ? (await render(doc.data, true)).bytes
        : Buffer.from(
            JSON.stringify(
              {
                format: "jianli-paper",
                version: 2,
                documents: [{ data: doc.data, history: [] }],
              },
              null,
              2,
            ),
          );
    await commit([[dest, null, bytes]]);
    return { path: relative(root, dest), bytes: bytes.length };
  }
  async function image(path) {
    const parts = path.split(/[\\/]/);
    parts.forEach((p) => segment(p));
    const bytes = await read(join(root, ...parts));
    if (!bytes || bytes.length > 4400000) throw Error("找不到图片或文件过大");
    const type =
      bytes.subarray(0, 8).toString("hex") === "89504e470d0a1a0a"
        ? "png"
        : bytes[0] === 255 && bytes[1] === 216
          ? "jpeg"
          : bytes.toString("ascii", 0, 4) === "RIFF" &&
              bytes.toString("ascii", 8, 12) === "WEBP"
            ? "webp"
            : null;
    if (!type) throw Error("仅支持 PNG、JPEG、WebP");
    return "data:image/" + type + ";base64," + bytes.toString("base64");
  }
  return { load, list, save, move, changeStar, job, output, image };
}
