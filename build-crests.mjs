// Run with a checkout of Magicdover/China-Universities-2026 at 419bdc7.
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { chromium } from "playwright";
import schools from "./schools.json" with { type: "json" };
import layout from "./logo-layout.json" with { type: "json" };
const base = process.argv[2];
const files = JSON.parse(
  fs
    .readFileSync(path.join(base, "data/logos.js"), "utf8")
    .split("window.LOGOS = ")[1]
    .trim()
    .replace(/;$/, ""),
);
const ids = [...new Set(Object.values(schools).map((s) => s.id))];
const dir = "public/crests";
fs.mkdirSync(dir, { recursive: true });
const manifest = {};
function save(id, data) {
  const bytes = Buffer.from(data.split(",")[1], "base64");
  const name =
    id +
    "-" +
    createHash("sha256").update(bytes).digest("hex").slice(0, 12) +
    ".webp";
  fs.writeFileSync(path.join(dir, name), bytes);
  return "crests/" + name;
}
const b = await chromium.launch({ channel: "chrome" });
try {
  const page = await b.newPage();
  await page.route("**/*", (route) => route.abort());
  await page.evaluate(() => {
    window.sheet = document.createElement("canvas");
    sheet.width = sheet.height = 12 * 50;
  });
  for (const [index, id] of ids.entries()) {
    const { dir, f } = files[id];
    const bytes = fs.readFileSync(
      id === "upc" ? "sources/upc.png" : path.join(base, "assets", dir, f),
    );
    const svg = id !== "upc" && f.endsWith(".svg");
    if (
      svg &&
      /<script|<foreignObject|onload=|href=["']https?:/i.test(bytes.toString())
    )
      throw Error(id);
    const box = id !== "upc" && layout["badges/" + id + ".png"]?.[2];
    const data = await page.evaluate(
      async ({ svg, src, box, index }) => {
        const img = new Image();
        img.src = src;
        await img.decode();
        // The old atlas used a 240px square. Reuse its measured seal coordinates.
        const [x, y, w, h] = box || [0, 0, 240, 240];
        const side = Math.max(w, h);
        const width = img.naturalWidth,
          height = img.naturalHeight;
        const scale = 240 / Math.max(width, height);
        const left = (x + (w - side) / 2 - 120) / scale + width / 2;
        const top = (y + (h - side) / 2 - 120) / scale + height / 2;
        const c = document.createElement("canvas");
        c.width = c.height = svg ? 480 : Math.min(480, Math.max(width, height));
        const ctx = c.getContext("2d");
        ctx.imageSmoothingQuality = "high";
        const k = (c.width * scale) / side;
        ctx.drawImage(img, -left * k, -top * k, width * k, height * k);
        const thumb = sheet.getContext("2d");
        thumb.imageSmoothingQuality = "high";
        thumb.drawImage(
          c,
          (index % 12) * 50,
          Math.floor(index / 12) * 50,
          50,
          50,
        );
        return c.toDataURL("image/webp", 0.96);
      },
      {
        svg,
        box,
        index,
        src:
          "data:image/" +
          (svg ? "svg+xml" : "png") +
          ";base64," +
          bytes.toString("base64"),
      },
    );
    manifest[id] = [save(id, data), index];
  }
  manifest.sheet = save(
    "icons",
    await page.evaluate(() => sheet.toDataURL("image/webp", 0.89)),
  );
  fs.writeFileSync("crests.json", JSON.stringify(manifest, null, 2) + "\n");
} finally {
  await b.close();
}
