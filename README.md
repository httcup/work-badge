# 工牌生成器 · Work Badge Studio

一个画布式的在线工牌编辑器，参考 [XTEINK 工牌](https://www.xteink.cn/tools/work-badge) 制作并增强：

- **画布式编辑**：头像、姓名、职务、公司、编号、二维码都可自由拖动位置、拖动四角缩放；点击选中，方向键微调。
- **二维码**：可开关；支持「自动生成」（输入网址/文字）或「自定义图片」（上传自己的二维码/图片替换）；可调大小、前景/背景色、留白。
- **文字**：姓名、职务、公司、编号，支持单独调整字号、字重、颜色（可跟随主题）。
- 5 套风格模板（经典 / 极简 / 商务 / 创意 / 证件）
- 上传头像 / 选择示例头像
- **一键导出 480 × 800 PNG 图片**

纯静态页面，无需后端，可直接部署到 GitHub Pages。

## 本地运行

```bash
python3 -m http.server 8080
```

浏览器打开 http://localhost:8080 。

## 部署

推送到 GitHub 仓库后，在 Settings → Pages 中选择 `main` 分支 / root 目录即可。

第三方库（已内置于 `vendor/`，MIT 许可）：
- [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator)
- [html2canvas](https://github.com/niklasvh/html2canvas)
