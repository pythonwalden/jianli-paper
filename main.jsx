import React, { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  FileText,
  UserRound,
  GraduationCap,
  BriefcaseBusiness,
  FolderOpen,
  CodeXml,
  Medal,
  School,
  GripVertical,
  Eye,
  EyeOff,
  Undo2,
  Redo2,
  Download,
  FolderDown,
  Check,
  Plus,
  Minus,
  Scan,
  SlidersHorizontal,
  Pencil,
  RotateCcw,
  CloudCheck,
  Layers,
  ChevronUp,
  ChevronDown,
  X,
  BookOpen,
  SquareDashedMousePointer,
} from "lucide-react";
import Paper, { W } from "./Paper";
import Editor from "./Editor";
import { demo, style, section } from "./sample";
import "./style.css";
import ThemePicker from "./ThemePicker";
import { palette, resolveTheme } from "./themes";
const icons = {
  edu: GraduationCap,
  text: FileText,
  work: BriefcaseBusiness,
  project: FolderOpen,
  skills: CodeXml,
  award: Medal,
  campus: School,
};

const colors = [
  "#a52b35",
  "#cb6634",
  "#ad8228",
  "#22795e",
  "#1b778e",
  "#2557a4",
  "#273d60",
  "#7452a4",
  "#bc5480",
  "#333740",
];
const key = "jianli-paper-v1";
function read() {
  try {
    return JSON.parse(localStorage.getItem(key)) || demo;
  } catch {
    return demo;
  }
}
function App() {
  const [data, set] = useState(read),
    [editor, edit] = useState(null),
    [preview, show] = useState(false),
    [drawer, open] = useState(""),
    [count, pages] = useState(1),
    [zoom, scale] = useState(1),
    [width, resize] = useState(850),
    [busy, wait] = useState(false),
    [saved, status] = useState(true);
  const canvas = useRef(),
    past = useRef([]),
    future = useRef([]),
    drag = useRef();
  const { sections, style: st } = data;
  const theme = resolveTheme(st);
  const tones = theme ? palette(theme) : null;
  useEffect(() => {
    const obs = new ResizeObserver(([e]) => resize(e.contentRect.width));
    obs.observe(canvas.current);
    return () => obs.disconnect();
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(data));
      status(true);
    } catch {
      status(false);
    }
  }, [data]);
  function commit(patch) {
    past.current = [...past.current.slice(-49), data];
    future.current = [];
    set({ ...data, ...patch });
  }
  function undo(a = past, b = future) {
    if (a.current.length) {
      b.current.push(data);
      set(a.current.pop());
    }
  }
  useEffect(() => {
    function handle(e) {
      if (editor !== null) return;
      if (e.key === "Escape") {
        show(false);
        open("");
      }
      if (
        (e.ctrlKey || e.metaKey) &&
        !["INPUT", "TEXTAREA"].includes(e.target.tagName)
      ) {
        if (e.key === "z") {
          e.preventDefault();
          undo();
        }
        if (e.key === "y") {
          e.preventDefault();
          undo(future, past);
        }
      }
    }
    window.addEventListener("keydown", handle);
    return () => window.removeEventListener("keydown", handle);
  });
  const update = (patch) => commit({ style: { ...st, ...patch } });
  function start(i) {
    open("");
    edit(i);
  }
  function move(i, j) {
    if (i === j || i == null) return;
    const arr = sections.slice();
    arr.splice(j, 0, ...arr.splice(i, 1));
    commit({ sections: arr });
  }
  function save(s) {
    if (editor === -1) commit({ person: s });
    else {
      const arr = sections.slice();
      arr.splice(editor, 1, ...(s ? [s] : []));
      commit({ sections: arr });
    }
    edit(null);
  }
  async function pdf(choose = false) {
    wait(true);
    try {
      const filename =
        (data.title
          .trim()
          .replace(/\.pdf$/i, "")
          .replace(/[<>:"/\\|?*]/g, "_") || "个人简历") + ".pdf";
      let file;
      if (choose) {
        if (typeof window.showSaveFilePicker === "function") {
          file = await window.showSaveFilePicker({
            id: "resume-pdf",
            suggestedName: filename,
            types: [
              {
                description: "PDF 文档",
                accept: { "application/pdf": [".pdf"] },
              },
            ],
            excludeAcceptAllOption: true,
          });
        } else if (
          !confirm(
            "此浏览器不支持网页选择保存位置。可在浏览器下载设置中开启「每次下载前询问保存位置」。现在按浏览器设置下载吗？",
          )
        )
          return;
      }
      await (await import("./pdf")).download(filename, file);
    } catch (e) {
      if (e.name === "AbortError") return;
      console.error(e);
      alert("PDF 保存失败，请检查文件写入权限、网络和图片后重试");
    } finally {
      wait(false);
    }
  }
  const z = Math.min(1, width / W) * zoom;
  function slider(label, k, min, max, step, unit) {
    return (
      <div className="slider">
        <label>
          {label}
          <output>
            {st[k]}
            {unit}
          </output>
        </label>
        <input
          aria-label={label}
          type="range"
          {...{ min, max, step }}
          value={st[k]}
          style={{ "--p": (100 * (st[k] - min)) / (max - min) + "%" }}
          onChange={(e) => update({ [k]: +e.target.value })}
        />
      </div>
    );
  }
  return (
    <div
      className={tones ? "themed" : "standard"}
      style={
        tones
          ? {
              "--accent": tones.ink,
              "--band": tones.band,
              "--tag": tones.tag,
              "--stripe": tones.accent,
            }
          : undefined
      }
    >
      <nav>
        <div className="brand">
          <svg className="brand-mark" viewBox="0 0 36 36" aria-hidden="true">
            <rect width="36" height="36" rx="10" fill="var(--accent)" />
            <path d="M9 7h13l5 5v17H9z" fill="white" />
            <path d="M21 7v6h6" fill="var(--accent)" opacity=".4" />
            <path
              d="M13 17h10m-10 4h10m-10 4h5"
              stroke="var(--accent)"
              strokeWidth="2"
            />
          </svg>
          简页
        </div>
        <span className="sep" />
        <label className="title">
          <input
            aria-label="简历名称"
            value={data.title}
            style={{ width: Math.max(5, data.title.length + 0.6) + "em" }}
            onChange={(e) => commit({ title: e.target.value })}
          />
          <Pencil size={14} />
        </label>
        <span className={"saved " + (!saved ? "danger" : "")}>
          <CloudCheck />
          {saved ? "已保存至本地" : "本地保存失败"}
        </span>
        <i />
        <div className="history">
          <button
            title="撤销"
            disabled={!past.current.length}
            onClick={() => undo()}
          >
            <Undo2 />
          </button>
          <button
            title="重做"
            disabled={!future.current.length}
            onClick={() => undo(future, past)}
          >
            <Redo2 />
          </button>
          <span className="sep" />
        </div>
        <button
          className="outline"
          onClick={() => {
            show(!preview);
            open("");
          }}
        >
          {preview ? <X /> : <Eye />}
          {preview ? "退出预览" : "预览"}
        </button>
        <button
          className="outline save-as"
          title="另存为 PDF，选择保存位置"
          aria-label="另存为 PDF"
          disabled={busy}
          onClick={() => pdf(true)}
        >
          <FolderDown />
          <span>另存为</span>
        </button>
        <button className="primary" disabled={busy} onClick={() => pdf()}>
          <Download />
          {busy ? "生成中…" : "下载 PDF"}
        </button>
      </nav>
      <main className={preview ? "preview" : ""}>
        {drawer && <div className="veil" onClick={() => open("")} />}
        <aside className={"left " + (drawer === "left" ? "visible" : "")}>
          <h2>
            <Layers />
            简历模块
          </h2>
          <button className="basic" onClick={() => start(-1)}>
            <UserRound />
            基本信息
            <Pencil size={15} />
          </button>
          {sections.map((s, i) => {
            const Icon = icons[s.type] || FileText;
            return (
              <div
                key={i}
                className={"module " + (s.hidden ? "muted" : "")}
                draggable
                onDragStart={() => (drag.current = i)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => move(drag.current, i)}
                onDragEnd={() => (drag.current = null)}
              >
                <GripVertical size={15} />
                <button className="name" onClick={() => start(i)}>
                  <Icon />
                  <span>{s.title || "未命名"}</span>
                </button>
                <div className="reorder">
                  <button
                    title="上移模块"
                    disabled={!i}
                    onClick={() => move(i, i - 1)}
                  >
                    <ChevronUp />
                  </button>
                  <button
                    title="下移模块"
                    disabled={i === sections.length - 1}
                    onClick={() => move(i, i + 1)}
                  >
                    <ChevronDown />
                  </button>
                </div>
                <button
                  className="toggle"
                  title={s.hidden ? "显示模块" : "隐藏模块"}
                  onClick={() =>
                    commit({
                      sections: sections.map((x, j) =>
                        j === i ? { ...s, hidden: !s.hidden } : x,
                      ),
                    })
                  }
                >
                  {s.hidden ? <EyeOff /> : <Eye />}
                </button>
              </div>
            );
          })}
          <button className="add" onClick={() => start(sections.length)}>
            <Plus />
            添加模块
          </button>
          <button
            className="blank"
            onClick={() => {
              if (confirm("将当前内容替换为空白简历？可在刷新前撤销。")) {
                commit({
                  title: "我的简历",
                  person: { name: "姓名", info: "", school: "", photo: "" },
                  sections: ["edu", "work", "project", "skills"].map(
                    (type, i) =>
                      section(
                        ["教育经历", "实习经历", "项目经历", "专业技能"][i],
                        type,
                      ),
                  ),
                });
                open("");
              }
            }}
          >
            <FileText />
            从空白简历开始
          </button>
          <div className="tip">
            <SquareDashedMousePointer />
            点击简历内容即可编辑
            <br />
            拖动左侧手柄调整顺序
          </div>
          <a
            className="repo"
            href="https://github.com/pythonwalden/jianli-paper"
            target="_blank"
            rel="noreferrer"
          >
            <BookOpen />
            开源项目与使用说明 ↗
          </a>
        </aside>
        <div className="center">
          <div className="bar">
            <button className="mobile" onClick={() => open("left")}>
              <Layers />
              模块
            </button>
            <div className="paperinfo">
              <FileText />
              A4<span>·</span>共 {count} 页
            </div>
            <i />
            <button
              title="缩小"
              disabled={zoom <= 0.6}
              onClick={() => scale(+(zoom - 0.1).toFixed(1))}
            >
              <Minus />
            </button>
            <button title="恢复缩放" onClick={() => scale(1)}>
              {Math.round(z * 100)}%
            </button>
            <button
              title="放大"
              disabled={zoom >= 1.6}
              onClick={() => scale(+(zoom + 0.1).toFixed(1))}
            >
              <Plus />
            </button>
            <span className="sep" />
            <button title="适应宽度" onClick={() => scale(1)}>
              <Scan />
            </button>
            <button className="mobile" onClick={() => open("right")}>
              <SlidersHorizontal />
              样式
            </button>
          </div>
          <div ref={canvas} className="canvas">
            <Paper
              data={data}
              edit={preview ? null : start}
              zoom={z}
              onCount={pages}
            />
          </div>
        </div>
        <aside className={"right " + (drawer === "right" ? "visible" : "")}>
          <h2>
            <SlidersHorizontal />
            样式设置
            <button
              title="恢复默认样式"
              onClick={() => update({ ...style, theme: null })}
            >
              <RotateCcw />
              重置
            </button>
          </h2>
          <h4>主题颜色</h4>
          <ThemePicker
            active={theme}
            school={data.person.school}
            select={(item) => update({ theme: item.name, color: item.color })}
          />
          <div className="swatches">
            {colors.map((c) => (
              <button
                key={c}
                title={c}
                aria-pressed={!theme && c === st.color}
                style={{ background: c, color: c }}
                onClick={() => update({ theme: null, color: c })}
              >
                {!theme && st.color === c && <Check />}
              </button>
            ))}
          </div>
          <label className="custom">
            <input
              aria-label="自定义颜色"
              type="color"
              value={st.color}
              onChange={(e) => update({ theme: null, color: e.target.value })}
            />
            自定义颜色
            <i />
            {st.color.toUpperCase()}
          </label>
          <hr />
          <h4>字体大小</h4>
          {slider("姓名", "nameSize", 21, 40, 1, " px")}
          {slider("模块标题", "heading", 14, 24, 1, " px")}
          {slider("正文", "size", 11, 18, 0.5, " px")}
          <hr />
          <h4>间距与边距</h4>
          {slider("行间距", "line", 1.15, 2, 0.05, " 倍")}
          {slider("模块间距", "gap", 4, 30, 1, " px")}
          {slider("页面边距", "pad", 18, 60, 1, " px")}
        </aside>
      </main>
      {editor !== null && (
        <Editor
          index={editor}
          initial={editor === -1 ? data.person : sections[editor]}
          close={() => edit(null)}
          save={save}
        />
      )}
    </div>
  );
}
createRoot(document.getElementById("root")).render(<App />);
