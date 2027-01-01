# 避难所 42 号 · 功能与 UI 优化 PRD v6

> **文档版本**：v2.6.1（对齐原生横屏版 `shelter-main (2)` 代码基线）  
> **适用代码基线**：`index.html` → `/src/main.ts` → `src/runtime/vault-runtime.js`、`src/render3d/engine.js`、`src/render3d/rooms/world.js`、`src/render3d/rooms/room-adapter.js`、`css/main.css`、`css/modals.css`、`vite.config.ts`。  
> **重要约束**：
> - 新版已彻底移除 `#app.force-landscape` 并启用原生 `@media (orientation: landscape)` + `#portraitGuard`（`index.html:689`、`css/main.css:1481-1496`），**严禁在任何新增或修改的样式中重新引入 `.force-landscape` 选择器**。
> - 仓库中存在旧目录 `js/*.js`（未被 `index.html` 直接引用），所有实现请只针对实际生效的上述文件。

## 变更总览

| 编号 | 优先级 | 模块 | 核心改动 | 涉及文件 |
| --- | --- | --- | --- | --- |
| **PRD6-00** | **P0** | 居民档案弹窗 `#dwellerCardModal` | 收缩左侧角色画像至红框宽度，底部按绿线与右侧「SPECIAL 属性」卡片底边严格水平对齐；基础信息/状态/数值整合进右侧空白列 + 下方通栏的 L 型蓝框区域 | `src/runtime/vault-runtime.js:2606-2700`、`css/main.css:660-750, 896, 1064, 1123-1204` |
| **PRD6-01** | P1 | 房间检视面板 `#inspector` | 「3D 检视」简化为纯图标移至「房间名 + P等级」右侧；「升级」移至 `×` 关闭按钮左侧；底部仅保留「拉闸断电（左）」与「拆除（右）」 | `index.html:257-263`、`src/runtime/vault-runtime.js:7772-7878`、`css/main.css` |
| **PRD6-02** | P1 | 居民列表 `.dw-card` | 在红框指定区域（卡片左侧）新增居民角色头像 | `src/runtime/vault-runtime.js:2443, 8253-8287`、`css/modals.css:3744-3760, 3874` |
| **PRD6-03** | P1 | 第一人称操控 `#fpsMovePad` | 将 4 方向离散按键改为连续 360° 虚拟摇杆移动 | `index.html:438-445`、`css/modals.css:93-104`、`src/runtime/vault-runtime.js:5609-5620` |
| **PRD6-04** | P2 | 大门上方 3D 屋顶立体装饰 | 新增圆形 `H` 直升机停机坪（含四周低矮护栏）与自动旋转的屋顶通风换气装置 | `src/render3d/rooms/world.js`、`src/render3d/engine.js` |
| **PRD6-05** | P1 | 3D 剖面房间黄框异常排查 | 排查修复夜间/断电房间正面的悬浮半透明暗蓝方块（核心嫌疑为 `attachRoomBlackoutOverlay3D` 遮罩及透明排序） | `src/render3d/engine.js:912-985, 1091-1093`、`src/render3d/rooms/room-adapter.js:140-143, 275` |

---

## 0. 居民档案 UI 布局优化 [P0]（PRD6-00）

对应截图：`IMG_9678.heic`（红框 + 绿线基准）、`IMG_9679.heic`（蓝色 L 型信息区）。

### 现状问题
- 左侧角色画像容器 `.dc-portrait-stage`（`css/main.css:679, 1130`）横向撑满整个左栏（`width: 100%`），导致人物两侧大面积空蓝留白。
- 角色基础信息卡片 `.dc-meta-card`（`src/runtime/vault-runtime.js:2611`、`css/main.css:732, 1133`）被压在画像正下方，造成整个左栏纵向偏高、底部内容（如预计日耗「粮/水」）被裁切或需要纵向滚动，且左右两栏底部对齐线参差不齐。

