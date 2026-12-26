# Vault 42 · 模块化多文件项目

由单文件 `vault42.html` 拆分而来，保留原有全部功能（统一 3D 避难所、正交/透视切换、第一人称漫游、4.00m 净宽 / 4.50m 总宽 / 0.25m 共墙合并、1.60m 人物比例、区域地图画布、图鉴、艾莲 SVG 与希儿角色）。

## 目录结构

```text
vault42-project/
├── index.html                  # 主入口（已精简）
├── css/
│   ├── main.css                # 全局布局、顶栏/底栏、横屏适配
│   └── modals.css              # 3D 弹窗、第一人称 HUD、地图、图鉴样式
├── js/
│   ├── 01-config.js            # 房间/武器/服装/任务配置与音效
│   ├── 02-state-sim.js         # 状态、操作、午餐盒、资料卡与模拟循环
│   ├── 03-render-2d.js         # Canvas 2D 天空、岩壁与房间兜底绘制
│   ├── 04-engine-3d.js         # Three.js 3D 场景、房间建模、1.60m 人物与 GLB 导入
│   ├── 05-fps-camera.js        # 第一人称 3D 视角漫游
│   ├── 06-inline-3d-dwellers.js # 正交/透视合成、艾莲 SVG 与角色叠加
│   ├── 07-ui-input.js          # UI 面板与触摸/鼠标输入
│   ├── 08-world-map.js         # 可平移缩放的区域地图 Canvas 与按钮绑定
│   ├── 09-loop-codex.js        # 主循环与图鉴系统
│   └── 10-seele-character.js   # 希儿资源与角色初始化（已独立分离）
└── assets/                     # 后续外置 .glb / .webp / Spine / 音频目录
```

## 运行方式
- 直接双击 `index.html` 即可运行（无需打包构建）；
- 或在目录内运行本地静态服务器（如 `python3 -m http.server 8080`），方便后续通过 `fetch` 按需加载 `assets/` 中的 `.glb` 与图片。
