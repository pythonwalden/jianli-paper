import schools from "./schools.json" with { type: "json" };
import schoolColors from "./school-colors.json" with { type: "json" };
import companies from "./companies.json" with { type: "json" };

export const universities = Object.entries(schools).map(
  ([name, { id, abbr, tags }]) => {
    const code =
      name === "中国矿业大学（北京）"
        ? "cumtb"
        : name === "华北电力大学（保定）"
          ? "ncepubaoding"
          : id;
    return {
      name,
      color: schoolColors[code],
      aliases: [abbr, id, code, ...tags, id === "tsinghua" ? "thu" : ""].join(
        " ",
      ),
      badge: id,
      group: "高校",
    };
  },
);
export const brands = Object.entries(companies).flatMap(([group, items]) =>
  items.map(([name, color, aliases]) => ({ name, color, aliases, group })),
);
export const catalog = [...universities, ...brands];
export const byName = new Map(catalog.map((item) => [item.name, item]));
export function resolveTheme(st) {
  if (st.theme === undefined && st.color === "#005375")
    return byName.get("哈尔滨工业大学");
  return byName.get(st.theme);
}
const rgb = (hex) =>
  hex
    .slice(1)
    .match(/../g)
    .map((x) => parseInt(x, 16));
const hex = (values) =>
  "#" + values.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
export function luminance(c) {
  return rgb(c).reduce(
    (sum, x, i) =>
      sum +
      [0.2126, 0.7152, 0.0722][i] *
        (x <= 10 ? x / 3294.6 : ((x / 255 + 0.055) / 1.055) ** 2.4),
    0,
  );
}
// Use secondary inks to distinguish similar emblems and multicolour brands.
const inks = {
  西北工业大学: "#143e78",
  大连海事大学: "#073456",
  南昌大学: "#264573",
  一汽集团: "#073b8d",
  长鑫存储: "#034875",
  电子科技大学: "#14356a",
  TCL: "#a81218",
  广西大学: "#8e1a2a",
  浪潮: "#16436d",
  海康威视: "#41454a",
  比亚迪: "#a21c32",
  隆基绿能: "#8e1726",
  中国石油: "#852b17",
  用友: "#9d183a",
  中国联通: "#b5121b",
  新华三: "#303b48",
  同花顺: "#871619",
  任天堂: "#a4000d",
  阿里云: "#322d2a",
  育碧: "#363557",
  蚂蚁集团: "#124898",
  鹰角网络: "#464539",
  深信服: "#125483",
  上汽集团: "#133e76",
  中软国际: "#214b81",
  金蝶: "#174576",
  东方财富: "#853b08",
  东软: "#224673",
  "Epic Games": "#373941",
  工商银行: "#9d0920",
  建设银行: "#004074",
  亚马逊: "#232f3e",
  谷歌: "#174ea6",
  微软: "#17496a",
  英伟达: "#395900",
  百度: "#1e268a",
};
export function palette({ name, color }) {
  const base = rgb(color);
  const tint = (weight) => hex(base.map((x) => 255 - (255 - x) * weight));
  const tag = tint(0.12);
  let ink = inks[name] ?? color;
  const inkBase = rgb(ink);
  for (
    let k = 0.96;
    (luminance(tag) + 0.05) / (luminance(ink) + 0.05) < 4.5;
    k -= 0.04
  )
    ink = hex(inkBase.map((x) => x * k));
  return { ink, tag, band: tint(0.075), accent: color };
}
