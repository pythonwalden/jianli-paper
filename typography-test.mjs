import { experienceDate } from "./experience-date.js";
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { readFile, mkdir } from "node:fs/promises";
import { demo, section, row } from "./sample.js";
import { validate } from "./library.js";
import { applyChanges } from "./changes.js";
import { dimensions, presets } from "./typography.js";
import { render } from "./cli-render.mjs";

for (const type of ["project", "work"]) {
  for (const date of [
    "2024.09 — 2026.06",
    "2024-9~2026-06",
    "2024年09月 至 2026年6月",
    "2024/09-2026/6",
  ])
    assert.equal(experienceDate(type, date), "2024年9月 - 2026年6月");
  assert.equal(experienceDate(type, "2025.01至今"), "2025年1月 - 至今");
  assert.equal(experienceDate(type, "2026.12"), "2026年12月");
  for (const date of ["", "2024", "2024.13", "2024-03-04", "2025.03（预计）"])
    assert.equal(experienceDate(type, date), date);
}
assert.equal(experienceDate("edu", "2024.09"), "2024.09");
const legacy = {
  ...demo,
  style: {
    color: "#a52b35",
    size: 14,
    line: 1.65,
    gap: 16,
    pad: 34,
    nameSize: 29,
    heading: 17,
  },
};
assert.deepEqual(
  JSON.parse(JSON.stringify(validate(legacy).style)),
  legacy.style,
);
const custom = applyChanges(legacy, {
  "style.itemGap": 6,
  "style.preset": "academic",
  "style.entryGap": 10,
  "style.photoPosition": "right",
  "style.headerGap": 13,
  "style.photoWidth": 80,
});
assert.equal(custom.style.itemGap, 6);
assert.equal(custom.style.size, 12);
assert(!legacy.style.preset);
assert.deepEqual(
  validate(JSON.parse(JSON.stringify(custom))).style,
  custom.style,
);
for (const [key, [, , max]] of Object.entries(dimensions))
  assert.throws(() => applyChanges(custom, { ["style." + key]: max + 1 }));
for (const key of ["preset", "font", "photoPosition"])
  assert.throws(() => applyChanges(custom, { ["style." + key]: "bad" }));
