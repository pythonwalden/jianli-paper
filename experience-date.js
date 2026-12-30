// Normalize only complete month expressions. Never infer a missing month or
// strip a day, a note, or a date that needs correction.
const month = /^(\d{4})\s*[年./-]\s*(1[0-2]|0?[1-9])\s*月?/;

export function experienceDate(type, raw) {
  if (!["project", "work"].includes(type) || !raw) return raw;
  const text = raw.trim();
  const start = month.exec(text);
  if (!start) return raw;
  const format = (m) => m[1] + "年" + Number(m[2]) + "月";
  const rest = text.slice(start[0].length).trim();
  if (!rest) return format(start);
  const end = rest.replace(/^(?:[-–—~～]+|至(?!今)|到)\s*/, "");
  if (end === rest && end !== "至今") return raw;
  if (end === "至今" || end === "今") return format(start) + " - 至今";
  const last = month.exec(end);
  return last && last[0] === end ? format(start) + " - " + format(last) : raw;
}
