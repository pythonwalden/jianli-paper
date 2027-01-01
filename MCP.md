# 简页 MCP

通过本机标准输入输出（stdio）让 Codex 直接编辑岗位文件夹里的简历。网页打开同一目录即可读取已保存的版本。[命令行](CLI.md) 仍然可以独立使用。

## 配置

准备 Node.js 22 或更新版本，在仓库目录运行 `npm ci`。渲染优先使用 Chrome，没有安装 Chrome 时运行 `npx playwright install chromium`。以下示例中的两个路径都要换成本机绝对路径。根目录选「简历」，其下应有 JSON 和 PDF 两个子目录。

```powershell
codex mcp add jianli -- node "D:\工具\jianli-paper\mcp.mjs" --root "D:\我的资料\简历"
codex mcp get jianli
```

新开 Codex 会话，先试「列出简历，按岗位展示主简历，先别改动」。其他 MCP 客户端也可使用相同的 node 命令和参数。无需在网页添加连接按钮，无需开放端口。

## 25 个工具

| 操作 | 工具 |
| --- | --- |
| 查找与读取 | `list_resumes`、`get_resume` |
| 文件管理 | `create_resume`、`duplicate_resume`、`rename_resume`、`archive_resume` |
| 岗位与主简历 | `list_roles`、`create_role`、`rename_role`、`move_resume`、`star_resume` |
| 内容编辑 | `update_resume`、`manage_section`、`manage_entry`、`format_text` |
| 排版与图像 | `set_style`、`set_photo`、`set_school` |
| 审阅 | `preview_resume`、`check_resume`、`compare_resume` |
| 历史 | `list_history`、`restore_version` |
| 另行导出 | `export_pdf`、`export_json` |

## 一次修改怎样完成

1. 调用 `list_resumes` 查找目标。用 `get_resume` 传入岗位 `role` 和文件名 `name`。省略文件名则按该岗位的标星读取，空岗位表示未分类。
2. 用最新的 MCP `version` 提交修改。模块和条目从 0 编号。岗位改名使用 `list_roles` 返回的版本。文件改名与修改正文标题是独立操作。
3. 修改内容会生成同名 PDF 并保存 JSON，最多保留 20 条历史。发现 JSON 或 PDF 已变化时，重新读取和比较再决定如何合并。不要混用 CLI 与 MCP 的版本值。
4. 用 `check_resume` 检查后调用 `preview_resume`。页码从 1 开始，单次最多 5 页，长简历可传 `{"role":"后端开发","start":6,"count":5}` 继续查看。另行导出不会覆盖同名目标。

## 隐私与验证

只向受信任的客户端开放简历专用目录。工具会把所选内容返回给客户端，逐页预览可能包含照片和联系方式。上传照片时使用根目录内的相对路径。不要把个人简历或标星文件提交到仓库。

执行 `npm run test:mcp` 会在临时目录启动服务，通过 SDK 逐一调用工具，并验证 CLI 互操作、冲突处理、目录边界和 A4 预览。具体参数示例见 [集成测试](mcp-test.mjs)。