const url = process.argv[2] || "http://localhost:5187/";
const b = await chromium.launch({ channel: "chrome" });
async function open(data) {
  const p = await b.newPage({ viewport: { width: 1440, height: 1400 } });
  await p.addInitScript(
    (data) => localStorage.setItem("jianli-paper-v1", JSON.stringify(data)),
    data,
  );
  await p.addInitScript(() => {
    window.showDirectoryPicker = undefined;
  });
  await p.goto(url);
  await p.waitForSelector("article");
  await settle(p);
  return p;
}
async function settle(p) {
  await p.evaluate(async () => {
    await document.fonts.ready;
    await new Promise((ok) =>
      requestAnimationFrame(() => requestAnimationFrame(ok)),
    );
  });
}
try {
  const p = await open(legacy);
  async function checkContacts(page) {
    const links = await page
      .locator(".measure .identity a")
      .evaluateAll((nodes) =>
        nodes.map((a) => [a.href, getComputedStyle(a).textDecorationLine]),
      );
    assert(links.length >= 3);
    assert(links.every(([href, line]) => href && line === "none"));
  }
  await checkContacts(p);
  assert.equal(
    await p.locator(".measure .entry b").last().textContent(),
    "拾光｜校园活动预约平台",
  );
  assert.equal(await p.locator(".measure .bullet-dot").count(), 11);
  const pick = p.getByLabel("排版预设", { exact: true });
  assert.equal(await pick.inputValue(), "");
  assert.equal(await p.locator(".pages").getAttribute("data-font"), null);
  for (const mode of ["classic", "modern", "academic"]) {
    await pick.selectOption(mode);
    await settle(p);
    await checkContacts(p);
    assert.equal(
      await p.locator(".pages").getAttribute("data-font"),
      presets[mode].font,
    );
    assert.equal(
      await p.getByLabel("正文", { exact: true }).inputValue(),
      String(presets[mode].size),
    );
  }
  for (const [key, [label]] of Object.entries(dimensions)) {
    await p.getByLabel(label, { exact: true }).fill(String(custom.style[key]));
  }
  await p.getByLabel("照片位置").selectOption("right");
  await p.getByText("已保存至本地浏览器", { exact: true }).waitFor();
  await p.reload();
  await p.waitForSelector("article");
  await settle(p);
  assert.equal(await pick.inputValue(), "academic");
  assert.equal(await p.getByLabel("照片位置").inputValue(), "right");
  const photo = await p.locator(".measure .photo").boundingBox();
  assert.equal(photo.width, 80);
  assert.equal(photo.height, 100);
  for (const [key, [label]] of Object.entries(dimensions))
    assert.equal(
      await p.getByLabel(label, { exact: true }).inputValue(),
      String(custom.style[key]),
    );
  await p.getByText("恢复本预设参数").click();
  assert.equal(
    await p.getByRole("slider", { name: "段落间距" }).inputValue(),
    "5",
  );
  await p.close();

  const data = structuredClone(demo);
  data.person.info =
    "电话：138 0000 0000 | 邮箱：[u]lin@example.com[/u]\nGitHub：github.com/example | 主页：https://example.com/" +
    "engineering/".repeat(12);
  const fill = Array.from({ length: 38 }, (_, i) => "- 技术要点 " + i).join(
    "\n",
  );
  data.sections = [
    section("技术概述", "skills", [row("", "", "", "", fill)]),
    section("项目经历", "project", [
      row(
        "中文项目  ·  **C++ / Python**",
        "2024.09 — 2026.06",
        "项目负责人  ·  [link=https://example.com/demo][u]在线体验[/u][/link]",
        "杭州",
        "- **模型开发**：使用 Python 实现服务。\n- " +
          "面向中文技术简历进行长段落分页回归测试，".repeat(215),
      ),
    ]),
  ];
  const q = await open(data);
  await checkContacts(q);
  const entry = q.locator(".measure .entry");
  assert((await entry.textContent()).includes("2024年9月 - 2026年6月"));
  assert.equal(
    await entry
      .locator("a")
      .evaluate((a) => getComputedStyle(a).textDecorationLine),
    "underline",
  );
  assert.equal(
    await entry.locator("b").textContent(),
    "中文项目｜C++ / Python",
  );
  assert.equal(
    await entry.locator(".pair").last().locator("div").first().textContent(),
    "项目负责人｜在线体验",
  );
  assert.equal(
    await entry.locator("a").getAttribute("href"),
    "https://example.com/demo",
  );
  const report = await q.evaluate(() => {
    const measure = document.querySelector(".measure"),
      base = measure.getBoundingClientRect().top;
    const starts = Array.from(
      document.querySelectorAll("article[data-y]"),
      (e) => Number(e.dataset.y),
    );
    const owner = (y) => starts.findLastIndex((t) => t <= y + 0.1);
    const top = (e) => e.getBoundingClientRect().top - base;
    const section = measure.querySelector("section[data-block='1']");
    const keep = [
      section.querySelector("h3"),
      section.querySelector(".entry"),
      section.querySelector(".line"),
    ].map((e) => owner(top(e)));
    const long = section.lastElementChild;
    const contact = measure.querySelector(".identity");
    const lineHeight = parseFloat(getComputedStyle(long).lineHeight);
    const boundaries = [
      top(long),
      ...starts.filter((y) => y > top(long)),
      top(long) + long.getBoundingClientRect().height,
    ];
    const pieces = boundaries
      .slice(1)
      .map((y, i) => (y - boundaries[i]) / lineHeight);
    return {
      keep,
      pieces,
      overflow: contact.scrollWidth - contact.clientWidth,
      starts,
      lines: measure.querySelectorAll(".bullet-dot").length,
    };
  });
  assert(report.overflow <= 1);
  assert.equal(new Set(report.keep).size, 1);
  assert(report.keep[0] > 0, "a heading near the foot must follow its entry");
  assert(report.pieces.length >= 2);
  assert(
    report.pieces.every((x) => x >= 1.99 && Math.abs(x - Math.round(x)) < 0.06),
  );
  assert.equal(report.lines, 40);
  const [download] = await Promise.all([
    q.waitForEvent("download", { timeout: 60000 }),
    q.getByRole("button", { name: "下载 PDF", exact: true }).click(),
  ]);
  await mkdir("tmp", { recursive: true });
  await download.saveAs("tmp/typography-web.pdf");
  const web = await readFile("tmp/typography-web.pdf");
  const cli = await render(data, true);
  assert.equal(cli.pages, report.starts.length);
  assert.deepEqual(cli.missing, []);
  for (const buffer of [web, cli.bytes]) {
    const s = buffer.toString("latin1");
    for (const face of [
      "NotoSerifSC",
      "NotoSerifSC-Bold",
      "Carlito",
      "Carlito-Bold",
    ])
      assert(s.includes("/BaseFont /" + face + "\n"), face);
    assert(s.includes("https://example.com/engineering/"));
    assert(s.includes("mailto:lin@example.com"));
    assert(s.includes("https://example.com/demo"));
    assert.equal(s.match(/\/Type \/Page\b/g).length, report.starts.length);
  }
  console.log(
    "PASS legacy layout, preset round trip, grouped links, embedded faces and page breaks",
    report,
  );
} finally {
  await b.close();
}
