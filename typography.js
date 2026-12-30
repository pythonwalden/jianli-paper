// Missing preset is the historical layout. Do not fill these values on import.
export const presets = {
  academic: {
    font: "serif",
    size: 12,
    heading: 14,
    nameSize: 21,
    titleSize: 12.5,
    dateSize: 12,
    line: 1.5,
    itemGap: 5,
    entryGap: 8,
    gap: 17,
    pad: 30,
    photoWidth: 84,
    photoPosition: "left",
    headerGap: 18,
  },
  classic: {
    font: "serif",
    size: 13.5,
    heading: 16,
    nameSize: 26,
    titleSize: 14.5,
    dateSize: 13,
    line: 1.5,
    itemGap: 4,
    entryGap: 9,
    gap: 16,
    pad: 34,
    photoWidth: 88,
    photoPosition: "left",
    headerGap: 18,
  },
  modern: {
    font: "sans",
    size: 14,
    heading: 17,
    nameSize: 28,
    titleSize: 15,
    dateSize: 13,
    line: 1.55,
    itemGap: 3,
    entryGap: 10,
    gap: 18,
    pad: 36,
    photoWidth: 88,
    photoPosition: "left",
    headerGap: 18,
  },
};
export const labels = {
  academic: "学术宋体",
  classic: "经典求职",
  modern: "现代简约",
};
export const dimensions = {
  titleSize: ["经历标题", 11, 22, 0.5],
  dateSize: ["日期", 10, 18, 0.5],
  itemGap: ["段落间距", 0, 14, 1],
  entryGap: ["经历之间", 0, 24, 1],
  photoWidth: ["照片宽度", 56, 120, 2],
  headerGap: ["个人信息横向间距", 6, 32, 1],
};
export function applyPreset(current, preset) {
  if (!Object.hasOwn(presets, preset)) throw Error("无效的排版预设");
  return { ...current, preset, ...presets[preset] };
}
export function validatedLayout(s) {
  const keys = [...Object.keys(dimensions), "font", "photoPosition"];
  if (s.preset === undefined) {
    if (keys.some((k) => Object.hasOwn(s, k))) throw Error("请先选择排版预设");
    return s;
  }
  if (typeof s.preset !== "string" || !Object.hasOwn(presets, s.preset))
    throw Error("无效的排版预设");
  const result = { ...presets[s.preset], ...s };
  for (const [key, [label, min, max]] of Object.entries(dimensions)) {
    const v = result[key];
    if (!Number.isFinite(v) || v < min || v > max) throw Error(label + "无效");
  }
  if (
    !["serif", "sans"].includes(result.font) ||
    !["left", "right"].includes(result.photoPosition)
  )
    throw Error("无效的字体或照片位置");
  return result;
}
