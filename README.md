# 简页 · Jianli Paper

[在线编辑](https://huangzhenyang.cn/resume/) · [源码](https://github.com/pythonwalden/jianli-paper)

用一套 A4 模板按模块编辑简历，选用 145 套高校配色或 322 套企业与品牌配色，保留原色校名横标，可另存为 PDF。无需注册。

![简页编辑器，左侧管理模块，中间预览 A4 简历，右侧调整样式](preview.png)

## 专属配色

在「样式设置」里打开「高校」或「企业」。可搜索 145 个院校及校区和 322 个企业与品牌，按行业筛选。选中配色后，姓名、分区标题、标签、底纹和 PDF 一起更新，学校和个人信息保持不变。点「完成」返回，点普通色块退出专属配色。

高校配色参考校徽并手动调整，哈工大蓝采用[校方手册](https://zri.hit.edu.cn/_upload/article/files/98/51/0533957a4593ace7556731065e61/375a362f-fbc3-4fc2-ba9e-2a62ab40d890.pdf#page=14)中的 #005375。企业选取参考[中国互联网协会报告](https://www.isc.org.cn/profile/2025/12/29/f531871d-ded7-4502-bb26-6d829f12707a.pdf#page=32)，另收录机器人、半导体、汽车、金融等行业。配色为简历设计参考，未经各机构逐一认证。亮色用于装饰，文字自动加深。

## 写第一份简历

1. 打开示例，点击左侧「从空白简历开始」或直接修改示例。点击顶部文件名可更改下载名称。
2. 点击基本信息，上传证件照并搜索页眉校徽。照片会自动居中裁切为 4∶5。页眉提供 25 所学校的[原版校名横标](wordmarks.json)，其余默认仅显示校徽。可自行上传带校徽的 PNG、JPEG 或 WebP 横标，保留原色和比例。更换学校会移除自定义横标。
3. 在教育经历里选择院校，按需开关 985、211、双一流、C9 标签。页眉学校可以独立设置。未收录的学校可直接填写名称。
4. 拖动左侧手柄排序，点击眼睛隐藏模块。用「添加模块」新建自定义内容。描述中用 `**重点**` 加粗，行首用 `- ` 列点。
5. 在样式面板调节配色、字号和间距，预览分页后下载 PDF。手机上用顶部的「模块」和「样式」打开面板。

点击「下载 PDF」按浏览器默认设置保存。用「另存为」可选择文件夹和文件名，手机上为文件夹图标。需要支持 [showSaveFilePicker](https://developer.mozilla.org/en-US/docs/Web/API/Window/showSaveFilePicker) 的浏览器及 HTTPS 或 localhost。不支持时请在浏览器下载设置中开启每次询问位置。

编辑器仅保存当前一份简历。表单点保存后写入当前浏览器的 localStorage。不会将表单内容或照片发往服务器。清除站点数据、切换设备或使用隐私窗口可能丢失草稿。公用电脑请在使用后清除草稿。首次导出需要加载站内中文字体，部分生僻字、emoji 可能无法显示，请检查成品。

## 本地运行

需要 Node.js 22.12+ 和 npm。

```sh
npm ci
npm run dev -- --port 5187
```

另开终端执行 `npm test`，使用本机 Chrome 测试学校素材、表单编辑、保存恢复、跨页下载和手机菜单。截图和 PDF 写入已忽略的 tmp 目录。执行 `npm run build` 后，将 dist 内容部署到静态网站目录，访问路径以 / 结尾。

## 来源与许可

- 应用代码采用 [MIT](LICENSE)。示例为虚构求职资料，照片由 AI 生成。
- 院校和校徽素材整理自 [中国高校全景](https://github.com/Magicdover/China-Universities-2026)，保留[原许可](public/badges/LICENSE.txt)。校徽和校名横标权利归各高校，供教育经历识别使用。中国矿业大学（北京）和华北电力大学（保定）分别复用对应学校图标。学校标签可自行修订，参考[教育部名单](https://www.moe.gov.cn/srcsite/A22/s7065/200512/t20051223_82762.html)。
- PDF 字体为 [Noto Sans SC](https://github.com/google/fonts/tree/main/ofl/notosanssc) 常规字重子集，遵循 [SIL OFL](public/OFL.txt)。
