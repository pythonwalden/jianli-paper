import { validate } from "./library.js";
import { byName } from "./themes.js";

const field =
  /^(?:title|company|role|degree|pattern|person\.(?:name|info|school|mode|scale|position)|style\.(?:theme|color|size|heading|gap|pad|line|nameSize)|sections(?:\.(?:0|[1-9]\d?)\.(?:title|hidden|items(?:\.(?:0|[1-9]\d{0,2})\.(?:title|sub|date|city|body|tags))?))?)$/;
export function applyChanges(data, changes) {
  if (
    !changes ||
    typeof changes !== "object" ||
    Array.isArray(changes) ||
    !Object.keys(changes).length
  )
    throw Error("请提供非空字段映射");
  const next = structuredClone(data);
  const keys = Object.keys(changes);
  if (keys.includes("style.color") && keys.includes("style.theme"))
    throw Error("主题和自定义颜色只能选择一个");
  for (const [key, value] of Object.entries(changes)) {
    if (!field.test(key) || keys.some((k) => key.startsWith(k + ".")))
      throw Error("无效或重叠字段 " + key);
    const path = key.split("."),
      last = path.pop();
    let target = next;
    for (const part of path) {
      if (!target || !Object.hasOwn(target, part))
        throw Error("不存在的模块或条目 " + key);
      target = target[part];
    }
    if (last === "hidden" && typeof value !== "boolean")
      throw Error("hidden 应为布尔值");
    if (["tags", "items", "sections"].includes(last) && !Array.isArray(value))
      throw Error("字段需要数组 " + key);
    if (key === "style.color") next.style.theme = null;
    if (key === "style.theme") {
      const theme = byName.get(value);
      if (!theme) throw Error("未找到配色 " + value);
      next.style.color = theme.color;
    }
    if (key === "person.school" && value !== data.person.school)
      next.person.wordmark = "";
    if (key.startsWith("style.")) delete next.beforeFit;
    target[last] = value;
  }
  const checked = validate(next);
  for (const key of keys) {
    if (
      [
        "person.mode",
        "person.position",
        "person.scale",
        "company",
        "role",
        "degree",
        "pattern",
      ].includes(key)
    ) {
      const v = key.split(".").reduce((a, k) => a[k], checked);
      if ((v ?? "") !== changes[key]) throw Error("无效的值 " + key);
    }
  }
  return checked;
}
async function read(dir, name) {
  const f = await (await dir.getFileHandle(name)).getFile();
  if (f.size > 4 * 1024 * 1024) throw Error("命令过大");
  return JSON.parse(await f.text());
}
async function write(dir, name, value) {
  const dest = await dir.getFileHandle(name, { create: true });
  const stream = await dest.createWritable();
  try {
    await stream.write(JSON.stringify(value));
    await stream.close();
  } catch (e) {
    await stream.abort().catch(() => {});
    throw e;
  }
}
export async function pair() {
  if (!window.showDirectoryPicker) throw Error("请使用桌面版 Chrome 或 Edge");
  const dir = await window.showDirectoryPicker({
    mode: "readwrite",
    id: "jianli-cli",
  });
  if (
    (await read(dir, "jianli.json").catch(() => null))?.format !==
    "jianli-cli-1"
  )
    throw Error("请选择 node cli.mjs init 创建的专用目录");
  const session = crypto.randomUUID();
  await write(dir, "session.json", { session });
  return { dir, session };
}
export function listen({ dir, session }, handle, lost) {
  let timer,
    stopped = false,
    last;
  async function poll() {
    try {
      if ((await read(dir, "session.json")).session !== session)
        throw Error("此目录已被其他窗口连接");
      const r = await read(dir, "request.json").catch((e) => {
        if (e.name !== "NotFoundError") throw e;
      });
      if (
        !r ||
        r.id === last ||
        r.session !== session ||
        !(r.expires > Date.now()) ||
        typeof r.id !== "string" ||
        !/^[0-9a-f-]{36}$/.test(r.id) ||
        stopped
      )
        return;
      last = r.id;
      let result;
      try {
        result = await handle(r, dir);
      } catch (e) {
        result = { error: e.message || "命令执行失败" };
      }
      await write(dir, r.id + ".json", result);
    } catch (e) {
      if (!stopped) {
        stopped = true;
        lost(e);
      }
      return;
    } finally {
      if (!stopped) timer = setTimeout(poll, 500);
    }
  }
  poll();
  return () => {
    stopped = true;
    clearTimeout(timer);
    read(dir, "session.json")
      .then((x) => x.session === session && dir.removeEntry("session.json"))
      .catch(() => {});
  };
}
