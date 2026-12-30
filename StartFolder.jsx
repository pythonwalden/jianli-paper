import React, { useState } from "react";
import {
  FolderOpen,
  FileText,
  FileJson,
  ArrowRight,
  LoaderCircle,
} from "lucide-react";
import { openWorkspace } from "./sync";
import { allowFolder } from "./destination";
export async function chooseRoot() {
  const parent = await window.showDirectoryPicker({
    id: "jianli-folder",
    mode: "readwrite",
    startIn: "documents",
  });
  if (["json", "pdf", "简页同步"].includes(parent.name.toLowerCase()))
    throw Error("请选上一级「简历」文件夹，或选择存放它的位置。");
  const root =
    parent.name === "简历"
      ? parent
      : await parent.getDirectoryHandle("简历", { create: true });
  await openWorkspace(root);
  return root;
}
export default function StartFolder({ previous, ready }) {
  const [busy, setBusy] = useState(false),
    [error, fail] = useState("");
  async function select(restore) {
    if (busy) return;
    setBusy(true);
    fail("");
    try {
      if (restore) {
        if (!(await allowFolder(previous.root)))
          throw Error("未获得文件夹读写权限，请重新授权。");
        await openWorkspace(previous.root);
      } else await chooseRoot();
      await ready();
    } catch (e) {
      fail(
        e.name === "AbortError"
          ? "尚未选择位置，请选择文件夹后继续。"
          : e.message || "无法写入，请换一个位置。",
      );
      setBusy(false);
    }
  }
  return (
    <div className="setup-page">
      <section className="setup-box" aria-labelledby="start-title">
        <div className="setup-brand">
          <img src="./walden.jpg" alt="" />
          简页
        </div>
        <h1 id="start-title">
          {previous ? "重新授权简历文件夹" : "简历保存在哪里？"}
        </h1>
        <p>
          {previous
            ? "允许简页继续读写「" + previous.root.name + "」中的文件。"
            : "选择存放简历的位置，我们会自动创建「简历」文件夹。如果已有「简历」文件夹，直接选中它即可。"}
        </p>
        <div className="setup-tree">
          <strong>
            <FolderOpen />
            简历
          </strong>
          <div>
            <FileJson />
            JSON <span>可编辑的简历原件</span>
          </div>
          <div>
            <FileText />
            PDF <span>可直接投递的文件</span>
          </div>
        </div>
        <p>保存时会同时更新两份同名文件。简历和照片仅保存在本机。</p>
        {error && (
          <p role="alert" className="danger">
            {error}
          </p>
        )}
        <button
          className="primary"
          autoFocus
          disabled={busy}
          onClick={() => select(!!previous)}
        >
          {busy ? (
            <>
              <LoaderCircle className="spinning" />
              正在打开…
            </>
          ) : (
            <>
              {previous ? "重新授权" : "选择保存位置"}
              <ArrowRight />
            </>
          )}
        </button>
        {previous && (
          <button disabled={busy} onClick={() => select(false)}>
            更换保存位置
          </button>
        )}
      </section>
    </div>
  );
}
