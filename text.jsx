import React from "react";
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
export function ResumeLine({ item, paragraph, line, className = "" }) {
  const bullet = line.startsWith("- ");
  return (
    <div
      data-item={item}
      data-paragraph={paragraph}
      className={bullet ? className + " bullet" : className}
    >
      {bullet && <span className="bullet-dot" aria-hidden="true" />}
      <Rich text={(bullet ? line.slice(2) : line) || " "} />
    </div>
  );
}
export function readInline(text, emit) {
  const state = {};
  let pos = 0;
  function run(s) {
    if (s) emit(s, state, pos);
  }
  for (const m of text.matchAll(tokens)) {
    run(text.slice(pos, m.index));
    const t = m[0];
    if (t === "**") {
      if (!state.b && !text.slice(m.index + 2).includes("**")) run(t);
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
  run(text.slice(pos));
}

export function Rich({ text, projectLabel = false }) {
  const out = [];
  readInline(text, (s, state, pos) => {
    // Only replace spaced separators in visible text, never link targets or names.
    if (projectLabel) s = s.replace(/[^\S\r\n]+·[^\S\r\n]+/g, "｜");
    const style = {
      fontWeight: state.b ? "bold" : undefined,
      fontStyle: state.i ? "italic" : undefined,
      textDecoration: state.u ? "underline" : undefined,
      color: state.color,
    };
    out.push(linked(s, String(pos), style, state.link));
  });
  return <>{out}</>;
}