### 目标布局与规范
1. **角色画像展示区（图 1 红色方框）**：
   - **尺寸与定位**：将左侧 `.dc-portrait-stage` 规范收缩至左侧紧凑区域（仅包裹角色立绘本体，避免横向撑满左栏，建议采用接近正方形或竖向半身比例，例如原生横屏矮屏下固定/上限宽度约 `120–148px`、`flex-shrink: 0`）。
   - **内容适配**：内部 `.cdx-portrait-img` / `.dc-portrait-svg` 使用 `object-fit: contain; object-position: bottom center;`，保证角色头顶不被裁切、肩膀不贴死边框，同时保留传说（`#facc15`）/ 男（`#60a5fa`）/ 女（`#f472b6`）边框配色。
   - **垂直对齐（图 1 绿色基准线）**：通过 Grid / Flex 对齐约束，使画像框底边（及左侧信息容器底边）与右侧「SPECIAL 属性」卡片（`.dc-special-card`）的底边**严格保持同一水平基准线**。
2. **角色信息与状态区（图 2 蓝色 L 型区域）**：
   - **布局重构**：将 `.dc-meta-card` 的信息拆解整合进蓝框划定的 **L 型区域**：
     - **上段（立绘右侧空白列）**：展示核心身份与实时状态——角色姓名（含传说星标/性别符号）、等级（`Lv.`）、所属岗位/房间、心情/状态百分比。
     - **下段（立绘下方通栏区域，与右侧装备槽底区视觉协调）**：展示血量条与数值（`HP`）、经验条与数值（`EXP`）、预计日耗（粮/水）以及异常/饥饿/辐射等辅助状态。
   - **实现建议**：可将 `.dc-left-col` 改为嵌套网格（上排：`[画像框 | 身份摘要列]`；下排：`跨两列的状态数值条/日耗区`），或与右侧 `.dc-special-card` 共享同一行高基线（如 CSS Grid `grid-template-rows: auto auto`），确保在桌面端与原生横屏矮屏下都能严格对齐。
3. **空间收益与防溢出**：
   - 消除左栏大面积无意义留白，收紧 `.dc-modal-card` 上半区纵向高度。
   - 确保常用横屏手机（如 `360px–430px` 视口高度）打开居民档案时，无需滚动即可完整看到：**头像、姓名、等级、岗位、心情、HP、EXP、预计日耗、SPECIAL 雷达图与条形图、4 格装备槽以及底部 5 个操作按钮**。

### 涉及位置（已对齐新版）
- `src/runtime/vault-runtime.js:2606-2700`（`.dc-split-row`、`.dc-left-col`、`.dc-portrait-stage`、`.dc-meta-card`、`.dc-special-card`、`.dc-gear-row`）
- `css/main.css:660`（`.dc-split-row`）、`679`（`.dc-portrait-stage`）、`732`（`.dc-meta-card`）、`896`（`.dc-special-card`）、`1123-1143`（原生 `@media (orientation: landscape)` 矮屏规则块，**勿使用 `.force-landscape`**）

### 验收标准
- 左侧画像宽度明显收窄至人物轮廓舒适范围，无左右大面积空框。
- 画像框/左侧信息区底边与右侧「SPECIAL 属性」卡片底边严格水平对齐（像素误差 ≤ 1px）。
- 姓名、Lv.、所属岗位、心情百分比、HP、EXP、预计日耗（粮/水）全部清晰完整可见，无文本裁切或遮挡。

---

## 1. 房间检视面板布局重组（PRD6-01）

对应截图：`IMG_9680.png`。

### 现状问题
- 标题栏左侧仅显示「宿舍 P2」，右侧仅一个 `×` 关闭按钮。
- 底部按钮区同时堆放了「3D 检视」「拉闸断电」「升级 (336)」「拆除」4 个按钮，视觉拥挤且「拆除」独占一行过于显眼。

