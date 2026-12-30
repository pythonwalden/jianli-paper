import React, { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import { allowFolder, pdfFolder, saveInFolder } from "./destination";
import { localCalibri } from "./latin";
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
  Save,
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
import "./sans.css";
import "./style.css";
import "./typography.css";
import { applyPreset, dimensions, labels } from "./typography";
import "./workspace.css";
import "./studio.css";
import { Portrait, Flight, useOutline } from "./Studio";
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
import { Audit, optimize } from "./Audit";
import { Library, Naming } from "./Documents.jsx";
import { Sparkles, FileCheck2, Settings2 } from "lucide-react";
import * as library from "./library";
import { saveOriginal, workspace } from "./original";
import { exclusive, mirrorDraft, synchronize } from "./sync";
import StartFolder from "./StartFolder";
import "./local.css";
import { missing } from "./text";
const spacing = {
  line: "同一段内自动换行的行高，以字号为基准",
  itemGap: "同一经历内，回车分段增加的空白",
  entryGap: "相邻项目、公司或学校之间的空白",
  gap: "每个模块标题上方的留白",
  pad: "每页四周的留白",
  headerGap: "照片、个人信息与校徽的水平距离",
};
function App({ record, syncMessage }) {
  const [calibri, setCalibri] = useState(null);
  useEffect(() => {
    localCalibri().then(setCalibri);
  }, []);
  async function enableCalibri() {
    const face = await localCalibri(true);
    setCalibri(face);
    if (!face)
      alert(
        "无法读取本机 Calibri。请检查字体安装和浏览器的本地字体权限。PDF 将使用字宽兼容的 Carlito。",
      );
  }
  const [data, set] = useState(record?.data || demo),
    [usage, setUsage] = useState(0),
    [message, notify] = useState(syncMessage || ""),
    [panel, panelTo] = useState(""),
    [editor, edit] = useState(null),
    [caret, setCaret] = useState(null),
    [targetItem, setTargetItem] = useState(),
    [preview, show] = useState(false),
    [drawer, open] = useState(""),
    [count, pages] = useState(1),
    [zoom, scale] = useState(1),
    [width, resize] = useState(850),
    [busy, wait] = useState(false),
    [saved, status] = useState(record ? "ok" : "error");
  const [folderId, setFolderId] = useState(null);
  useEffect(() => {
    let live = true;
    workspace()
      .then((x) => {
        if (live) setFolderId(x?.id);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [panel]);
  const paired = library.current()?.source;
  const canSave = folderId && (!paired || paired.folder === folderId);
  const queue = useRef(Promise.resolve()),
    revision = useRef(0),
    lastEdit = useRef({}),
    lock = useRef(false);
  function switchDoc(doc) {
    setDisk("");
    past.current = [];
    future.current = [];
    lastEdit.current = {};
    set(doc.data);
    status("ok");
    panelTo("");
    open("");
    canvas.current?.scrollTo(0, 0);
    mirrorDraft(doc).catch(() =>
      notify("网页已保存，同步暂停，请检查「我的简历」中的文件夹权限。"),
    );
  }
  useEffect(() => {
    if (
      !record ||
      panel ||
      editor !== null ||
      busy ||
      saved !== "ok" ||
      preview ||
      drawer
    )
      return;
    let idle = true,
      running = false;
    async function onReturn() {
      if (running || document.hidden || !idle) return;
      const previous = library.current();
      const unchanged = () =>
        idle &&
        !lock.current &&
        previous === library.current() &&
        !document.activeElement?.matches(
          "input,textarea,[contenteditable=true]",
        );
      if (!unchanged()) return;
      running = true;
      try {
        const { latest, warning } = await synchronize({ pullOnly: true });
        if (latest && unchanged()) {
          const doc = await library.openDoc(latest.id, unchanged);
          if (doc) {
            switchDoc(doc);
            notify("已打开新版 · " + doc.data.title);
          }
        }
        if (warning && idle) notify(warning);
      } catch {
        if (idle) notify("请在「我的简历」中重新授权文件夹。");
      } finally {
        running = false;
      }
    }
    window.addEventListener("focus", onReturn);
    document.addEventListener("visibilitychange", onReturn);
    return () => {
      idle = false;
      window.removeEventListener("focus", onReturn);
      document.removeEventListener("visibilitychange", onReturn);
    };
  }, [record, panel, editor, busy, saved, preview, drawer, data]);
  function write(next, key) {
    const token = ++revision.current;
    const merge =
      !!key &&
      lastEdit.current.key === key &&
      Date.now() - lastEdit.current.time < 900;
    lastEdit.current = { key, time: Date.now() };
    setDisk("");
    status("saving");
    queue.current = queue.current
      .then(async () => {
        if (merge && token !== revision.current && key === lastEdit.current.key)
          return;
        const { doc, copy, forked } = await library.persist(next, merge);
        if (forked && !doc.source)
          notify("已另存为网页草稿，原同步版本已保留。");
        mirrorDraft(doc).catch(() =>
          notify("网页已保存，同步暂停，请检查「我的简历」中的文件夹权限。"),
        );
        saveError.current = false;
        if (copy) {
          notify("另一窗口已更新，当前修改已另存为冲突副本。");
          if (token === revision.current) set(doc.data);
        }
        if (token === revision.current) status("ok");
      })
      .catch(() => {
        saveError.current = true;
        if (token === revision.current) status("error");
      });
    return merge;
  }
  useEffect(() => {
    if (saved === "ok") return;
    const warn = (e) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [saved]);
  async function manage(action) {
    if (lock.current) return;
    lock.current = true;
    try {
      await queue.current;
      if (saveError.current) throw Error("本地写入失败，请先备份当前简历。");
      const doc = await action();
      if (doc) switchDoc(doc);
    } catch (e) {
      alert(e.message || "操作失败，请重试");
    } finally {
      lock.current = false;
    }
  }
  const canvas = useRef(),
    past = useRef([]),
    future = useRef([]),
    drag = useRef();
  const { sections, style: st } = data;
  const theme = resolveTheme(st);
  const saveError = useRef(!record);
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => notify(""), 9000);
    return () => clearTimeout(t);
  }, [message]);
  const tones = theme ? palette(theme) : null;
  useEffect(() => {
    const obs = new ResizeObserver(([e]) => resize(e.contentRect.width));
    obs.observe(canvas.current);
    return () => obs.disconnect();
  }, []);
  function commit(patch, key) {
    const next = { ...data, ...patch };
    if (!write(next, key)) past.current = [...past.current.slice(-49), data];
    future.current = [];
    set(next);
  }
  function undo(a = past, b = future) {
    if (a.current.length) {
      b.current.push(data);
      const next = a.current.pop();
      set(next);
      write(next);
    }
  }
  useEffect(() => {
    function handle(e) {
      if (
        (e.ctrlKey || e.metaKey) &&
        !e.altKey &&
        !e.shiftKey &&
        e.key.toLowerCase() === "s"
      ) {
        e.preventDefault();
        if (!e.repeat && !e.isComposing && editor === null && !panel && !busy)
          requestSave();
        return;
      }
      if (editor !== null || panel || busy) return;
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
  const update = (patch, key) =>
    commit(
      {
        style: { ...st, ...patch },
        beforeFit:
          data.beforeFit &&
          Object.keys(patch).every((k) => ["theme", "color"].includes(k))
            ? { ...data.beforeFit, ...patch }
            : null,
      },
      key,
    );
  const start = React.useCallback((i, item, point = null) => {
    setCaret(point);
    setTargetItem(item);
    open("");
    edit(i);
  }, []);
  function fit() {
    open("");
    if (data.beforeFit) {
      commit({ style: data.beforeFit, beforeFit: null });
      return;
    }
    if (count === 1) {
      notify("当前简历已在一页内。");
      return;
    }
    const result = optimize(st);
    if (!result) {
      notify("紧凑排版仍超过一页，已保留原样。建议精简内容。");
      return;
    }
    commit({ style: result, beforeFit: st });
  }

  function move(i, j) {
    if (i === j || i == null) return;
    const nodes = [...document.querySelectorAll(".module")];
    const old = nodes.map((n) => n.getBoundingClientRect().top);
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      old.splice(j, 0, ...old.splice(i, 1));
      requestAnimationFrame(() => {
        const offsets = nodes.map(
          (n, k) => old[k] - n.getBoundingClientRect().top,
        );
        nodes.forEach((n, k) => {
          if (offsets[k])
            n.animate(
              [
                { transform: "translateY(" + offsets[k] + "px)" },
                { transform: "none" },
              ],
              { duration: 190, easing: "cubic-bezier(.2,.8,.3,1)" },
            );
        });
      });
    }
    const arr = sections.slice();
    arr.splice(j, 0, ...arr.splice(i, 1));
    commit({ sections: arr });
  }
  function save(s, shortcut = false) {
    if (shortcut) pendingSave.current = true;
    if (editor === -1) {
      const auto = [
        demo.title,
        "我的简历",
        data.person.name + "的求职简历",
      ].includes(data.title);
      commit({
        person: s,
        ...(auto && s.name && s.name !== "姓名"
          ? { title: s.name + "的求职简历" }
          : {}),
      });
    } else {
      const arr = sections.slice();
      arr.splice(editor, 1, ...(s ? [s] : []));
      commit({ sections: arr });
    }
    edit(null);
  }
  const pendingSave = useRef(false);
  const [disk, setDisk] = useState("");
  function requestSave() {
    if (saved === "saving") {
      pendingSave.current = true;
      return;
    }
    if (saved === "error") return notify("草稿写入失败，请先备份。");
    if (canSave) return pdf();
    notify(
      "草稿已保存在当前浏览器。请下载备份，或用桌面版 Chrome、Edge 保存到文件夹。",
    );
  }
  useEffect(() => {
    if (pendingSave.current && editor === null && saved !== "saving" && !busy) {
      pendingSave.current = false;
      requestSave();
    }
  });
  async function pdf(choose = false) {
    const savingFile = !choose && canSave;
    if (savingFile) setDisk("writing");
    let file, folder;
    wait(true);
    try {
      const filename = library.filename(data);
      const odd = missing(document.querySelector(".measure").textContent);
      if (
        odd.length &&
        !confirm(
          "这些字符将以系统字形绘制，可能无法复制或显示，请检查导出结果：" +
            odd.slice(0, 12).join(" ") +
            "。继续吗？",
        )
      )
        return;

      if (!choose && canSave) {
        await queue.current;
        const doc = library.current();
        if (
          saveError.current ||
          (doc.data !== data &&
            JSON.stringify(doc.data) !== JSON.stringify(data))
        )
          throw Error("草稿未就绪，请稍后重试。");
        const id = await exclusive(() =>
          saveOriginal(doc, async () => {
            const { download } = await import("./pdf");
            return download(filename, null, calibri, { returnBlob: true });
          }),
        );
        switchDoc(await library.openDoc(id));
        setDisk("");
        notify(
          (doc.source ? "已覆盖保存" : "已保存") +
            " JSON 和 PDF · " +
            library.current().source.name.replace(/\.json$/i, ""),
        );
        return;
      }
      if (!choose && typeof window.showDirectoryPicker === "function") {
        try {
          folder = await pdfFolder();
          if (folder && !(await allowFolder(folder))) throw Error("未授权");
        } catch {
          if (!confirm("无法访问默认保存位置。要用「另存为」选择其他位置吗？"))
            return;
          folder = null;
          choose = true;
        }
      }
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
      const { download } = await import("./pdf");
      if (folder) {
        const bytes = await download(filename, null, calibri, {
          returnBlob: true,
        });
        try {
          const name = await saveInFolder(folder, filename, bytes);
          notify("已保存至 " + folder.name + " / " + name);
        } catch {
          alert(
            "写入文件夹失败。请检查权限和磁盘空间，或点击「另存为」选择其他位置。",
          );
        }
      } else await download(filename, file, calibri);
    } catch (e) {
      if (e.name === "AbortError") return;
      if (!choose && canSave) {
        setDisk("failed");
        alert(e.message || "保存失败，请检查文件夹权限。");
        return;
      }
      console.error(e);
      if (
        !file &&
        confirm(
          "PDF 生成失败，请检查网络和字体。改用系统打印窗口另存为 PDF 吗？",
        )
      )
        window.print();
      else if (file) alert("保存失败，请检查网络、字体与文件写入权限。");
    } finally {
      if (savingFile) setDisk((prev) => (prev === "writing" ? "" : prev));
      wait(false);
    }
  }
  const z = Math.min(1, width / W) * zoom;
  useOutline(canvas, data, count, z, preview, drawer);
  function tryColor(color) {
    const area = canvas.current;
    area.classList.toggle("try-color", !!color);
    area.style.setProperty("--trial", color || "");
  }
  const control = (key) => {
    const [label, ...args] = dimensions[key];
    return (
      <React.Fragment key={key}>
        {slider(label, key, ...args, " px")}
      </React.Fragment>
    );
  };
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
          aria-describedby={spacing[k] ? "hint-" + k : undefined}
          type="range"
          {...{ min, max, step }}
          value={st[k]}
          style={{ "--p": (100 * (st[k] - min)) / (max - min) + "%" }}
          onChange={(e) => update({ [k]: +e.target.value }, k)}
        />
        {spacing[k] && (
          <small id={"hint-" + k} className="spacing-hint">
            {spacing[k]}
          </small>
        )}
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
      {(message || saved === "error") && (
        <div role="alert" className="notice">
          {saved === "error" ? (
            <>
              保存失败，请勿刷新
              <button
                onClick={() => library.backup([{ data }], "简历应急备份")}
              >
                下载备份
              </button>
              <button onClick={() => write(data)}>重试</button>
            </>
          ) : (
            <>
              {message}
              <button aria-label="知道了" onClick={() => notify("")}>
                <X />
              </button>
            </>
          )}
        </div>
      )}
      <nav inert={busy || panel !== "" || editor !== null}>
        <Portrait />
        <button
          disabled={saved === "saving"}
          className="brand"
          title="我的简历"
          aria-label="打开简历库"
          onClick={() => panelTo("library")}
        >
          <span>简页</span>
          <ChevronDown size={14} />
        </button>
        <span className="sep" />
        <label className="title">
          <input
            aria-label="简历名称"
            value={data.title}
            style={{ width: Math.max(5, data.title.length + 0.6) + "em" }}
            onChange={(e) => commit({ title: e.target.value }, "title")}
          />
          <Pencil size={14} />
        </label>
        <span
          role="status"
          aria-live="polite"
          className={
            "saved " +
            (saved === "error" || disk === "failed"
              ? "danger"
              : disk === "writing" || saved === "saving"
                ? "writing"
                : canSave && !library.current().snapshot
                  ? "pending"
                  : "complete")
          }
        >
          <CloudCheck />
          {disk === "failed" ? (
            "文件保存失败 · 草稿已保留"
          ) : disk === "writing" ? (
            "正在保存 JSON 和 PDF…"
          ) : saved === "error" ? (
            "本地保存失败"
          ) : saved === "saving" ? (
            "正在暂存…"
          ) : canSave && !library.current().snapshot ? (
            <>
              <span>未保存</span>
              <small>草稿已暂存</small>
            </>
          ) : canSave ? (
            "已保存至本地"
          ) : (
            "已保存至本地浏览器"
          )}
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
        <button
          className="primary"
          aria-keyshortcuts={canSave ? "Control+s Meta+s" : undefined}
          title={
            canSave
              ? paired
                ? "覆盖同名 JSON 和 PDF · Ctrl + S"
                : "保存 JSON 和 PDF"
              : undefined
          }
          disabled={busy || saved === "saving"}
          onClick={() => pdf()}
        >
          {canSave ? <Save /> : <Download />}
          {busy ? "处理中…" : canSave ? "保存" : "下载 PDF"}
        </button>
      </nav>
      <main
        inert={busy || panel !== "" || editor !== null}
        className={preview ? "preview" : ""}
      >
        {drawer && <div className="veil" onClick={() => open("")} />}
        <aside className={"left " + (drawer === "left" ? "visible" : "")}>
          <button
            className="lib-link"
            disabled={saved === "saving"}
            onClick={() => {
              open("");
              panelTo("library");
            }}
          >
            <span>
              我的简历 <ChevronDown />
            </span>
            <Flight />
          </button>
          <h2>
            <Layers />
            简历模块
          </h2>
          <button className="basic" data-row="-1" onClick={() => start(-1)}>
            <UserRound />
            基本信息
            <Pencil size={15} />
          </button>
          {sections.map((s, i) => {
            const Icon = icons[s.type] || FileText;
            return (
              <div
                key={i}
                data-row={i}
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
            onClick={() => manage(() => library.create(library.blank()))}
          >
            <FileText />
            新建空白简历
          </button>
          <button
            className="blank"
            onClick={() => {
              open("");
              panelTo("name");
            }}
          >
            <Settings2 />
            命名与下载
          </button>
          <div className="tip">
            <SquareDashedMousePointer />
            单击编辑，双击正文定位光标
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
            <div className="usage" title="内容高度占一页可用高度的比例">
              <span>
                <em style={{ width: Math.min(usage, 100) + "%" }} />
              </span>
              {usage}%
            </div>
            <i />
            <button
              className="fit"
              aria-label={data.beforeFit ? "恢复排版" : "一页优化"}
              onClick={fit}
            >
              <Sparkles />
              <span>{data.beforeFit ? "恢复排版" : "一页优化"}</span>
            </button>
            <button
              className="audit-btn"
              aria-label="简历检查"
              onClick={() => panelTo("audit")}
            >
              <FileCheck2 />
              <span>简历检查</span>
            </button>
            <span className="sep" />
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
              onUsage={setUsage}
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
          <div className="layout-picker">
            <label>
              排版预设
              <select
                aria-label="排版预设"
                value={st.preset || ""}
                onChange={(e) => update(applyPreset(st, e.target.value))}
              >
                {!st.preset && (
                  <option value="" disabled>
                    原版布局（保留）
                  </option>
                )}
                {Object.entries(labels).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            {st.preset ? (
              <>
                <label>
                  中文字体
                  <select
                    aria-label="中文字体"
                    value={st.font}
                    onChange={(e) => update({ font: e.target.value })}
                  >
                    <option value="serif">思源宋体</option>
                    <option value="sans">思源黑体</option>
                  </select>
                </label>
                <button onClick={() => update(applyPreset(st, st.preset))}>
                  恢复本预设参数
                </button>
              </>
            ) : (
              <small>选择新预设后可调整细节，撤销可恢复原布局。</small>
            )}
          </div>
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
                onPointerEnter={(e) => {
                  if (e.pointerType === "mouse") tryColor(c);
                }}
                onPointerLeave={() => tryColor(null)}
                onFocus={(e) => {
                  if (e.target.matches(":focus-visible")) tryColor(c);
                }}
                onBlur={() => tryColor(null)}
                aria-pressed={!theme && c === st.color}
                style={{ background: c, color: c }}
                onClick={() => {
                  tryColor(null);
                  update({ theme: null, color: c });
                }}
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
              onChange={(e) =>
                update({ theme: null, color: e.target.value }, "color")
              }
            />
            自定义颜色
            <i />
            {st.color.toUpperCase()}
          </label>
          <hr />
          <h4>字体大小</h4>
          <div className="typefaces">
            中文 · {st.font === "serif" ? "思源宋体" : "思源黑体"}　西文 ·
            Calibri
            {calibri ? (
              <div>PDF 已启用本机 Calibri</div>
            ) : (
              <>
                <div>PDF 默认使用兼容字体 Carlito</div>
                {window.queryLocalFonts && (
                  <button onClick={enableCalibri}>
                    允许 PDF 使用本机 Calibri
                  </button>
                )}
              </>
            )}
          </div>
          {slider("姓名", "nameSize", 21, 40, 1, " px")}
          {slider("模块标题", "heading", 14, 24, 1, " px")}
          {st.preset && ["titleSize", "dateSize"].map(control)}
          {slider("正文", "size", 11, 18, 0.5, " px")}
          <hr />
          <h4>间距与边距</h4>
          {slider("正文行高", "line", 1.15, 2, 0.05, " 倍")}
          {st.preset && ["itemGap", "entryGap"].map(control)}
          {slider("模块标题上方", "gap", 4, 30, 1, " px")}
          {slider("页面边距", "pad", 18, 60, 1, " px")}
          {st.preset && (
            <>
              <h4>个人信息</h4>
              <div className="layout-picker">
                <label>
                  照片位置
                  <select
                    aria-label="照片位置"
                    value={st.photoPosition}
                    onChange={(e) => update({ photoPosition: e.target.value })}
                  >
                    <option value="left">左侧</option>
                    <option value="right">右侧</option>
                  </select>
                </label>
              </div>
              {["photoWidth", "headerGap"].map(control)}
              <button className="outline" onClick={() => start(-1)}>
                调整校徽大小和位置
              </button>
            </>
          )}
        </aside>
      </main>
      {panel === "audit" && (
        <Audit
          data={data}
          count={count}
          close={() => panelTo("")}
          start={start}
          fit={fit}
        />
      )}
      {panel === "library" && (
        <Library
          data={data}
          close={() => panelTo("")}
          manage={manage}
          commit={commit}
          naming={() => panelTo("name")}
        />
      )}
      {panel === "name" && (
        <Naming data={data} close={() => panelTo("")} commit={commit} />
      )}
      {editor !== null && (
        <Editor
          index={editor}
          targetItem={targetItem}
          caret={caret}
          initial={editor === -1 ? data.person : sections[editor]}
          close={() => edit(null)}
          save={save}
        />
      )}
    </div>
  );
}
const root = createRoot(document.getElementById("root"));
async function startApp(record) {
  const enter = async () => {
    let syncMessage;
    try {
      const { latest, warning } = await synchronize();
      if (latest) record = await library.openDoc(latest.id);
      syncMessage = warning;
    } catch (e) {
      syncMessage = "本地目录读取暂停 · " + e.message;
    }
    root.render(<App record={record} syncMessage={syncMessage} />);
  };
  if (typeof window.showDirectoryPicker === "function") {
    const previous = await workspace();
    if (
      !previous ||
      (previous.root.queryPermission &&
        (await previous.root.queryPermission({ mode: "readwrite" })) !==
          "granted")
    ) {
      root.render(<StartFolder previous={previous} ready={enter} />);
      return;
    }
  }
  await enter();
}
library
  .boot()
  .then(startApp)
  .catch(() =>
    root.render(
      typeof window.showDirectoryPicker === "function" ? (
        <div className="setup-page">
          <section className="setup-box">
            <h1>无法打开本地存储</h1>
            <p>请允许此网站在浏览器中保存数据，再重试。</p>
            <button className="primary" onClick={() => location.reload()}>
              重试
            </button>
          </section>
        </div>
      ) : (
        <App />
      ),
    ),
  );
