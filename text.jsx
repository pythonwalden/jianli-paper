import React, { useRef } from "react";
import {
  Bold,
  Italic,
  Underline,
  Link2,
  List,
  RemoveFormatting,
} from "lucide-react";
import ranges from "./glyphs.json" with { type: "json" };
import serifRanges from "./serif-glyphs.json" with { type: "json" };
function coverage(ranges) {
  const present = new Uint8Array(65536);
  for (const [a, b] of ranges) present.fill(1, a, b + 1);
  return present;
}
const sets = { sans: coverage(ranges), serif: coverage(serifRanges) };
export const supported = (c, font = "sans") => !!sets[font][c.codePointAt(0)];
export function missing(s, font) {
  return [...new Set([...s].filter((c) => c.trim() && !supported(c, font)))];
}
export function safeLink(raw) {
  try {
    const href = /^[^\s@:]+@[^\s@]+\.[^\s@]+$/.test(raw)
      ? "mailto:" + raw
      : /^[a-z]+:/i.test(raw)
        ? raw
        : "https://" + raw;
    if (/[\s<>\[\]]/.test(href)) return "";
    const url = new URL(href);
    if (url.protocol === "mailto:")
      return /^mailto:[^@]+@[^@]+\.[^@]+$/.test(href) ? href : "";
    return ["https:", "http:"].includes(url.protocol) &&
      url.hostname.includes(".")
      ? url.href
      : "";
  } catch {
    return "";
  }
}
const links =
  /(?:https?:\/\/|www\.)[a-z0-9_~%+#@.?=&:/-]+|[\w.+-]+@[\w.-]+\.[a-z]{2,}|\b(?:[a-z\d-]+\.)+(?:com|cn|org|io|net|dev|ai|edu|me|app|tech)\b[\w~%+#@.?=&:/-]*/gi;
function linked(text, key, style, href) {
  const wrap = (s, url, k) =>
    url ? (
      <a
        key={k}
        style={style}
        href={url}
        target="_blank"
        rel="noreferrer"
        onClick={(e) => {
          if (e.currentTarget.closest("section")?.querySelector(".edit"))
            e.preventDefault();
        }}
      >
        {s}
      </a>
    ) : (
      <span key={k} style={style}>
        {s}
      </span>
    );
  if (href) return wrap(text, href, key);
  let parts = [],
    end = 0;
  for (const m of text.matchAll(links)) {
    const val = m[0].replace(/[.,;:]+$/, "");
    if (m.index > end)
      parts.push(wrap(text.slice(end, m.index), null, key + "a" + end));
    parts.push(wrap(val, safeLink(val), key + "b" + end));
    end = m.index + val.length;
  }
  if (end < text.length)
    parts.push(wrap(text.slice(end), null, key + "c" + end));
  return parts;
}
const tokens =
  /\*\*|\[(?:\/?(?:i|u|b)|color=#[\da-fA-F]{6}|\/color|link=[^\]\n]{1,1500}|\/link)\]/g;
export function ResumeLine({ line, className = "" }) {
  const bullet = line.startsWith("- ");
  return (
    <div className={bullet ? className + " bullet" : className}>
      {bullet && <span className="bullet-dot" aria-hidden="true" />}
      <Rich text={(bullet ? line.slice(2) : line) || " "} />
    </div>
  );
}
export function Rich({ text, projectLabel = false }) {
  const state = {},
    out = [];
  let pos = 0;
  function emit(s) {
    if (!s) return;
    // Only replace spaced separators in visible text, never link targets or names.
    if (projectLabel) s = s.replace(/[^\S\r\n]+·[^\S\r\n]+/g, "｜");
    const style = {
      fontWeight: state.b ? "bold" : undefined,
      fontStyle: state.i ? "italic" : undefined,
      textDecoration: state.u ? "underline" : undefined,
      color: state.color,
    };
    out.push(linked(s, String(pos), style, state.link));
  }
  for (const m of text.matchAll(tokens)) {
    emit(text.slice(pos, m.index));
    const t = m[0];
    if (t === "**") {
      if (!state.b && !text.slice(m.index + 2).includes("**")) emit(t);
      else state.b = !state.b;
    } else {
      const [k, ...rest] = t.slice(1, -1).split("=");
      if (k.startsWith("/")) delete state[k.slice(1)];
      else
        state[k] =
          k === "link"
            ? safeLink(rest.join("="))
            : k === "color"
              ? rest[0]
              : true;
    }
    pos = m.index + t.length;
  }
  emit(text.slice(pos));
  return <>{out}</>;
}
export function FormatField({ value, onChange, rows }) {
  const ref = useRef();
  function apply(k, v) {
    const e = ref.current;
    let a = e.selectionStart,
      b = e.selectionEnd;
    if (k === "list") {
      a = value.lastIndexOf("\n", a - 1) + 1;
      const j = value.indexOf("\n", Math.max(a, b - 1));
      b = j < 0 ? value.length : j;
    }
    if (a === b && k !== "list") {
      alert("请先选择要设置格式的文字");
      e.focus();
      return;
    }
    const selected = value.slice(a, b);
    let left = "",
      right = "";
    if (k === "link") {
      const raw = prompt("请输入网址或邮箱", safeLink(selected) || "https://");
      if (raw === null) return;
      v = safeLink(raw.trim());
      if (!v) {
        alert("请填写完整网址或邮箱");
        return;
      }
    }
    if (k === "clear") {
      const tags = /^(?:\*\*|\[\/(i|u|b|color|link)\])/;
      while (true) {
        const start = value
          .slice(0, a)
          .match(/(?:\*\*|\[(?:i|u|b|color=#[\da-f]{6}|link=[^\]]+)\])$/i);
        const end = value.slice(b).match(tags);
        if (
          !start ||
          !end ||
          !(start[0] === "**"
            ? end[0] === "**"
            : start[0].startsWith("[" + end[1]))
        )
          break;
        a -= start[0].length;
        b += end[0].length;
      }
    } else if (k !== "list") {
      left = "[" + k + (v ? "=" + v : "") + "]";
      right = "[/" + k + "]";
    }
    const all = selected.split("\n").every((l) => l.startsWith("- "));
    const next = selected
      .split("\n")
      .map((l) =>
        k === "list"
          ? all
            ? l.slice(2)
            : "- " + l
          : k === "clear"
            ? l.replace(tokens, "").replace(/^- /, "")
            : l
              ? left + l + right
              : "",
      )
      .join("\n");
    onChange(value.slice(0, a) + next + value.slice(b));
    requestAnimationFrame(() => {
      e.focus();
      e.setSelectionRange(a + left.length, a + next.length - right.length);
    });
  }
  return (
    <div className="rich-field">
      详细内容
      <div className="format">
        {[
          [Bold, "加粗", "b"],
          [Italic, "斜体", "i"],
          [Underline, "下划线", "u"],
          [Link2, "插入链接", "link"],
          [List, "项目符号", "list"],
          [RemoveFormatting, "清除格式", "clear"],
        ].map(([Icon, title, k]) => (
          <button
            key={k}
            title={title}
            aria-label={title}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => apply(k)}
          >
            <Icon />
          </button>
        ))}
        <input
          type="color"
          aria-label="文字颜色"
          title="文字颜色"
          defaultValue="#005375"
          onChange={(e) => apply("color", e.target.value)}
        />
      </div>
      <textarea
        aria-label="详细内容"
        rows={rows}
        ref={ref}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      {value && (
        <div className="rich-view">
          {value.split("\n").map((line, i) => (
            <ResumeLine key={i} line={line} />
          ))}
        </div>
      )}
    </div>
  );
}