### 目标布局与交互
1. **标题栏（`.insp-head`）**：
   - 左侧组：`房间图标 + 房间名 + 状态角标（已拉闸/限电断） + P等级徽章 + [3D 检视纯图标按钮]`（`#btnInspElev3D`）。
     - 「3D 检视」去掉文字，仅保留立方体图标（`vt.icon('cube')`），补齐 `title="3D 检视"` 和 `aria-label="3D 检视"`，点击热区不小于 `28×28px`。
   - 右侧组：`[升级 (费用)]` 按钮（`#btnInspUpgrade`）紧挨在 `×` 关闭按钮（`#btnCloseInsp`）左侧。
     - 若房间无升级项（如已满级）则隐藏该按钮；瓶盖不足时保持 `disabled` 态。
     - 窄屏横屏下保证与房间名不重叠、不换行。
2. **底部操作区（`.insp-btns`）**：
   - 对非生产/普通功能房间，仅保留一行两个等宽按钮：
     - 左侧：`拉闸断电` / `合闸供电`（`#btnInspBreaker`）
     - 右侧：`拆除`（`#btnInspDestroy`）
   - 若为有产出/加速逻辑的房间（如发电厂、净水站、餐厅），「收集」「极速生产」等专属功能按钮保留在上方功能行，底层始终保持「拉闸断电（左）/ 拆除（右）」对称收尾。
3. **涉及位置（已对齐新版）**：
   - `index.html:257-263`：在 `#inspector .insp-head` 右侧预留头部操作槽位（或由 `renderInspector()` 动态注入）。
   - `src/runtime/vault-runtime.js:7772-7878`（`renderInspector()`）：同步覆盖 `cfg.produces` 分支与普通房间分支，统一绑定 `#btnInspElev3D`、`#btnInspUpgrade`、`#btnInspBreaker`、`#btnInspDestroy` 事件（防止 DOM 重绘后事件丢失）。

### 验收标准
- 打开宿舍等任意房间检视面板：标题行依次为「图标 宿舍 P2 [立方体图标] …… [↑ 升级 (336)] [×]」。
- 底部仅剩两个并排按钮：左「拉闸断电」、右「拆除」，且文字不换行、不溢出面板。

---

## 2. 居民列表卡片新增角色头像（PRD6-02）

对应截图：`IMG_9681.heic`。

### 需求说明
在居民列表弹窗的每个居民卡片（`.dw-card`）左侧红框位置，嵌入**角色头像**。

### 设计与实现
1. **复用已有立绘/头像渲染管线**：
   - 代码中已有居民 SVG 头像/立绘生成逻辑（`src/runtime/vault-runtime.js:2443` 的 `.dc-portrait-svg`）。
   - 抽取轻量复用函数（如 `renderDwellerMiniAvatar(d)`），输出固定尺寸、裁剪居中的圆形或圆角矩形头像（推荐 `44×44px` 或 `48×48px`，原生横屏矮屏下 `40×40px`），按性别/传说稀有度显示边框色（传说 `#facc15`、男 `#60a5fa`、女 `#f472b6`）；若有 Spine/GLB 自定义头像则优先使用对应静态缩略图或回退 SVG。
2. **卡片排版调整（已对齐新版）**：
   - `src/runtime/vault-runtime.js:8253-8287`、`css/modals.css:3744-3760` 及矮屏规则 `css/modals.css:3874`。
   - 将 `.dw-card` 上部改为左右两栏 Flex/Grid 布局：左侧为固定宽度头像容器（`.dw-avatar`，`flex-shrink: 0`），右侧为姓名/等级/所在房间 + 血条 + SPECIAL 属性条 + 装备行。
   - 底部「档案/装备」「调派」「治疗」「接收」操作按钮仍保持整行对齐在卡片下方，确保信息密度不挤爆。

### 验收标准
- 居民列表中全部居民（含普通居民、传说/联动角色）左侧均正确显示对应外观的头像，无拉伸变形或遮挡姓名与 S/P/E/C/I/A 数值。
- 横屏矮屏下列表滚动顺畅，卡片高度保持紧凑一致。

---

## 3. 第一人称视角方向键改为虚拟摇杆（PRD6-03）

对应截图：`IMG_9682.png`。

