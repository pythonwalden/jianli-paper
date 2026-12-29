// Built-in reverse artwork only. Preserve transparency, the original lettering
// and, for two-tone assets, the full-colour crest at the left of the source.
const prepared = new Map();

function forPaper(img) {
  const canvas = document.createElement("canvas");
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const ctx = canvas.getContext("2d");
  const split = Number(img.dataset.crestWidth || 0);
  if (split)
    ctx.drawImage(img, 0, 0, split, canvas.height, 0, 0, split, canvas.height);
  const w = canvas.width - split;
  ctx.drawImage(img, split, 0, w, canvas.height, split, 0, w, canvas.height);
  const pixels = ctx.getImageData(split, 0, w, canvas.height);
  const solid = img.dataset.reverse === "solid";
  const data = pixels.data;
  for (let i = 0; i < data.length; i += 4) {
    if (solid) {
      // The JPEG has a baked-in navy background, unlike the transparent PNGs.
      const luma = data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114;
      data[i + 3] = Math.max(0, ((luma - 52) * 255) / 195);
    }
    data[i] = data[i + 1] = data[i + 2] = 32;
  }
  ctx.putImageData(pixels, split, 0);
  return canvas.toDataURL();
}

export function prepareWordmark(img) {
  if (!img.dataset.reverse || img.src.startsWith("data:")) return;
  const key = img.src;
  if (!prepared.has(key)) prepared.set(key, forPaper(img));
  img.src = prepared.get(key);
}
