export const starFile = ".jianli-stars.json";

export function parseStars(raw) {
  const obj = JSON.parse(raw.replace(/^\uFEFF/, ""));
  if (
    obj?.version !== 1 ||
    !obj.stars ||
    Array.isArray(obj.stars) ||
    typeof obj.stars !== "object" ||
    Object.values(obj.stars).some((v) => typeof v !== "string")
  )
    throw Error("标星配置无效，请检查 " + starFile);
  return new Map(Object.entries(obj.stars));
}

export async function readStars(root) {
  try {
    const file = await root.getFileHandle(starFile);
    return parseStars(await (await file.getFile()).text());
  } catch (e) {
    if (e.name === "NotFoundError") return new Map();
    throw e;
  }
}

export async function writeStars(root, stars) {
  const h = await root.getFileHandle(starFile, { create: true });
  const stream = await h.createWritable();
  try {
    await stream.write(
      JSON.stringify({ version: 1, stars: Object.fromEntries(stars) }, null, 2),
    );
    await stream.close();
  } catch (e) {
    await stream.abort().catch(() => {});
    throw e;
  }
}
