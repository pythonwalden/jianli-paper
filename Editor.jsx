import { experienceDate } from "./experience-date.js";
import React, { useState } from "react";
import { X, Plus, Trash2, ArrowUp, ArrowDown } from "lucide-react";
import { FormatField } from "./FormatField";
import { section, row } from "./sample";
import schools from "./schools.json" with { type: "json" };
import { SchoolLogo } from "./SchoolLogo";
import { Wordmark } from "./Paper";
export const choices = {
  edu: "教育经历",
  text: "个人总结",
  skills: "专业技能",
  work: "实习经历",
  project: "项目经历",
  award: "荣誉奖项",
  campus: "校园经历",
  custom: "自定义模块",
};
async function resize(file) {
  const im = await createImageBitmap(file),
    c = document.createElement("canvas");
  c.width = 360;
  c.height = 450;
  const ctx = c.getContext("2d"),
    k = Math.max(c.width / im.width, c.height / im.height);
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, 360, 450);
  ctx.drawImage(
    im,
    (360 - im.width * k) / 2,
    (450 - im.height * k) / 2,
    im.width * k,
    im.height * k,
  );
  return c.toDataURL("image/jpeg", 0.88);
}
export default function Editor({
  targetItem,
  caret,
  initial,
  index,
  close: exit,
  save,
}) {
  const [s, set] = useState(initial),
    [ask, confirm] = useState(false);
  const [search, find] = useState(null);
  const fields = React.useRef(null);
  React.useLayoutEffect(() => {
    if (targetItem == null) return;
    const pane = fields.current;
    const item = pane?.querySelectorAll(".item")[Number(targetItem)];
    if (!item) return;
    if (!caret)
      pane.scrollTop +=
        item.getBoundingClientRect().top -
        pane.getBoundingClientRect().top -
        10;
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches)
      item.animate(
        [{ backgroundColor: "#e9f1ff" }, { backgroundColor: "transparent" }],
        { duration: 1100 },
      );
  }, [targetItem]);
  const dirty = s !== initial && JSON.stringify(s) !== JSON.stringify(initial);
  function close() {
    if (!dirty || window.confirm("尚有未保存的修改，确定放弃吗？")) exit();
  }
  React.useEffect(() => {
    if (!dirty) return;
    const warn = (e) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  React.useEffect(() => {
    const shortcut = (e) => {
      if (
        (e.metaKey || e.ctrlKey) &&
        e.key.toLowerCase() === "s" &&
        !e.altKey &&
        !e.shiftKey
      ) {
        e.preventDefault();
        e.stopPropagation();
        if (!ask && !e.repeat && !e.isComposing) save(s, true);
      }
    };
    document.addEventListener("keydown", shortcut);
    return () => document.removeEventListener("keydown", shortcut);
  });
  const change = (patch) => set((prev) => ({ ...prev, ...patch }));
  const update = (i, patch) =>
    change({
      items: s.items.map((r, j) => (j === i ? { ...r, ...patch } : r)),
    });
  const [typingDate, setTypingDate] = useState(null);
  const field = (label, key, rows = 0, i = null) => {
    const obj = i === null ? s : s.items[i],
      Tag = rows ? "textarea" : "input";
    return (
      <label>
        {label}
        <Tag
          value={
            key === "date" && typingDate !== i
              ? experienceDate(s.type, obj[key])
              : obj[key]
          }
          {...(key === "date" && ["work", "project"].includes(s.type)
            ? {
                placeholder: "2026年5月 - 2026年8月",
                onBlur: () => setTypingDate(null),
              }
            : {})}
          rows={rows || undefined}
          onChange={(e) => {
            if (key === "date") setTypingDate(i);
            (i === null ? change : (p) => update(i, p))({
              [key]: e.target.value,
            });
          }}
        />
      </label>
    );
  };
  function school(i) {
    const value = i === null ? s.school : s.items[i].title;
    const select = (text) =>
      i === null
        ? change({
            school: text,
            wordmark: text === s.school ? s.wordmark : undefined,
          })
        : update(i, { title: text, tags: undefined });
    return (
      <label className="picker">
        {i === null ? "页眉学校（清空可隐藏）" : "学校名称"}
        <input
          value={value}
          placeholder="搜索校名或简称"
          onFocus={() => find(i)}
          onChange={(e) => {
            select(e.target.value);
            find(i);
          }}
          onBlur={() => find(false)}
        />
        {search === i && (
          <div className="matches">
            {Object.keys(schools)
              .filter(
                (n) =>
                  n.includes(value) ||
                  schools[n].abbr.includes(value) ||
                  schools[n].id.includes(value.toLowerCase()),
              )
              .slice(0, 12)
              .map((n) => (
                <button
                  key={n}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={(e) => {
                    e.preventDefault();
                    select(n);
                    find(false);
                  }}
                >
                  <SchoolLogo name={n} icon={22} />
                  {n}
                </button>
              ))}
          </div>
        )}
      </label>
    );
  }
  return (
    <div
      className="shade"
      onKeyDown={(e) => {
        if (e.key === "Escape" && !e.nativeEvent.isComposing) close();
      }}
    >
      <div className="dialog" role="dialog" aria-modal="true">
        <header>
          {!s
            ? "添加模块"
            : index === -1
              ? "编辑基本信息"
              : "编辑" + (initial?.title || "模块")}
          <button autoFocus aria-label="关闭" onClick={close}>
            <X />
          </button>
        </header>
        {!s ? (
          <div className="options">
            {Object.entries(choices).map(([k, v]) => (
              <button
                className="outline"
                key={k}
                onClick={() => set(section(v, k))}
              >
                <Plus />
                {v}
              </button>
            ))}
          </div>
        ) : (
          <>
            <div className="fields" ref={fields}>
              {index === -1 ? (
                <>
                  <div className="upload">
                    {s.photo && <img src={s.photo} />}
                    <label className="outline">
                      上传证件照
                      <input
                        type="file"
                        hidden
                        accept="image/*"
                        onChange={async (e) => {
                          const f = e.target.files[0];
                          if (f)
                            try {
                              change({ photo: await resize(f) });
                            } catch {
                              alert("照片读取失败");
                            }
                        }}
                      />
                    </label>
                    {s.photo && (
                      <button onClick={() => change({ photo: "" })}>
                        移除
                      </button>
                    )}
                  </div>
                  {field("姓名", "name")}
                  {field("联系方式与求职意向（每行一组）", "info", 5)}
                  {school(null)}
                  <div className="badge-setup">
                    <div className="chips">
                      {[
                        ["auto", "校名横标"],
                        ["crest", "仅校徽"],
                        ["hide", "隐藏"],
                      ].map(([mode, label]) => (
                        <button
                          key={mode}
                          aria-pressed={(s.mode || "auto") === mode}
                          onClick={() => change({ mode })}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                    {s.mode !== "hide" && (
                      <>
                        <Wordmark person={s} />
                        <div className="badge-controls">
                          <label>
                            位置
                            <select
                              aria-label="校徽位置"
                              value={s.position || "right"}
                              onChange={(e) =>
                                change({ position: e.target.value })
                              }
                            >
                              <option value="right">右侧</option>
                              <option value="left">左侧</option>
                            </select>
                          </label>
                          <label>
                            大小 {s.scale || 100}%
                            <input
                              aria-label="校徽大小"
                              type="range"
                              min="60"
                              max="135"
                              step="5"
                              value={s.scale || 100}
                              onChange={(e) =>
                                change({ scale: +e.target.value })
                              }
                            />
                          </label>
                        </div>
                      </>
                    )}
                  </div>
                  <div className="word-actions">
                    <label className="outline">
                      上传校名横标
                      <input
                        type="file"
                        hidden
                        accept="image/png,image/jpeg,image/webp"
                        onChange={async (e) => {
                          const file = e.target.files[0];
                          if (!file) return;
                          try {
                            const im = await createImageBitmap(file);
                            if (
                              im.width < im.height ||
                              im.width / im.height > 12
                            )
                              throw Error();
                            const canvas = document.createElement("canvas"),
                              k = Math.min(1, 1000 / im.width, 320 / im.height);
                            canvas.width = Math.round(im.width * k);
                            canvas.height = Math.round(im.height * k);
                            canvas
                              .getContext("2d")
                              .drawImage(im, 0, 0, canvas.width, canvas.height);
                            const wordmark = canvas.toDataURL("image/png");
                            set((prev) => ({
                              ...prev,
                              wordmark,
                              mode: "auto",
                            }));
                          } catch {
                            alert("请选择横向的 PNG、JPG 或 WebP 图片");
                          }
                          e.target.value = "";
                        }}
                      />
                    </label>
                    {s.wordmark && (
                      <button onClick={() => change({ wordmark: undefined })}>
                        移除上传图片
                      </button>
                    )}
                  </div>
                  <small>
                    优先显示原版校名横标，未收录时只显示校徽。可上传带校徽的横向校名图片，保留原色。
                  </small>
                </>
              ) : (
                <>
                  {field("模块标题", "title")}
                  {s.items.map((r, i) => {
                    const tags = r.tags ?? schools[r.title]?.tags ?? [];
                    function move(d) {
                      const items = s.items.slice();
                      items.splice(i + d, 0, ...items.splice(i, 1));
                      change({ items });
                    }
                    return (
                      <div className="item" key={i}>
                        <div className="tools">
                          条目 {i + 1}
                          <i />
                          <button
                            title="上移"
                            disabled={!i}
                            onClick={() => move(-1)}
                          >
                            <ArrowUp />
                          </button>
                          <button
                            title="下移"
                            disabled={i === s.items.length - 1}
                            onClick={() => move(1)}
                          >
                            <ArrowDown />
                          </button>
                          <button
                            title="删除条目"
                            disabled={s.items.length === 1}
                            onClick={() =>
                              change({
                                items: s.items.filter((_, j) => i !== j),
                              })
                            }
                          >
                            <Trash2 />
                          </button>
                        </div>
                        {!["text", "skills", "award"].includes(s.type) && (
                          <>
                            <div className="grid">
                              {s.type === "edu"
                                ? school(i)
                                : field("名称", "title", 0, i)}
                              {field("起止时间", "date", 0, i)}
                            </div>
                            {s.type === "edu" && (
                              <div className="tools">
                                {["985", "211", "双一流", "C9"].map((t) => (
                                  <button
                                    className={
                                      tags.includes(t) ? "chosen" : "outline"
                                    }
                                    key={t}
                                    onClick={() =>
                                      update(i, {
                                        tags: tags.includes(t)
                                          ? tags.filter((x) => x !== t)
                                          : [...tags, t],
                                      })
                                    }
                                  >
                                    {t}
                                  </button>
                                ))}
                              </div>
                            )}
                            <div className="grid">
                              {field(
                                s.type === "edu"
                                  ? "专业 / 学历 / 学院"
                                  : "职位 / 补充信息",
                                "sub",
                                0,
                                i,
                              )}
                              {field("地点", "city", 0, i)}
                            </div>
                          </>
                        )}
                        <FormatField
                          caret={Number(targetItem) === i ? caret : null}
                          value={r.body}
                          rows={s.type === "edu" ? 2 : 5}
                          onChange={(body) => update(i, { body })}
                        />
                      </div>
                    );
                  })}
                  <button
                    className="outline"
                    onClick={() => change({ items: [...s.items, row()] })}
                  >
                    <Plus />
                    添加条目
                  </button>
                </>
              )}
            </div>
            <footer>
              {index >= 0 && initial && (
                <button
                  className="danger"
                  onClick={() => (ask ? save(null) : confirm(true))}
                >
                  <Trash2 />
                  {ask ? "确认删除" : "删除模块"}
                </button>
              )}
              <i />
              <button className="outline" onClick={close}>
                取消
              </button>
              <button className="primary" onClick={() => save(s)}>
                保存
              </button>
            </footer>
          </>
        )}
      </div>
    </div>
  );
}
