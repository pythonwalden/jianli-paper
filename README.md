<p align="center">
  <a href="https://huangzhenyang.cn/resume/"><img src="docs/cover.png" width="100%" alt="简页 Jianli Paper · 为中文技术简历设计的排版工具"></a>
</p>

<p align="center">
  <strong><a href="https://huangzhenyang.cn/resume/">在线编辑 ↗</a></strong>　·　<a href="https://huangzhenyang.cn/#jianli">对比三套排版</a>　·　<a href="docs/guide.md">使用指南</a>　·　<a href="CLI.md">CLI 文档</a>
</p>

**简页**是一款开源的中文简历编辑器。边写边实时预览 A4 简历，检查分页后直接下载 PDF。无需注册，简历和照片保存在你的浏览器里。

[![简页编辑器实拍，左侧调整模块顺序，中间预览 A4 纸面，右侧选择配色、字号和间距](preview.png)](https://huangzhenyang.cn/resume/)

## 从第一稿到投递

**01　写经历**　点击纸面直接编辑，拖动模块调整顺序。投不同的岗位时，可以复制一份简历，隐藏不相关的经历。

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

## 用 CLI 管理多个版本

网页可以独立使用。如果习惯在终端里改简历，或希望 Codex 直接编辑 JSON，可以让网页读取同一个本地同步目录。

在项目根目录运行以下命令。把示例路径换成自己的私有目录。

```powershell
node cli.mjs sync "D:\我的简历\简页同步"
node cli.mjs catalog "D:\我的简历"
node cli.mjs versions
```

在桌面版 Chrome 或 Edge 打开「我的简历 → 开启同步」，选择上面的 **简页同步** 子目录。以后打开或切回网页，就能看到 CLI 保存的版本。

- **简历** 显示原件目录顶层的单份简历 JSON。命令行移除简历时，原件移入「历史归档」。
- **其他版本** 保留网页草稿和浏览器已读入的旧快照。通过文件管理器增删原件后，运行 `node cli.mjs versions` 刷新清单。

[查看 CLI 示例与排版参数 →](CLI.md)

## 本地开发

使用 Node.js 22.12+ 和 npm。运行浏览器测试还需要安装 Chrome。

```sh
npm ci
npm run dev -- --port 5187
```

打开 [localhost:5187](http://localhost:5187/)。执行 `npm test` 自动构建并运行 [12 组测试](run-tests.mjs)，覆盖排版、PDF、目录同步、移动端和异常恢复等场景。执行 `npm run build` 后，可把 `dist/` 部署到静态站点。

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
