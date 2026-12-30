import { rememberOpen } from "./resume-files.js";
import { validatedLayout } from "./typography.js";
import { demo, style, section } from "./sample.js";
export const blank = () => ({
  title: "我的简历",
  person: { name: "姓名", info: "", photo: "", school: "" },
  style,
  sections: ["edu", "work", "project", "skills"].map((t, i) =>
    section(["教育经历", "实习经历", "项目经历", "专业技能"][i], t),
  ),
});
const id = () =>
  crypto.randomUUID?.() ||
  Array.from(crypto.getRandomValues(new Uint32Array(4))).join("-");
const storeName = "resumes";
let db, active;
const make = (data, deleted = false) => ({
  id: id(),
  rev: 1,
  time: Date.now(),
  deleted,
  data,
  history: [],
});
function tx(run) {
  return new Promise((resolve, reject) => {
    const t = db.transaction(storeName, "readwrite");
    let result;
    const done = (x) => {
      result = x;
    };
    t.oncomplete = () => resolve(result);
    t.onabort = () => reject(t.error || new Error("写入失败"));
    run(t.objectStore(storeName), done);
  });
}
function focus(record) {
  active = record;
  rememberOpen(record);
  try {
    sessionStorage.setItem("jianli-tab", record.id);
    localStorage.setItem("jianli-current", record.id);
  } catch {}
  return record;
}
export async function boot() {
  db = await new Promise((resolve, reject) => {
    const r = indexedDB.open("jianli-library", 1);
    r.onupgradeneeded = () =>
      r.result.createObjectStore(storeName, { keyPath: "id" });
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
  let current, legacy;
  try {
    current =
      sessionStorage.getItem("jianli-tab") ||
      localStorage.getItem("jianli-current");
    legacy = localStorage.getItem("jianli-paper-v1");
  } catch {}
  let old = demo;
  if (legacy)
    try {
      old = validate(JSON.parse(legacy));
    } catch {
      alert("旧简历无法自动读取，原数据已保留。");
    }
  return focus(
    await tx((s, done) => {
      const r = s.getAll();
      r.onsuccess = () => {
        const live = r.result
          .filter((x) => !x.deleted)
          .sort((a, b) => b.time - a.time);
        let x = live.find((x) => x.id === current) || live[0];
        if (!x) {
          x = make(r.result.length ? blank() : old);
          s.add(x);
        }
        done(x);
      };
    }),
  );
}
export const current = () => active;
export async function list() {
  return tx((s, done) => {
    let r = s.getAll();
    r.onsuccess = () => done(r.result.sort((a, b) => b.time - a.time));
  });
}
export async function openDoc(docId, canOpen = () => true) {
  const doc = (await list()).find((x) => x.id === docId && !x.deleted);
  if (!doc) throw Error("简历已被移至回收站，请重新打开简历库。");
  return canOpen() ? focus(doc) : null;
}
export async function addDocs(records) {
  if (!records.length) throw Error("没有可导入的简历");
  const first = await tx((s, done) => {
    for (const x of records) s.add(x);
    done(records.find((x) => !x.deleted));
  });
  return first ? focus(first) : active;
}
export const create = (data, jobFolder = "") =>
  addDocs([{ ...make(data), jobFolder }]);
export async function addSnapshot(snapshot, data) {
  const record = {
    ...make(validate(data)),
    id: "snapshot-" + snapshot.id,
    time: snapshot.time,
    snapshot: snapshot.version,
    source: snapshot.source,
    history: (Array.isArray(snapshot.history) ? snapshot.history : [])
      .slice(0, 20)
      .flatMap((h) => {
        try {
          return [
            { time: Number(h.time) || Date.now(), data: validate(h.data) },
          ];
        } catch {
          return [];
        }
      }),
  };
  return tx((store, done) => {
    const request = store.getKey(record.id);
    request.onsuccess = () => {
      if (request.result !== undefined) return done(null);
      store.add(record);
      done(record);
    };
  });
}
export async function rename(doc, title) {
  const next = await tx((s, done) => {
    const r = s.get(doc.id);
    r.onsuccess = () => {
      const x = r.result;
      if (x?.rev !== doc.rev) {
        s.transaction.abort();
        return;
      }
      const changed = {
        ...x,
        rev: x.rev + 1,
        time: Date.now(),
        data: { ...x.data, title },
      };
      s.put(changed);
      done(changed);
    };
  });
  return focus(next);
}
export async function recycle(doc, mode) {
  await tx((s, done) => {
    const r = s.get(doc.id);
    r.onsuccess = () => {
      const x = r.result;
      if (!x || x.rev !== doc.rev) {
        s.transaction.abort();
        return;
      }
      if (mode === "purge" && x.deleted) s.delete(x.id);
      else s.put({ ...x, deleted: mode === "trash", rev: x.rev + 1 });
      done(true);
    };
  });
  if (doc.id === active.id) {
    const other = (await list()).find((x) => !x.deleted);
    return other ? focus(other) : create(blank());
  }
  return active;
}
// Compare revisions and write inside the same transaction, including across tabs.
export async function persist(data, merge = false) {
  const prev = active;
  const result = await tx((s, done) => {
    let req = s.get(prev.id);
    req.onsuccess = () => {
      const x = req.result;
      if (!x || x.deleted || x.rev !== prev.rev) {
        const copy = make({
          ...data,
          title: (data.title || "简历") + " · 冲突副本",
        });
        s.add(copy);
        done({ copy: true, doc: copy });
        return;
      }
      if (x.snapshot) {
        const draft = make(data);
        draft.sourceId = x.id;
        draft.source = x.source;
        draft.history = [{ time: x.time, data: x.data }, ...x.history].slice(
          0,
          20,
        );
        s.add(draft);
        done({ doc: draft, forked: true });
        return;
      }
      const history =
        merge && x.history.length
          ? x.history
          : [{ time: x.time, data: x.data }, ...x.history].slice(0, 20);
      const doc = { ...x, data, history, time: Date.now(), rev: x.rev + 1 };
      s.put(doc);
      done({ doc });
    };
  });
  focus(result.doc);
  return result;
}
const color = /^#[\da-f]{6}$/i;
export function validate(x) {
  const fail = () => {
    throw Error("简历格式无效，请使用简页导出的 JSON 文件");
  };
  const str = (v) => {
    if (typeof v !== "string" || v.length > 100000) fail();
    return v;
  };
  const image = (v) => {
    if (!v) return "";
    if (
      typeof v !== "string" ||
      v.length > 6000000 ||
      !(
        v === "demo.jpg" ||
        /^data:image\/(jpeg|png|webp);base64,[\w+/]+=*$/.test(v)
      )
    )
      fail();
    return v;
  };
  const { person: p, style: s, sections } = x;
  if (
    !p ||
    !s ||
    !Array.isArray(sections) ||
    sections.length > 100 ||
    !color.test(s.color)
  )
    fail();
  const ranges = {
    pad: [18, 60],
    gap: [4, 30],
    size: [11, 18],
    line: [1.15, 2],
    nameSize: [21, 40],
    heading: [14, 24],
  };
  for (const [key, [min, max]] of Object.entries(ranges))
    if (!Number.isFinite(s[key]) || s[key] < min || s[key] > max) fail();
  const person = {
    name: str(p.name),
    info: str(p.info),
    school: str(p.school),
    photo: image(p.photo),
    wordmark: image(p.wordmark),
    mode: ["auto", "crest", "hide"].includes(p.mode) ? p.mode : "auto",
    position: ["left", "right"].includes(p.position) ? p.position : "right",
    scale: Number.isFinite(p.scale)
      ? Math.min(135, Math.max(60, p.scale))
      : 100,
  };
  const result = {
    title: str(x.title),
    person,
    style: {
      ...validatedLayout(s),
      theme: s.theme == null ? s.theme : str(s.theme),
    },
    sections: sections.map((a) => {
      if (
        !Array.isArray(a.items) ||
        a.items.length > 200 ||
        ![
          "edu",
          "skills",
          "project",
          "custom",
          "campus",
          "work",
          "award",
          "text",
        ].includes(a.type)
      )
        fail();
      return {
        ...section(
          str(a.title),
          str(a.type),
          a.items.map((r) => {
            const row = {};
            for (const k of ["title", "date", "sub", "city", "body"])
              row[k] = str(r[k]);
            if (r.tags) {
              if (!Array.isArray(r.tags)) fail();
              row.tags = r.tags.map(str);
            }
            return row;
          }),
        ),
        hidden: !!a.hidden,
      };
    }),
  };
  if (x.beforeFit)
    result.beforeFit = validate({
      ...x,
      sections: [],
      style: x.beforeFit,
      beforeFit: null,
    }).style;
  for (const k of ["pattern", "company", "role", "degree"])
    if (x[k]) result[k] = str(x[k]);
  return result;
}
export async function importFile(file) {
  if (file.size > 100 * 1024 * 1024)
    throw Error("备份文件超过 100 MB，请分批导入");
  const parsed = JSON.parse(await file.text());
  const entries = parsed.documents ?? [{ data: parsed }];
  if (!Array.isArray(entries) || entries.length > 300)
    throw Error("无效的备份");
  const docs = entries.map((x) => ({
    ...make(validate(x.data), !!x.deleted),
    history: (x.history || []).slice(0, 20).map((h) => ({
      time: Number(h.time) || Date.now(),
      data: validate(h.data),
    })),
  }));
  const sources = new Set(
    docs
      .flatMap((d) => [d.data, ...d.history.map((h) => h.data)])
      .flatMap((x) => [x.person.photo, x.person.wordmark]),
  );
  for (const src of sources) {
    if (!src || src === "demo.jpg") continue;
    const img = new Image();
    img.src = src;
    try {
      await img.decode();
    } catch {
      throw Error("备份内图片损坏，未导入");
    }
  }
  return addDocs(docs);
}
export function backup(documents, filename) {
  const blob = new Blob(
    [JSON.stringify({ format: "jianli-paper", version: 2, documents })],
    { type: "application/json" },
  );
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename + ".json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 15000);
}
export function filename(d) {
  const p = d.person;
  const fields = {
    姓名: p.name,
    公司: d.company,
    岗位: d.role || p.info.match(/求职意向[：:]\s*([^\n|]+)/)?.[1],
    学校: p.school,
    学历: d.degree,
    简历名: d.title,
  };
  const value = (d.pattern || "{简历名}")
    .replace(/\{([^{}]+)\}/g, (_, key) =>
      Object.hasOwn(fields, key) ? fields[key] || "" : "",
    )
    .replace(/-{2,}/g, "-")
    .replace(/^-|-$/g, "")
    .trim();
  return (
    ((value || p.name || "个人简历")
      .replace(/\.pdf$/i, "")
      .replace(/[<>:"/\\|?*\x00-\x1f]/g, "_")
      .slice(0, 130) || "个人简历") + ".pdf"
  );
}
