import { applyPreset, dimensions } from "./typography.js";
import { validate } from "./library.js";
import { byName } from "./themes.js";

const field =
  /^(?:title|company|role|degree|pattern|person\.(?:name|info|school|mode|scale|position)|style\.(?:theme|color|size|heading|gap|pad|line|nameSize|preset|font|photoPosition)|sections(?:\.(?:0|[1-9]\d?)\.(?:title|hidden|items(?:\.(?:0|[1-9]\d{0,2})\.(?:title|sub|date|city|body|tags))?))?)$/;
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
  if (Object.hasOwn(changes, "style.preset"))
    next.style = applyPreset(data.style, changes["style.preset"]);
  for (const [key, value] of Object.entries(changes)) {
    if (
      (!field.test(key) &&
        !(
          key.startsWith("style.") && Object.hasOwn(dimensions, key.slice(6))
        )) ||
      keys.some((k) => key.startsWith(k + "."))
    )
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