### 现状问题
`index.html:438-445` 的 `#fpsMovePad` 使用 4 个离散按钮（`▲ ◀ ▼ ▶`），在手机端无法斜向走动、切换方向需要反复抬指，手感僵硬。

### 目标设计
1. **视觉与结构**：
   - 将 `#fpsMovePad`（`css/modals.css:93`）替换为圆形半透明底座（建议直径 `96–112px`，矮屏横屏 `88px`）+ 可拖拽摇杆圆帽（直径 `40–44px`），带轻微十字方向刻度与激活高亮。
   - 定位保留在左下角安全区内，不遮挡底部 `#fpsRoomStrip` 房间快捷条。
2. **交互逻辑（已对齐新版）**（`src/runtime/vault-runtime.js:5609-5620`）：
   - 原生横屏下无需再做 `rotate(90deg)` 增量翻转，直接使用 `e.clientX` / `e.clientY`。
   - 使用 Pointer Events（`pointerdown` / `pointermove` / `pointerup` / `pointercancel`）配合 `setPointerCapture`，支持多指操作（左手推摇杆移动，右手同时在 `#fpsCanvasHost` 拖动环顾视角互不冲突）。
   - 计算相对底座中心的偏移向量 `(dx, dy)`，限制在最大半径 `R` 内；设置约 `12%` 死区防止微抖。
   - 输出归一化连续向量 `(moveX, moveY)`（范围 `[-1, 1]`）驱动第一人称前后左右任意 360° 移动，并根据推杆幅度线性调节移动速度（轻推慢走、推满全速）。
   - 松手后摇杆圆帽自动回弹归零，`moveX = moveY = 0`。
   - 桌面端保留键盘 `WASD` / 方向键移动逻辑不受影响。
   - 样式设置 `touch-action: none; user-select: none;`。

### 验收标准
- 手机端可任意 360° 斜向平滑行走，支持轻推慢走、推满全速；松手立即停住并回中。
- 左手持续移动时，右手同时旋转视角无断触、无抢指针现象。

---

## 4. 避难所大门上方 3D 屋顶立体装饰（PRD6-04）

对应截图：`IMG_9683.png`。  
（`src/render3d/` 目录在新版中未发生改动，路径与行号完全一致。）

### 现状问题
从 3D 俯视/斜视角看，避难所大门上方的长条屋顶表面几乎是一块大面积纯深灰平面，缺乏层次感和建筑立体感。

### 新增装饰元素（`src/render3d/rooms/world.js` & `src/render3d/engine.js`）
1. **圆形直升机停机坪（Helipad）**：
   - **位置**：位于大门建筑屋顶中部偏右平坦区域，确保不遮挡左侧电梯机房（`hoist`）和地面道路。
   - **几何与材质**：
     - 略高于屋顶表面的圆形混凝土/金属基座台面（厚度 `0.06–0.10`，增加轮廓立体感）。
     - 使用 Canvas 动态贴图绘制高辨识度停机坪标线：外圈警戒黄/白双环 + 中心粗体 **`H`** 标志（可带轻微做旧磨损纹理，贴合废土复古画风）。
     - 四周边缘增设**低矮安全护栏**（支柱 + 顶/中横杆，材质与现有工业钢栏杆一致），并保留一侧检修开口或角落 4 盏低亮度航空障碍灯（夜间轻微呼吸发光）。
2. **屋顶自动旋转通风换气装置（Rotary Roof Ventilators）**：
   - **位置**：在屋顶剩余空余区（如停机坪一侧或边缘）布置 2–3 台不同尺寸的工业涡轮无动力风球 / 排风扇风机箱。
   - **结构与动画**：
     - 方形/圆柱底座风管 + 顶部多叶片旋转风轮（外加简易防护罩框）。
     - 在 3D 渲染循环（`engine.js`）中驱动叶片绕 Y 轴匀速平滑自转，不同风机转速/初始相位错开，提升画面动态生机。
3. **性能要求**：
   - 优先复用共享几何体与材质（`getSharedBoxGeo` 等），控制面数；不引入新的外部大图资源，全部程序化建模与 Canvas 贴图生成。

