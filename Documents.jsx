import React, { useEffect, useState } from "react";
import {
  X,
  Plus,
  Upload,
  Download,
  Trash2,
  History,
  Copy,
  Pencil,
  ArchiveRestore,
} from "lucide-react";
import * as lib from "./library";
import { useShelves } from "./Shelves.jsx";
import { chooseRoot } from "./StartFolder";
import { workspace, changeRole, diskRoles } from "./original";
import { pdfFolder } from "./destination";
import { FolderOpen } from "lucide-react";
import {
  exclusive,
  openWorkspace,
  catalogIds,
  syncFolder,
  synchronize,
  enableSync,
  stopSync,
} from "./sync";
export function Modal({ title, close, children, wide = false }) {
  useEffect(() => {
    const key = (e) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [close]);
  return (
    <div className="shade">
      <div
        className={"dialog " + (wide ? "wide" : "")}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <header>
          {title}
          <button autoFocus aria-label="关闭" onClick={close}>
            <X />
          </button>
        </header>
        {children}
      </div>
    </div>
  );
}
export function Naming({ data, close, commit }) {
  const supported = typeof window.showDirectoryPicker === "function";
  const [folder, select] = useState(undefined);
  const [changed, change] = useState(false);
  const [error, fail] = useState("");
  useEffect(() => {
    if (supported)
      pdfFolder()
        .then(select)
        .catch(() => {
          select(null);
          fail("读取保存位置失败，请重新选择文件夹。");
        });
  }, [supported]);
  async function pick() {
    try {
      const dir = await window.showDirectoryPicker({
        id: "resume-downloads",
        mode: "readwrite",
        ...(folder ? { startIn: folder } : {}),
      });
      select(dir);
      change(true);
      fail("");
    } catch (e) {
      if (e.name !== "AbortError")
        fail("无法访问该文件夹，请选择可写入的普通文件夹。");
    }
  }
  const [cfg, set] = useState({
    title: data.title,
    pattern: data.pattern || "{简历名}",
    role: data.role || "",
    company: data.company || "",
    degree: data.degree || "",
  });
  const fields = {
    title: "简历名称",
    role: "应聘岗位",
    company: "目标公司",
    degree: "学历",
    pattern: "下载文件名规则",
  };
  return (
    <Modal title="命名与下载" close={close}>
      <div className="fields">
        <div className="destination">
          <b>PDF 默认保存位置</b>
          <div>
            <FolderOpen />
            <span>{folder?.name || "浏览器默认下载位置"}</span>
            {supported && (
              <button disabled={folder === undefined} onClick={pick}>
                {folder ? "更换文件夹" : "选择文件夹"}
              </button>
            )}
            {folder && (
              <button
                onClick={() => {
                  select(null);
                  change(true);
                  fail("");
                }}
              >
                恢复默认
              </button>
            )}
          </div>
          <small>
            {supported
              ? "适用于本浏览器中的所有简历。重名文件自动编号，临时更换位置可用「另存为」。"
              : "此浏览器不支持记住文件夹，可在浏览器下载设置中开启每次询问保存位置。"}
          </small>
          {error && (
            <p role="alert" className="danger">
              {error}
            </p>
          )}
        </div>
        {Object.entries(fields).map(([k, v]) => (
          <label key={k}>
            {v}
            <input
              value={cfg[k]}
              onChange={(e) => set({ ...cfg, [k]: e.target.value })}
            />
          </label>
        ))}
        <div className="chips">
          {["简历名", "姓名", "岗位", "公司", "学校", "学历"].map((k) => (
            <button
              key={k}
              onClick={() =>
                set({
                  ...cfg,
                  pattern:
                    (cfg.pattern ? cfg.pattern + "-" : "") + "{" + k + "}",
                })
              }
            >
              {k}
            </button>
          ))}
        </div>
        <button
          onClick={() =>
            set({ ...cfg, pattern: "{姓名}-{岗位}-{公司}-{学校}-{学历}" })
          }
        >
          使用求职命名规则
        </button>
        <p className="file-preview">{lib.filename({ ...data, ...cfg })}</p>
        <small>留空的字段会跳过。公司、岗位和学历仅用于文件命名。</small>
      </div>
      <footer>
        <i />
        <button
          className="primary"
          onClick={async () => {
            if (changed) {
              try {
                await pdfFolder(folder);
              } catch {
                fail("未能记住文件夹，请检查浏览器的本地存储权限。");
                return;
              }
            }
            if (
              Object.entries(cfg).some(
                ([k, v]) =>
                  v !== (data[k] ?? (k === "pattern" ? "{简历名}" : "")),
              )
            )
              commit(cfg);
            close();
          }}
        >
          保存
        </button>
      </footer>
    </Modal>
  );
}
export function Library({ data, close, manage, commit, naming }) {
  const [local, setLocal] = useState(false);
  const [more, showMore] = useState(false);
  const [folder, setFolder] = useState(null);
  const [paused, pause] = useState(false);
  const [jobNames, setJobNames] = useState([]);
  const [pending, setPending] = useState(false);
  const [ids, setIds] = useState(null);
  const [docs, set] = useState([]),
    [tab, choose] = useState("简历"),
    [error, fail] = useState("");
  async function reload() {
    try {
      const dir = await syncFolder();
      setFolder(dir);
      setLocal(!!(await workspace()));
      setJobNames(await diskRoles());
      if (dir) {
        const { warning } = await synchronize();
        fail(warning || "");
        pause(false);
      }
    } catch (e) {
      pause(true);
      fail("同步暂停 · " + e.message);
    }
    try {
      setIds(await catalogIds());
      set(await lib.list());
    } catch {
      fail("读取本地简历失败，可先导出当前简历。");
    }
  }
  useEffect(() => {
    reload();
    function refreshOnReturn() {
      if (!document.hidden) reload();
    }
    document.addEventListener("visibilitychange", refreshOnReturn);
    window.addEventListener("focus", refreshOnReturn);
    return () => {
      window.removeEventListener("focus", refreshOnReturn);
      document.removeEventListener("visibilitychange", refreshOnReturn);
    };
  }, []);
  async function linkDirectory(replace = false, direct = false) {
    setPending(true);
    try {
      const dir =
        local && replace
          ? await chooseRoot()
          : (!replace && folder) ||
            (await window.showDirectoryPicker({
              id: direct || local ? "jianli-folder" : "jianli-versions",
              mode: "readwrite",
            }));
      if (direct || local) {
        if (!(local && replace)) await openWorkspace(dir);
      } else await enableSync(dir);
      setFolder(dir);
      setLocal(!!(await workspace()));
      setJobNames(await diskRoles());
      const { latest, warning } = await synchronize();
      pause(false);
      fail(warning || "");
      if (latest && !warning) await manage(() => lib.openDoc(latest.id));
      else {
        setIds(await catalogIds());
        set(await lib.list());
      }
    } catch (e) {
      if (e.name !== "AbortError")
        fail(e.message || "请检查文件夹和访问权限。");
    } finally {
      setPending(false);
    }
  }
  const current = lib.current();
  const refresh = async (fn) => {
    try {
      const doc = await fn();
      if (doc?.id !== current.id) return doc;
      set(await lib.list());
    } catch {
      fail("此简历已在其他窗口更新，请重新打开简历库。");
    }
  };
  const selected = docs.find((x) => x.id === current?.id);
  const home = tab === "简历",
    trash = tab === "回收站";
  const other = tab === "其他版本";
  const selectedIds = ids && new Set(ids);
  const matching = docs.filter((d) =>
    trash
      ? d.deleted
      : !d.deleted && (!selectedIds || selectedIds.has(d.id) !== other),
  );
  async function updateRoles(action) {
    if (pending) return false;
    setPending(true);
    try {
      await exclusive(() => changeRole(action));
      await reload();
      return true;
    } catch (e) {
      await reload();
      fail(e.message || "无法修改岗位目录");
      return false;
    } finally {
      setPending(false);
    }
  }
  const shelves = useShelves(
    matching,
    fail,
    local ? { names: jobNames, update: updateRoles } : null,
  );
  const items = home ? shelves.items : matching;
  return (
    <Modal title="我的简历" close={close} wide>
      <div className="lib-actions">
        <button
          className="primary"
          onClick={() =>
            manage(() =>
              lib.create(
                lib.blank(),
                local && jobNames.includes(shelves.filter)
                  ? shelves.filter
                  : "",
              ),
            )
          }
        >
          <Plus />
          新建简历
        </button>
        <button
          className="outline"
          aria-expanded={more}
          onClick={() => showMore(!more)}
        >
          更多
        </button>
        {folder && !paused && (
          <span className="synced" title={folder.name}>
            {local ? folder.name + " · 本地" : "✓ 自动同步"}
          </span>
        )}
      </div>
      {typeof window.showDirectoryPicker === "function" &&
        (!local || paused) && (
          <div className="sync-status">
            <span>
              {local
                ? "需要重新授权才能读写原文件"
                : "选择简历根目录，直接读写 JSON 和 PDF 两个子目录。"}
            </span>
            <button
              disabled={pending}
              onClick={() => linkDirectory(!local, true)}
            >
              {local ? "重新授权" : "打开简历文件夹"}
            </button>
          </div>
        )}
      {more && (
        <div className="lib-actions extras">
          {!folder && typeof window.showDirectoryPicker === "function" && (
            <button disabled={pending} onClick={() => linkDirectory()}>
              旧版同步
            </button>
          )}
          <label className="outline">
            <Upload />
            导入 JSON
            <input
              hidden
              type="file"
              accept=".json,application/json"
              onChange={(e) => {
                const f = e.target.files[0];
                if (f) manage(() => lib.importFile(f));
                e.target.value = "";
              }}
            />
          </label>
          <button
            className="outline"
            disabled={!docs.length}
            onClick={() => lib.backup(docs, "简页全部备份")}
          >
            <Download />
            备份全部
          </button>

          {folder && (
            <div className="sync-status">
              <span>{folder.name}</span>
              <button disabled={pending} onClick={() => linkDirectory(true)}>
                更换文件夹
              </button>
              <button
                disabled={pending}
                onClick={async () => {
                  try {
                    await stopSync();
                    if (local) {
                      window.location.reload();
                      return;
                    }
                    setFolder(null);
                    setLocal(false);
                    setIds(null);
                    choose("简历");
                    pause(false);
                    fail("");
                    showMore(false);
                  } catch {
                    fail("未能关闭同步");
                  }
                }}
              >
                {local ? "关闭文件夹" : "停止同步"}
              </button>
            </div>
          )}
        </div>
      )}
      {typeof window.showDirectoryPicker !== "function" && (
        <div className="browser-limit">
          当前浏览器不支持选择目录。草稿仅存在浏览器中，请下载备份。使用桌面版
          Chrome 或 Edge 可同时保存 JSON 和 PDF。
        </div>
      )}
      <div className="lib-tabs">
        {["简历", ...(ids ? ["其他版本"] : []), "历史版本", "回收站"].map(
          (t) => (
            <button key={t} aria-pressed={tab === t} onClick={() => choose(t)}>
              {t}
            </button>
          ),
        )}
      </div>
      <div className="lib-scroll" aria-busy={pending}>
        {error && <p className="danger">{error}</p>}
        {home || trash || other ? (
          <div className={home ? "shelves" : ""}>
            {home && shelves.tree}
            <div className="shelf-main">
              {home && shelves.heading}
              <div className="cards" key={home ? shelves.filter : tab}>
                {items.map((d) => (
                  <div
                    data-snapshot={d.snapshot || undefined}
                    className={
                      "doc-card " + (d.id === current?.id ? "active" : "")
                    }
                    key={d.id}
                  >
                    <button
                      className="doc-open"
                      disabled={trash}
                      onClick={() => manage(() => lib.openDoc(d.id))}
                    >
                      <div
                        className="mini"
                        style={{ "--mini": d.data.style.color }}
                      >
                        {d.data.person.name || "姓名"}
                        {d.data.sections
                          .filter((s) => !s.hidden)
                          .slice(0, 3)
                          .map((s, i) => (
                            <div key={i}>{s.title}</div>
                          ))}
                      </div>
                      <div>
                        <b>{d.data.title || "未命名"}</b>
                        <small>
                          {d.id === current?.id ? "当前 · " : ""}
                          {d.source
                            ? d.source.name === d.data.title + ".json"
                              ? ""
                              : d.source.name + " · "
                            : d.snapshot
                              ? "留档 · "
                              : ""}
                          {new Date(d.time).toLocaleString("zh-CN")}
                        </small>
                      </div>
                    </button>
                    <div className="card-actions">
                      {home && shelves.picker(d)}
                      {trash ? (
                        <>
                          <button
                            onClick={() =>
                              manage(() =>
                                refresh(() => lib.recycle(d, "restore")),
                              )
                            }
                          >
                            <ArchiveRestore />
                            还原
                          </button>
                          <button
                            className="danger"
                            onClick={() =>
                              confirm("永久删除该简历及历史版本？无法撤销。") &&
                              manage(() =>
                                refresh(() => lib.recycle(d, "purge")),
                              )
                            }
                          >
                            永久删除
                          </button>
                        </>
                      ) : (
                        <>
                          {!d.snapshot && (
                            <button
                              title="重命名"
                              onClick={() =>
                                manage(async () => {
                                  const title = prompt(
                                    "简历名称",
                                    d.data.title,
                                  )?.trim();
                                  if (!title) return;
                                  return lib.rename(d, title);
                                })
                              }
                            >
                              <Pencil />
                            </button>
                          )}
                          <button
                            title="复制简历"
                            onClick={() =>
                              manage(() =>
                                lib.create(
                                  {
                                    ...d.data,
                                    title: d.data.title + " · 副本",
                                  },
                                  local ? d.source?.role : "",
                                ),
                              )
                            }
                          >
                            <Copy />
                          </button>
                          <button
                            title="导出 JSON"
                            onClick={() =>
                              lib.backup([{ data: d.data }], d.data.title)
                            }
                          >
                            <Download />
                          </button>
                          {!d.source || !d.snapshot ? (
                            <button
                              title="移至回收站"
                              onClick={() =>
                                manage(() =>
                                  refresh(() => lib.recycle(d, "trash")),
                                )
                              }
                            >
                              <Trash2 />
                            </button>
                          ) : null}
                        </>
                      )}
                    </div>
                  </div>
                ))}
                {!items.length && (
                  <p className="empty-shelf">
                    {trash
                      ? "回收站为空"
                      : home && matching.length
                        ? "这里还没有简历。可在「全部简历」中通过卡片上的文件夹菜单移入。"
                        : "暂无简历"}
                  </p>
                )}
              </div>
            </div>
          </div>
        ) : (
          <>
            <p>{data.title} · 最近 20 个版本</p>
            {selected?.history.map((h, i) => (
              <div className="version" key={i}>
                <History />
                <div>
                  {h.data.title}
                  <small>
                    {new Date(h.time).toLocaleString("zh-CN")} ·{" "}
                    {h.data.sections.length} 个模块
                  </small>
                </div>
                <i />
                <button
                  onClick={() => {
                    commit(h.data);
                    close();
                  }}
                >
                  恢复此版
                </button>
                <button
                  onClick={() =>
                    manage(() =>
                      lib.create({
                        ...h.data,
                        title: h.data.title + " · 历史副本",
                      }),
                    )
                  }
                >
                  存为副本
                </button>
              </div>
            ))}
            {!selected?.history.length && (
              <p>保存修改后会自动保留之前的版本。</p>
            )}
          </>
        )}
      </div>
      <footer>
        <small>
          {local
            ? "岗位分类对应本机文件夹，调整分类会同时移动 JSON 和 PDF。"
            : ids
              ? "简历按本地目录显示。网页草稿和旧快照在「其他版本」中。"
              : folder || current?.snapshot
                ? "旧版编辑后自动另存，删除网页简历不影响本地文件。"
                : "只保存在本机。全部备份含历史和回收站，导入会新建副本。"}
        </small>
        <i />
        <button onClick={naming}>命名设置</button>
      </footer>
    </Modal>
  );
}
