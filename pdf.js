import { jsPDF } from "jspdf";
import { supported } from "./text";
import { prepareWordmark } from "./wordmark";
let font, carlito;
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
  const [sans, latin] = await Promise.all([
    font ?? loadFont("sans-v1.ttf"),
    calibri ? loadFont(calibri) : (carlito ?? loadFont("carlito.ttf")),
  ]);
  font = sans;
  if (!calibri) carlito = latin;
  const doc = new jsPDF({
    unit: "pt",
    format: "a4",
    compress: true,
    putOnlyUsedFonts: true,
  });
  doc.addFileToVFS("sans-v1.ttf", font);
  doc.addFont("sans-v1.ttf", "NotoSansSC", "normal");
  const western = calibri ? "Calibri" : "Carlito";
  doc.addFileToVFS("latin.ttf", latin);
  doc.addFont("latin.ttf", western, "normal");
  await document.fonts.ready;
  const el = document.querySelector(".measure");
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
      if (!supported(ch) || ch.length > 1) {
        fallback(doc, ch, x, y, w, h, css);
        continue;
      }
      if (
        css.textDecorationLine.includes("underline") ||
        node.parentElement.closest("a")
      ) {
        doc.setLineWidth(0.045 * size);
        doc.line(x, y + h / 2 + 0.48 * size, x + w, y + h / 2 + 0.48 * size);
        doc.setLineWidth(0.032 * size);
      }
      const latinChar = /^[!-~\u00c0-\u017f]$/.test(ch);
      doc.setFont(latinChar ? western : "NotoSansSC", "normal");
      const glyph = doc.getTextWidth(ch);
      if (!glyph) continue;
      const opt = {
        renderingMode: bold ? "fillThenStroke" : "fill",
        horizontalScale: Math.min(1, w / glyph),
      };
      if (italic)
        doc.text(
          ch,
          x,
          y + h / 2 + 0.36 * size,
          opt,
          new doc.Matrix(1, 0, 0.18, 1, 0, 0),
        );
      else doc.text(ch, x, y + h / 2 + 0.36 * size, opt);
    }
  }
  paint(el);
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
