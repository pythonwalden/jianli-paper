<p align="center">
  <a href="https://huangzhenyang.cn/resume/"><img src="docs/cover.png" width="100%" alt="简页 Jianli Paper · 为中文技术简历设计的排版工具"></a>
</p>

<p align="center">
  <strong><a href="https://huangzhenyang.cn/resume/">在线编辑 ↗</a></strong> · <a href="https://huangzhenyang.cn/#jianli">排版对比</a> · <a href="docs/guide.md">使用指南</a>
</p>

**简页**是一款开源的中文简历编辑器。边写边实时预览 A4 简历，检查分页后直接下载 PDF。无需注册，草稿保存在浏览器里。授权本地文件夹后，网页和 CLI 可以直接编辑同一份简历。

[![简页编辑器实拍，左侧调整模块顺序，中间预览 A4 纸面，右侧选择配色、字号和间距](preview.png)](https://huangzhenyang.cn/resume/)

## 从第一稿到投递

**01　写经历**　点击纸面直接编辑，拖动模块调整顺序。按岗位整理简历，用「最近使用」继续上次的工作。

**02　调版式**　选择学术宋体、经典求职或现代简约，再单独调整行距、条目和模块间距。可搜索 145 个院校及校区、322 个企业与品牌的配色。校名题字保留原有字形。

**03　检查并导出**　「简历检查」会提示日期、空模块和分页等问题。只多出几行时，用「一页优化」依次微调留白、行距和字号。如果仍放不下，保留原排版。

> **换电脑前记得备份。** 打开「我的简历 → 更多 → 备份全部」。备份含照片、历史版本和回收站内容，请妥善保管。清除浏览器站点数据可能丢失草稿。

## 排版与导出

| 常见问题 | 简页的处理方式 |
| --- | --- |
| 中文、英文和数字混排 | 中文使用思源宋体或黑体，西文优先使用 Calibri，缺少权限或字体时使用 Carlito。 |
| PDF 里的粗体发糊 | 分别嵌入常规与粗体字形，只保留用到的字形。页首链接可以点击，隐藏下划线。 |
| 模块标题落在页尾 | 分页时尽量让标题和首条内容、项目名称和正文一起移动。 |
| 不同岗位的简历互相覆盖 | 浏览器保留最近 20 个历史版本，多窗口编辑冲突时另存副本。 |

## 用 AI 编辑本地简历

[配置简页 MCP](MCP.md) 后，可以直接对 Codex 说「找到后端开发的主简历，把项目经历移到实习前面，保存后逐页检查排版」。25 个工具覆盖岗位分类、编辑、历史恢复和导出。修改时会核对原件版本，并配对保存 JSON 和 PDF。

网页、MCP 和 CLI 读取同一个本地简历目录。MCP 通过本机标准输入输出运行，预览可能向 AI 客户端提供照片和联系方式，使用前请确认数据范围。

## 用 CLI 管理多个版本

首次使用桌面版 Chrome 或 Edge 时，先选择保存位置。选中 D:\我的资料 后，简页会建立 **简历\JSON** 和 **简历\PDF**。直接选择已有的「简历」文件夹会复用原目录。取消选择会留在设置页。浏览器可能要求重新授权。不支持目录选择的浏览器只能保存浏览器草稿和手动下载文件。

在 A4 预览中单击项目可定位条目，双击正文可直接放置光标。点击右上角「保存」或按 **Ctrl + S**（Mac 使用 **⌘ + S**），即可更新同名 JSON 和 PDF。在编辑弹窗中使用快捷键也会提交本次编辑。看到「未保存」时，最近修改只在浏览器草稿里。

CLI 使用同一目录。首次配置时把下面的路径替换为本机路径。

~~~powershell
node cli.mjs catalog "D:\我的资料\简历\JSON"
node cli.mjs versions
~~~

以磁盘上的岗位文件夹为准。例如同一份简历的两个文件分别保存在 `JSON/后端开发/实习.json` 和 `PDF/后端开发/实习.pdf`。未分类简历保存在两个目录的顶层。换浏览器时重新授权同一份「简历」目录即可读取分类。打开或切回网页即可读取磁盘更新。

[查看 CLI 示例与排版参数 →](CLI.md)

## 本地开发

使用 Node.js 22.12+ 和 npm。运行浏览器测试还需要安装 Chrome。

```sh
npm ci
npm run dev -- --port 5187
```

打开 [localhost:5187](http://localhost:5187/)。执行 `npm test` 自动构建并运行 [16 组测试](run-tests.mjs)，覆盖排版、PDF、目录同步、移动端和异常恢复等场景。执行 `npm run build` 后，可把 `dist/` 部署到静态站点。

<details>
<summary><strong>源码导览</strong></summary>

| 功能 | 入口 |
| --- | --- |
| 排版参数与纸面预览 | [typography.js](typography.js) · [Paper.jsx](Paper.jsx) |
| 字体与 PDF 导出 | [latin.js](latin.js) · [pdf.js](pdf.js) |
| 草稿、历史与同步 | [library.js](library.js) · [sync.js](sync.js) |
| 命令行与目录清单 | [cli.mjs](cli.mjs) · [cli-sync.mjs](cli-sync.mjs) |

</details>

## 来源与许可

- 应用代码采用 [MIT](LICENSE)。编辑器头像来自[作者主页](https://huangzhenyang.cn/)，自行发布时可替换 `public/walden.jpg`。示例为虚构求职资料，照片由 AI 生成。
- 院校和校徽素材整理自 [中国高校全景](https://github.com/Magicdover/China-Universities-2026)，保留[原许可](public/badges/LICENSE.txt)。中国石油大学（华东）使用[校方公布的校标](https://www.upc.edu.cn/xygk/xywh/xb1.htm)。校徽和校名横标权利归各高校，供教育经历识别使用。中国矿业大学（北京）和华北电力大学（保定）分别复用对应学校图标。学校标签可自行修订，参考[教育部名单](https://www.moe.gov.cn/srcsite/A22/s7065/200512/t20051223_82762.html)。
- PDF 中文嵌入 [Noto Serif SC](https://github.com/google/fonts/tree/main/ofl/notoserifsc) 或 [Noto Sans SC](https://github.com/google/fonts/tree/main/ofl/notosanssc) 的常规与粗体子集，遵循 [SIL OFL](public/OFL.txt)。无本地字体权限或缺少 Calibri 时，PDF 使用与 Calibri 字宽兼容的 [Carlito](https://github.com/googlefonts/carlito)，遵循 [SIL OFL](public/OFL-Carlito.txt)。网页未安装 Calibri 时也使用 Carlito。
