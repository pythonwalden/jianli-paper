// Use the original file identity across edits, including external CLI writes.
export const fileKey = (d) =>
  d?.source
    ? [d.source.folder, d.source.role, d.source.name].filter(Boolean).join("/")
    : d?.id;
export function loadSetting(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}
export function rememberOpen(d) {
  try {
    const id = fileKey(d),
      old = loadSetting("jianli.recent", []);
    localStorage.setItem(
      "jianli.recent",
      JSON.stringify([id, ...old.filter((x) => x !== id)].slice(0, 80)),
    );
  } catch {}
}
export function suggestedRole(d) {
  const role = d.data.role?.trim();
  if (role) return role;
  const t = d.data.title || "";
  if (/产品经理|产品实习|AI\s*产品/i.test(t)) return "产品经理";
  if (/机器人|具身|端侧/.test(t)) return "机器人与具身智能";
  if (/后端|全栈/.test(t)) return "后端与全栈";
  if (/前端/.test(t)) return "前端开发";
  if (/agent|智能体|大模型|ai\s*应用/i.test(t)) return "AI 应用开发";
  return (
    d.data.person.info?.match(/求职意向[：:]\s*([^\n|｜]+)/)?.[1]?.trim() || ""
  );
}
