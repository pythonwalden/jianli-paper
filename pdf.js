import { jsPDF } from "jspdf";
let font;
async function loadFont() {
  const r = await fetch("sc.ttf");
  if (!r.ok) throw Error("字体下载失败");
  const bytes = new Uint8Array(await r.arrayBuffer());
  let str = "";
  for (let i = 0; i < bytes.length; i += 8192)
    str += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(str);
}
export async function download(name) {
  font ??= await loadFont();
  const doc = new jsPDF({
    unit: "pt",
    format: "a4",
    compress: true,
    putOnlyUsedFonts: true,
  });
  doc.addFileToVFS("sc.ttf", font);
  doc.addFont("sc.ttf", "SC", "normal");
  const el = document.querySelector(".measure");
  await Promise.all([...el.querySelectorAll("img")].map((i) => i.decode()));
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
      if (node.tagName === "IMG") {
        const c = document.createElement("canvas");
        c.width = node.naturalWidth;
        c.height = node.naturalHeight;
        c.getContext("2d").drawImage(node, 0, 0);
        doc.addImage(c.toDataURL(), "PNG", x, y, w, h);
        return;
      }
      if (node.matches("h3,.tag")) {
        const bar = node.matches("h3");
        const rgb = getComputedStyle(node)
          .color.match(/\d+/g)
          .slice(0, 3)
          .map(Number);
        doc.setFillColor(
          ...rgb.map((c) => Math.round(255 - (255 - c) * (bar ? 0.065 : 0.09))),
        );
        doc.rect(x, y, w, h, "F");
        if (bar) {
          doc.setFillColor(...rgb);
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
    doc.setFont("SC", "normal");
    doc.setFontSize(size);
    const rgb = css.color.match(/\d+/g).slice(0, 3).map(Number);
    doc.setTextColor(...rgb);
    doc.setDrawColor(...rgb);
    doc.setLineWidth(0.032 * size);
    let off = 0;
    for (const ch of node.data) {
      range.setStart(node, off);
      off += ch.length;
      range.setEnd(node, off);
      if (!ch.trim()) continue;
      const [x, y, w, h] = position(range.getBoundingClientRect());
      const glyph = doc.getTextWidth(ch);
      if (!glyph) continue;
      const opt = {
        renderingMode: bold ? "fillThenStroke" : "fill",
        horizontalScale: Math.min(1, w / glyph),
      };
      doc.text(ch, x, y + h / 2 + 0.36 * size, opt);
    }
  }
  paint(el);
  doc.save((name || "个人简历") + ".pdf");
}
