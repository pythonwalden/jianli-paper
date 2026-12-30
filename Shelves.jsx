import React, { useState } from "react";
import {
  Clock3,
  Folder,
  FolderPlus,
  Files,
  FolderOpen,
  Pencil,
  Trash2,
} from "lucide-react";
import { fileKey, loadSetting, suggestedRole } from "./resume-files.js";
export function useShelves(docs, fail, disk) {
  const [filter, select] = useState("*"),
    [state, set] = useState(() =>
      loadSetting("jianli.folders", { names: [], files: {} }),
    );
  const recent = loadSetting("jianli.recent", []);
  const role = (d) =>
    disk ? d.source?.role || "" : (state.files[fileKey(d)] ?? suggestedRole(d));
  const roles = [
    ...new Set([...(disk ? disk.names : state.names), ...docs.map(role)]),
  ]
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b, "zh-CN"));
  const counts = new Map();
  for (const d of docs) counts.set(role(d), (counts.get(role(d)) || 0) + 1);
  const latest = docs
    .filter((d) => recent.includes(fileKey(d)))
    .sort((a, b) => recent.indexOf(fileKey(a)) - recent.indexOf(fileKey(b)))
    .slice(0, 10);
  const items =
    filter === "*"
      ? docs
      : filter === "@"
        ? latest
        : docs.filter((d) => role(d) === filter);
  function write(next) {
    try {
      localStorage.setItem("jianli.folders", JSON.stringify(next));
      set(next);
      return true;
    } catch {
      fail("无法保存岗位分类，请检查浏览器存储权限。");
      return false;
    }
  }
  function change(old) {
    const name = prompt(
      old ? "重命名岗位文件夹" : "新建岗位文件夹",
      old || "",
    )?.trim();
    if (!name || name === old) return;
    if (
      roles.includes(name) ||
      ["*", "@", "+", "全部简历", "最近使用", "未分类"].includes(name) ||
      name.length > 32
    ) {
      fail("请使用不同的岗位名称，最长 32 个字。");
      return;
    }
    if (disk && !old)
      return disk
        .update({ from: "", to: name, docs: [], create: true })
        .then((ok) => {
          if (ok) select(name);
        });
    if (old) replace(old, name);
    else if (write({ ...state, names: [...state.names, name] })) {
      select(name);
      return name;
    }
  }
  function replace(old, name) {
    if (disk)
      return disk
        .update({
          from: old,
          to: name,
          docs: docs.filter((d) => role(d) === old),
          whole: true,
          create: !!name,
        })
        .then((ok) => {
          if (ok) select(name);
        });
    const files = { ...state.files };
    for (const id in files) if (files[id] === old) files[id] = name;
    for (const d of docs) if (role(d) === old) files[fileKey(d)] = name;
    const names = state.names.filter((n) => n !== old);
    if (name) names.push(name);
    if (write({ names, files })) select(name);
  }
  const row = (key, label, n, Icon) => (
    <button
      key={key}
      aria-pressed={filter === key}
      title={label}
      onClick={() => select(key)}
    >
      <Icon />
      <span>{label}</span>
      <small>{n}</small>
    </button>
  );
  const tree = (
    <div className="folder-tree" aria-label="简历文件夹">
      {row("*", "全部简历", docs.length, Files)}
      {row("@", "最近使用", latest.length, Clock3)}
      <div className="folder-head">
        岗位文件夹
        <button title="新建岗位文件夹" onClick={() => change()}>
          <FolderPlus />
        </button>
      </div>
      {roles.map((name) =>
        row(
          name,
          name,
          counts.get(name) || 0,
          filter === name ? FolderOpen : Folder,
        ),
      )}
      {row("", "未分类", counts.get("") || 0, Folder)}
    </div>
  );
  const heading = (
    <div className="folder-heading">
      <b>
        {filter === "*"
          ? "全部简历"
          : filter === "@"
            ? "最近使用"
            : filter || "未分类"}
      </b>
      <span>{items.length} 份</span>
      {roles.includes(filter) && (
        <>
          <button title="重命名岗位文件夹" onClick={() => change(filter)}>
            <Pencil />
          </button>
          <button
            title="删除岗位文件夹"
            onClick={() => {
              if (
                confirm(
                  disk
                    ? "删除该岗位文件夹？其中的 JSON 和 PDF 将移回各自的根目录。"
                    : "删除该分类？其中的简历会移至未分类。",
                )
              )
                replace(filter, "");
            }}
          >
            <Trash2 />
          </button>
        </>
      )}
    </div>
  );
  function picker(d) {
    return (
      <label className="move-role" title="移动到岗位文件夹">
        <Folder />
        <select
          aria-label={"岗位分类 · " + d.data.title}
          value={role(d)}
          onChange={(e) => {
            const value = e.target.value;
            if (value === "+") {
              const name = prompt("新建岗位文件夹")?.trim();
              if (!name) return;
              if (
                ["*", "@", "+", "全部简历", "最近使用", "未分类"].includes(
                  name,
                ) ||
                name.length > 32
              )
                return fail("请更换岗位名称，最长 32 个字。");
              if (disk)
                return disk.update({
                  from: role(d),
                  to: name,
                  docs: [d],
                  create: true,
                });
              write({
                names: [...new Set([...state.names, name])],
                files: { ...state.files, [fileKey(d)]: name },
              });
            } else if (disk)
              return disk.update({ from: role(d), to: value, docs: [d] });
            else
              write({
                ...state,
                files: { ...state.files, [fileKey(d)]: value },
              });
          }}
        >
          <option value="">未分类</option>
          {roles.map((n) => (
            <option key={n}>{n}</option>
          ))}
          <option value="+">＋ 新建岗位文件夹</option>
        </select>
      </label>
    );
  }
  return { tree, heading, picker, items, select, filter };
}
