import { jsPDF } from "jspdf";
import { supported } from "./text";
import { prepareWordmark } from "./wordmark";
// Inline-block bottom sits on the alphabetic baseline. Measure offsets
// from actual browser text ranges once per font, including fallback glyphs.
function baselineProbe() {
  const parent = document.createElement("div");
  parent.style.cssText =
    "visibility:hidden;position:fixed;top:0;left:0;white-space:nowrap";
  const marker = document.createElement("span");
  marker.style.cssText = "display:inline-block;width:0;height:0";
  const text = document.createTextNode("A中");
  parent.append(text, marker);
  document.body.append(parent);
  const values = new Map();
  return {
    remove: () => parent.remove(),
    offset(css, latin) {
      const font =
        css.fontStyle +
        " " +
        css.fontWeight +
        " " +
        css.fontSize +
        " " +
        css.fontFamily;
      if (!values.has(font)) {
        parent.style.font = font;
        const range = document.createRange();
        const y = marker.getBoundingClientRect().top;
        values.set(
          font,
          [0, 1].map((i) => {
            range.setStart(text, i);
            range.setEnd(text, i + 1);
            return y - range.getBoundingClientRect().top;
          }),
        );
      }
      return values.get(font)[latin ? 0 : 1];
    },
  };
}

async function asset(path) {
  const cache = await window.caches?.open("jianli-font-v1").catch(() => null);
  const url = new URL(path, document.baseURI);
  const hit = await cache?.match(url).catch(() => null);
  if (hit) return hit;
  const response = await fetch(url);
  if (response.ok) cache?.put(url, response.clone()).catch(() => {});
  return response;
}
function fallback(doc, ch, x, y, w, h, css) {
  const c = document.createElement("canvas");
  const size = parseFloat(css.fontSize),
    scale = 5;
  c.width = Math.max(1, Math.ceil(w * scale));
  c.height = Math.max(1, Math.ceil(h * scale));
  const ctx = c.getContext("2d");
  ctx.font =
    css.fontWeight + " " + size * 0.75 * scale + "px " + css.fontFamily;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = css.color;
  ctx.fillText(ch, c.width / 2, c.height / 2, c.width);
  doc.addImage(c.toDataURL(), "PNG", x, y, w, h);
}
async function loadFont(source) {
  const r = typeof source === "string" ? await asset(source) : source;
  if (r.ok === false) throw Error("字体下载失败");
  const bytes = new Uint8Array(await r.arrayBuffer());
  let str = "";
  for (let i = 0; i < bytes.length; i += 8192)
    str += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(str);
}
export async function download(
  name,
  file,
  calibri,
  { returnBlob = false } = {},
) {
  const el = document.querySelector(".measure");
  const layout = el.closest(".pages").dataset.font;
  const serif = layout === "serif";
  const chinese = serif ? "NotoSerifSC" : "NotoSansSC";
  const western = calibri ? "Calibri" : "Carlito";
  const faces = [
    [chinese, serif ? "serif-400-v1.ttf" : "sans-v1.ttf"],
    [chinese + "-Bold", serif ? "serif-700-v1.ttf" : "sans-700-v1.ttf"],
    [western, calibri?.normal || "carlito.ttf"],
    [western + "-Bold", calibri?.bold || "carlito-bold.ttf"],
  ];
  const loaded = await Promise.all(faces.map(([, source]) => loadFont(source)));
  const doc = new jsPDF({
    unit: "pt",
    format: "a4",
    compress: true,
    putOnlyUsedFonts: true,
  });
  faces.forEach(([family], i) => {
    const file = family + ".ttf";
    doc.addFileToVFS(file, loaded[i]);
    doc.addFont(file, family, "normal");
  });
  await document.fonts.ready;
  await new Promise((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(resolve)),
  );
  await Promise.all(
    [...el.querySelectorAll("img")].map(async (img) => {
      if (!img.complete)
        await new Promise((resolve, reject) => {
          img.addEventListener("load", resolve, { once: true });
          img.addEventListener("error", reject, { once: true });
        });
      if (img.naturalWidth) prepareWordmark(img);
      await img.decode();
    }),
  );
  const origin = el.getBoundingClientRect(),
    pad = (794 - origin.width) / 2;
  const ratio = doc.internal.pageSize.getWidth() / 794;
  const starts = [...document.querySelectorAll("article[data-y]")].map((a) =>
    Number(a.dataset.y),
  );
  for (let i = 1; i < starts.length; i++) doc.addPage();
  function position(rect) {
    const top = rect.top - origin.top;
    const n = starts.findLastIndex((s) => s <= top + rect.height / 2);
    doc.setPage(Math.max(n, 0) + 1);
    return [
      (rect.left - origin.left + pad) * ratio,
      (top - (starts[n] || 0) + pad) * ratio,
      rect.width * ratio,
      rect.height * ratio,
    ];
  }
  const probe = baselineProbe();
  function paint(node) {
    if (node.nodeType === 1) {
      let [x, y, w, h] = position(node.getBoundingClientRect());
      if (node.classList.contains("bullet-dot")) {
        const rgb = getComputedStyle(node)
          .color.match(/\d+/g)
          .slice(0, 3)
          .map(Number);
        doc.setFillColor(...rgb);
        doc.circle(x + w / 2, y + h / 2, w / 2, "F");
        return;
      }
      if (node.tagName === "A") {
        for (const r of node.getClientRects()) {
          const [ax, ay, aw, ah] = position(r);
          if (aw && ah) doc.link(ax, ay, aw, ah, { url: node.href });
        }
      }
      if (node.tagName === "IMG") {
        const c = document.createElement("canvas");
        const crop = node.dataset.crop?.split(",").map(Number);
        const [sx, sy, sw, sh] = crop || [
          0,
          0,
          node.naturalWidth,
          node.naturalHeight,
        ];
        if (crop)
          [x, y, w, h] = position(node.parentElement.getBoundingClientRect());
        c.width = sw;
        c.height = sh;
        c.getContext("2d").drawImage(node, sx, sy, sw, sh, 0, 0, sw, sh);
        if (!crop && node.classList.contains("wordmark")) {
          const scale = Math.min(w / c.width, h / c.height);
          x += w - c.width * scale;
          w = c.width * scale;
          h = c.height * scale;
        }
        doc.addImage(c.toDataURL(), "PNG", x, y, w, h);
        return;
      }
      if (node.matches("h3,.tag")) {
        const bar = node.matches("h3");
        const css = getComputedStyle(node);
        const channels = (value) => value.match(/\d+/g).slice(0, 3).map(Number);
        const rgb = channels(css.color);
        const bg = css.backgroundColor.startsWith("rgb")
          ? channels(css.backgroundColor)
          : rgb.map((c) => Math.round(255 - (255 - c) * 0.065));
        doc.setFillColor(...bg);
        doc.rect(x, y, w, h, "F");
        if (bar) {
          doc.setFillColor(...channels(css.borderLeftColor));
          doc.rect(x, y, 4 * ratio, h, "F");
        }
      }
      node.childNodes.forEach(paint);
      return;
    }
    if (node.nodeType !== 3) return;
    const css = getComputedStyle(node.parentElement),
      size = parseFloat(css.fontSize) * ratio;
    const bold = Number(css.fontWeight) >= 600,
      range = document.createRange();
    const italic = css.fontStyle === "italic";
    doc.setFontSize(size);
    const rgb = css.color.match(/\d+/g).slice(0, 3).map(Number);
    doc.setTextColor(...rgb);
    doc.setDrawColor(...rgb);
    doc.setLineWidth(0.032 * size);
    let off = 0;
    const chars =
      /[\u200d\ufe0f\ud800-\udfff]/.test(node.data) && Intl.Segmenter
        ? Array.from(new Intl.Segmenter().segment(node.data), (s) => s.segment)
        : node.data;
    for (const ch of chars) {
      range.setStart(node, off);
      off += ch.length;
      range.setEnd(node, off);
      if (!ch.trim()) continue;
      const [x, y, w, h] = position(range.getBoundingClientRect());
      if (!w || !h) continue;
      if (!supported(ch, layout) || ch.length > 1) {
        fallback(doc, ch, x, y, w, h, css);
        continue;
      }
      const latinChar = /^[!-~\u00c0-\u017f]$/.test(ch);
      const baseline = layout
        ? y + probe.offset(css, latinChar) * ratio
        : y + h / 2 + 0.36 * size;
      if (css.textDecorationLine.includes("underline")) {
        doc.setLineWidth(0.045 * size);
        doc.line(x, baseline + 0.12 * size, x + w, baseline + 0.12 * size);
        doc.setLineWidth(0.032 * size);
      }
      doc.setFont(
        (latinChar ? western : chinese) + (bold ? "-Bold" : ""),
        "normal",
      );
      doc.setFontSize(size * (layout && latinChar ? 1.06 : 1));
      const glyph = doc.getTextWidth(ch);
      if (!glyph) continue;
      const opt = {
        horizontalScale: Math.min(1, w / glyph),
      };
      if (italic)
        doc.text(ch, x, baseline, opt, new doc.Matrix(1, 0, 0.18, 1, 0, 0));
      else doc.text(ch, x, baseline, opt);
    }
  }
  try {
    paint(el);
  } finally {
    probe.remove();
  }
  if (returnBlob) return doc.output("blob");
  if (!file) {
    doc.save(name);
    return;
  }
  const bytes = doc.output("blob");
  const writer = await file.createWritable();
  try {
    await writer.write(bytes);
    await writer.close();
  } catch (err) {
    await writer.abort().catch(() => {});
    throw err;
  }
}
