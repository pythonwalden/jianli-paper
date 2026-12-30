import { experienceDate } from "./experience-date.js";
import React from "react";
import { CheckCircle2, ChevronRight, AlertCircle } from "lucide-react";
import { Modal } from "./Documents.jsx";
import { missing, safeLink } from "./text";
import { demo } from "./sample";
export function audit(data, count) {
  const issues = [];
  const add = (title, index, detail) => issues.push({ title, index, detail });
  const { person: p, sections } = data;
  const info = p.info;
  if (!p.name.trim() || p.name === "姓名")
    add("请填写姓名", -1, "便于招聘方识别简历");
  if (
    p.name === demo.person.name ||
    p.photo === "demo.jpg" ||
    /lin@example.com|138 0000 0000|github.com\/example/.test(info)
  )
    add("基本信息含示例内容", -1, "请检查姓名、照片、电话和主页");
  if (!/[\w.+-]+@[\w.-]+\.[a-z]{2,}/i.test(info))
    add("邮箱缺失或格式异常", -1, "建议保留一个常用邮箱");
  if (!/(?:^|\D)1[3-9]\d{9}(?!\d)/.test(info.replace(/[ -]/g, "")))
    add("请检查联系电话", -1, "未识别到中国大陆手机号，其他地区号码可忽略");
  const formats = new Set();
  const starts = [];
  function inspect(text, index) {
    const odd = missing(text, data.style.font);
    if (odd.length)
      add(
        "特殊字符需复核",
        index,
        odd.slice(0, 12).join(" ") + " 将使用系统字形，可能无法复制或显示",
      );
    const links =
      text.match(/(?:https?:\/\/|www\.)[^\s|，。\]]*|\[link=[^\]]*\]/g) || [];
    for (const link of links)
      if (!safeLink(link.replace(/^\[link=|\]$/g, "")))
        add("网址格式异常", index, link);
  }
  inspect(p.name + " " + info, -1);
  sections.forEach((s, i) => {
    if (s.hidden) return;
    const title = s.title || "未命名模块";
    if (
      !s.title.trim() ||
      !s.items.some((r) => [r.title, r.sub, r.body].some((v) => v.trim()))
    )
      add(title + " 内容不完整", i, "补充内容或隐藏此模块");
    const original = demo.sections.find((t) => t.type === s.type);
    if (
      original &&
      s.items.some((r) =>
        original.items.some(
          (o) =>
            (r.body && r.body === o.body) ||
            (r.title && r.title === o.title && r.date === o.date),
        ),
      )
    )
      add(title + " 可能含示例内容", i, "建议核对后再投递");
    inspect(
      [
        title,
        ...s.items.flatMap((r) => [r.title, r.date, r.sub, r.city, r.body]),
      ].join(" "),
      i,
    );
    let previous = Infinity;
    for (const r of s.items) {
      const dates = [
        ...experienceDate(s.type, r.date).matchAll(
          /((?:19|20)\d{2})([年.\/-])(\d{1,2})/g,
        ),
      ];
      if (!dates.length && r.date.trim() && !/^\d{4}$/.test(r.date))
        add(title + " 日期格式待确认", i, r.date);
      const numbers = dates.map((m) => {
        if (!["work", "project"].includes(s.type)) formats.add(m[2]);
        return Number(m[1]) * 12 + Number(m[3]);
      });
      if (dates.some((d) => +d[3] < 1 || +d[3] > 12) || numbers[0] > numbers[1])
        add(title + " 日期范围异常", i, r.date);
      if (s.type === "work" && numbers[0] > previous)
        add("工作经历顺序", i, "建议最近的经历放在前面");
      if (numbers.length) {
        previous = numbers[0];
        starts.push(i);
      }
    }
  });
  if (formats.size > 1)
    add("日期格式不统一", starts[0], "建议同类日期使用统一格式");
  if (count > 1)
    add("简历共 " + count + " 页", null, "如希望控制在一页，可尝试一页优化");
  return issues;
}
export function Audit({ data, count, close, start, fit }) {
  const issues = audit(data, count);
  return (
    <Modal title="简历检查" close={close}>
      <div className="fields audit">
        <p>共 {issues.length} 条提醒 · 点击对应条目修改</p>
        {issues.map(({ title, detail, index }, i) => (
          <button
            key={i}
            onClick={() => {
              close();
              index === null ? fit() : start(index);
            }}
          >
            <AlertCircle />
            <span>
              <b>{title}</b>
              <small>{detail}</small>
            </span>
            <i />
            <ChevronRight />
          </button>
        ))}
        {!issues.length && (
          <p>
            <CheckCircle2 /> 未发现常见问题
          </p>
        )}
        <small>
          仅在本机检查格式和示例内容。网址不联网探测，联系方式与实际经历请自行核对。
        </small>
      </div>
    </Modal>
  );
}
// Find the first compact layout that fits, without mutating the actual resume.
export function optimize(st) {
  const el = document.querySelector(".measure"),
    copy = el.cloneNode(true);
  el.after(copy);
  try {
    const options = [];
    const floor = (v, min) => Math.min(v, min);
    const at = (a, b, t) => Math.round((a + (b - a) * t) * 100) / 100;
    for (let i = 0; i <= 12; i++) {
      const t = Math.min(1, i / 5),
        u = Math.max(0, Math.min(1, (i - 5) / 4)),
        v = Math.max(0, (i - 9) / 3);
      options.push({
        ...st,
        ...(st.preset
          ? {
              itemGap: Math.round(at(st.itemGap, 0, t)),
              entryGap: Math.round(at(st.entryGap, floor(st.entryGap, 3), t)),
            }
          : {}),
        gap: Math.round(at(st.gap, floor(st.gap, 6), t)),
        pad: Math.round(at(st.pad, floor(st.pad, 20), t)),
        line: at(st.line, floor(st.line, 1.3), u),
        size: Math.round(at(st.size, floor(st.size, 12), v) * 2) / 2,
      });
    }
    function fits(n) {
      const x = options[n];
      copy.style.setProperty("--pad", x.pad + "px");
      copy.style.setProperty("--gap", x.gap + "px");
      if (st.preset) {
        copy.style.setProperty("--item-gap", x.itemGap + "px");
        copy.style.setProperty("--entry-gap", x.entryGap + "px");
      }
      copy.style.fontSize = x.size + "px";
      copy.style.lineHeight = x.line;
      return copy.getBoundingClientRect().height <= 1123 - 2 * x.pad - 1;
    }
    let lo = 0,
      hi = options.length - 1;
    if (!fits(hi)) return null;
    while (lo < hi) {
      const m = Math.floor((lo + hi) / 2);
      if (fits(m)) hi = m;
      else lo = m + 1;
    }
    return options[lo];
  } finally {
    copy.remove();
  }
}
