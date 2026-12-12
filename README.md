# 工牌生成器 · Work Badge Studio

一个在线工牌制作工具，参考 [XTEINK 工牌](https://www.xteink.cn/tools/work-badge) 制作并增强：

- 上传头像 / 选择示例头像
- 编辑姓名、职务、公司、编号
- 5 套风格模板（经典 / 极简 / 商务 / 创意 / 证件）
- **全局布局调整**：头像大小与位置、文字大小、间距、边距、整体偏移等
- **二维码**：可开关、编辑内容、调整大小、九宫格快速定位 / 拖拽摆放、自定义颜色
- **一键生成 480 × 800 PNG 图片**

纯静态页面，无需后端，可直接部署到 GitHub Pages。

## 本地运行

```bash
python3 -m http.server 8080
```

浏览器打开 http://localhost:8080 。

## 部署

将本目录内容推送到 GitHub 仓库，在 Settings → Pages 中选择 `main` 分支 / root 目录即可。

第三方库（已内置于 `vendor/`，MIT 许可）：
- [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator)
- [html2canvas](https://github.com/niklasvh/html2canvas)
