# 压缩包上传目录（`uploads/`）

将需要读取或解包的 `.zip` 文件放入本目录并推送到 GitHub 即可。

## 使用说明
1. 先点击聊天中的 **GitHub** 按钮，将本目录同步到你的 GitHub 仓库。
2. 在 GitHub 网页端的 `uploads/` 目录下点击 **Add file → Upload files** 上传 `.zip` 文件（网页端建议单个文件小于 25 MB；Git 推送上限 100 MB）。
3. 同步回 AI Studio 后，告诉我文件名，我会直接读取并解压检查里面的内容。

> 本目录位于 `public/` 和 `src/` 之外，不会被 Vite 打包或被 PWA 缓存到前端构建产物中。