### 验收标准
- 3D 检视切换至「全景 / 避难所大门」并从斜上方观察时，屋顶告别“光秃秃水泥板”，能清晰看到圆形 `H` 停机坪、低矮边缘护栏以及持续旋转的屋顶通风装置。
- 无穿模（不插入电梯井机房或悬空）、无显著帧率下降。

---

## 5. 3D 剖面房间黄框区域贴图/遮罩异常排查（PRD6-05）

对应截图：`IMG_9684.heic`（黄框标注）与 `IMG_9685.png`（原图对比）。  
（`src/render3d/` 目录在新版中未发生改动，路径与行号完全一致。）

### 对比观察与源码根因定位
黄框圈出的**房间正面漂浮的半透明暗蓝/暗灰矩形块**，经代码排查，核心嫌疑高度指向 **`attachRoomBlackoutOverlay3D`**（`src/render3d/engine.js:912-985, 1091-1093`）：
- 截图时间为夜间 **`D3 22:58`**，此时部分未工作或休眠中的房间处于 `pwrState === 'autoOff'`。
- `engine.js:1091-1093` 会给所有 `pwrState !== 'on'` 的房间正面挂载一块半透明平面：
  ```js
  elev3d._blackoutMatAuto = new THREE.MeshBasicMaterial({
    color: 0x050914,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });
  ```
- **造成“像贴图错误”的 3 个直接原因**：
  1. **内缩悬浮缝隙**：`dimGeo` 尺寸被写死为 `(rw - 0.14) × (h - 0.12)`，放在 `zFront = unitD * 0.47`（略缩在房间前口 `unitD * 0.5` 内侧），边缘露出明亮墙壁，看起来像一块悬浮在房间前的错误半透明贴片。
  2. **透明材质深度排序冲突**：`dimMesh` 与房间内部侧门玻璃 `doorGlass`（`src/render3d/rooms/room-adapter.js:140-143`，`transparent: true, opacity: 0.34`）及其他透明元素叠加渲染时，在部分角度会产生视觉错层或裁切感。
  3. **缺少状态提示**：当 `isAutoOff` 时（`engine.js:968` 直接 `return`），没有像 `shed`/`manualOff` 那样显示指示条，玩家无法分辨这是“正常夜间节能暗化”还是“贴图渲染坏了”。

### 修复与排查要求
1. **逐项核实**黄框内每个房间在 `D3 22:58` 时的 `pwrState`（`on` / `autoOff` / `manualOff` / `shed`），确认是否全部由 `attachRoomBlackoutOverlay3D` 产生；同时排查是否叠加了 `doorGlass` 或 `occGroup`（`engine.js:1106-1150`）深度冲突。
2. **优化断电/节能遮罩表现**：
   - 将遮罩尺寸与房间内框精确对齐（避免四边留出奇怪的亮边缝隙），或改用更自然的**房间内部整体降灯/环境压暗**方案，而不是在镜头前硬贴一块平直半透明塑料板。
   - 若仍保留轻度暗化遮罩，确保其 `renderOrder` 与 `depthWrite: false` 不会与门玻璃、角色精灵发生穿透/闪烁。
   - 对 `autoOff`（夜间休眠）与 `manualOff`/`shed`（手动拉闸/限电）做清晰柔和的视觉区分。

### 验收标准
- 夜间或拉闸时打开 3D 剖面全景，不再出现“悬浮在房间前的错位半透明灰蓝方块”观感；房间边缘严丝合缝，门窗玻璃与内部角色无透明穿插/闪烁。

---

## 总体校验
- 执行 `npm run lint` 与 `npm run build`（有条件时补充 `npm test`），确保无 TypeScript、语法或构建错误。
- 在桌面端及手机原生横屏下逐项回归上述全部 6 项功能（PRD6-00 ～ PRD6-05），并确认 `#portraitGuard` 仅在手机竖屏时显示、横屏无 `.force-landscape` 残留。
