# 图片盲盒 Photo Blind Box

图片盲盒是一个照片动态揭晓工具。用户上传一张图片后，系统会生成一段三秒钟的拆盲盒动画：画面先以模糊马赛克隐藏，再按先慢后快的节奏逐步清晰，最后完整展示原图，并可导出为动态盲盒制作包。

## 功能

- 上传 JPG、PNG、WebP 等常见图片格式
- 自动完整适配竖版画布，避免直接裁切图片主体
- 使用原图生成模糊背景，补齐不同图片比例留下的空白区域
- 生成三秒先慢后快的马赛克揭晓动画
- 在浏览器中播放预览
- 导出图片盲盒包，包含封面图、动态视频和配对元数据

## 本地运行

```powershell
cd E:\codex\live-photo-reveal
npm run dev
```

然后打开：

```text
http://localhost:4173
```

如果端口被占用，可以指定新端口：

```powershell
$env:PORT=4174
npm run dev
```

## 导出内容

导出的 `zip` 包包含：

- `cover.jpg`：最终封面图
- `motion.mp4` 或 `motion.webm`：三秒拆盒视频，取决于浏览器支持
- `live-photo.json`：配对元数据和 assetIdentifier
- `README.txt`：后续接入说明

当前版本导出的是 Live Photo 制作包。要成为 iOS 相册可识别的原生 Live Photo，还需要将同一个 `assetIdentifier` 写入静态图和视频的 Apple/QuickTime 元数据，并通过 iOS App、快捷指令或服务端转码链路导入。

## 技术说明

项目使用原生 HTML、CSS 和 JavaScript 构建，无需前端框架。动画通过 Canvas 渲染，视频通过浏览器的 `MediaRecorder` 和 `canvas.captureStream()` 生成。
