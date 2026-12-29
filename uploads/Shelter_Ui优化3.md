# 《避难所》UI 优化 PRD 计划书（UI优化3）

**文档版本**：v2.3-patch3（UI 布局、触控滚动、透视遮挡与弹窗互斥修复）  
**基准代码库**：`shelter-main.zip`（与前两份 PRD 基于同一份未改动的源码）  
**目标范围**：修复 5 项高频 UI 与渲染层级问题，覆盖横屏手机与安卓 Chrome / WebView 体验

---

## 1. 优化目标总览

| 编号 | 问题摘要 | 严重度 | 涉及核心文件 | 修复目标 |
| :--- | :--- | :---: | :--- | :--- |
| **UI-01** | 「打开电网与拉闸总览」卡片超出屏幕导致无法直接关闭 | **高（操作阻塞）** | `css/main.css`、`css/modals.css`、`index.html`、`src/runtime/vault-runtime.js` | 固定吸顶标题栏与关闭按钮 `×`，限制视口最大高度并支持点击遮罩关闭 |
| **UI-02** | 「调试工具」上下滑动条苛刻，必须按住细滚动条才能滑 | 中（安卓体验） | `css/main.css`、`css/modals.css` | 统一为全弹窗类补齐 `touch-action: pan-y` 与 `overscroll-behavior-y: contain` |
| **UI-03** | 「透视」视角下背景山丘透过不可建造区甚至玄武岩层显现 | **高（视觉穿帮）** | `src/render3d/rooms/world.js`、`src/render3d/engine.js` | 为 3D 山丘增加地表裁切 / 地下不透明遮挡，杜绝透视投影穿透地下区域 |
| **UI-04** | 「材料库存与 BTC 交易」弹出卡片下半部分超出屏幕不可见 | **高（功能遮挡）** | `css/main.css`、`css/modals.css` | 为 `.glass-popover` / `#resPopover` 增加 `max-height` 与纵向顺滑滚动 |
| **UI-05** | 下边栏点击新选项卡后，旧大卡片不会自动关闭（多层堆叠） | **高（交互混乱）** | `src/runtime/vault-runtime.js` | 建立统一互斥管理函数 `closeAllMainModals(exceptId)`，全量弹窗切换自动收起旧卡片 |

---

## 2. 详细问题定位与改造方案

### 2.1 UI-01：「电网与拉闸总览」卡片超出屏幕无法关闭

#### 问题定位
- `index.html:414-428`（`#powerGridModal`）与 `css/main.css:498-515`（`.modal-backdrop` / `.modal-card`）：
  1. `.modal-card` 标题栏 `.insp-head`（含 `×` 关闭按钮 `#btnClosePowerGrid`）**未设置 `position: sticky; top: 0;`**，在横屏手机或高度受限视口下滚过顶部后，关闭按钮直接移出屏幕；
  2. `.modal-backdrop` 使用 `max-height: calc(100% - 12px)` 未结合 `100dvh` 与安全区留白，部分移动端浏览器地址栏展开时底部或顶部易被裁切；
  3. `#powerGridModal` **未绑定点击空白遮罩关闭事件**（仅绑定了 `btnClosePowerGrid`）。

#### 改造方案
1. **固定标题栏（全弹窗通用受益）**（`css/main.css`）：
   - 将 `.modal-card` 内部结构优化为 `flex-direction: column`，或给 `.modal-card > .insp-head` 加上：
     ```css
     position: sticky;
     top: -12px;
     z-index: 4;
     background: var(--panel-solid);
     padding-top: 12px;
     padding-bottom: 8px;
     margin-top: -12px;
     border-bottom: 1px solid var(--panel-border-dim);
     ```
   - 同时为 `.modal-card` 设置视口安全上限：
     ```css
     max-height: min(calc(100% - 16px), calc(100dvh - 20px - env(safe-area-inset-top) - env(safe-area-inset-bottom)));
     ```
2. **房间列表区独立滚动**（`css/modals.css`）：
   - 给 `#pgRoomList`（`.pg-list`）添加 `overflow-y: auto; flex: 1 1 auto; min-height: 100px; touch-action: pan-y; overscroll-behavior-y: contain;`。
3. **补齐遮罩点击关闭**（`src/runtime/vault-runtime.js`）：
   - 为 `#powerGridModal` 绑定 `click` 监听：点击目标为背景遮罩 `e.target.id === 'powerGridModal'` 时关闭弹窗。

#### 验收标准
- 横屏手机（如 `375px` 高）打开「电网与拉闸总览」，标题与 `×` 关闭按钮始终固定可见在顶部，列表可独立上下滚动；
- 点击弹窗外空白遮罩或 `×` 均可立即关闭。

---

### 2.2 UI-02：「调试工具」与弹窗类上下滑动条苛刻

#### 问题定位
`css/main.css:504-514`（`.modal-card`，`#debugModal` 直接复用该类）：
- 仅写了 iOS 专用弹性滚动 `-webkit-overflow-scrolling: touch;`，**缺少 `touch-action: pan-y;` 与 `overscroll-behavior-y: contain;`**；
- 与「建造」栏横向滚动相同，在安卓 Chrome / WebView 下手指按在弹窗内部按钮或统计区块上拖动时，易被识别为按压或父级拦截，导致必须精准按住右侧 `7px` 细滚动条才能滑动。

#### 改造方案
1. **全局 `.modal-card` 与内部列表容器触控增强**（`css/main.css`）：
   ```css
   .modal-card {
     touch-action: pan-y;
     overscroll-behavior-y: contain;
     -webkit-overflow-scrolling: touch;
   }
   .modal-card button,
   .modal-card .dbg-section,
   .modal-card .pg-list,
   .modal-card .craft-list,
   .modal-card .scrap-list {
     touch-action: pan-y;
   }
   ```
2. 确保 `.modal-backdrop` 自身不阻止纵向触摸滚动（仅在背景外层防止误触发底图 Canvas 缩放/拖拽）。

#### 验收标准
- 在安卓真机打开「调试工具」（以及电网、居民、探索、图鉴等弹窗），手指按在卡片内任意非拖拽区域上下滑动均流畅滚动，无需精准戳右侧滚动条。

---

### 2.3 UI-03：「透视」视角下背景山丘穿透地下区域与玄武岩层

#### 根因分析
根据 `css/main.css:284-287` 图层堆叠顺序：
1. `#bgCanvas`（`z-index: 1`）：绘制地下土层与玄武岩网格 `drawUndergroundStrataGrid`（`src/runtime/vault-runtime.js:3874-3925`）；
2. **`#inline3dLayer`（`z-index: 2`）：WebGL 3D 透明背景画布，叠在 `#bgCanvas` 之上**。

在 `elev3d.orthoMode === false`（**透视模式**）下，`src/render3d/rooms/world.js:981-985` 的三层远景山丘（位于 `z = -16.5 / -24.5 / -33.5`，基座 `h - 0.35` 低于地表 `y = 0`）在镜头下移至页岩/玄武岩层时，因透视视线角度变化，**山丘几何体直接投影到屏幕地平线 `groundY` 以下**，穿透透明背景叠画在 `#bgCanvas` 地下不可建造区与可建造玄武岩区域上方！

#### 改造方案
推荐采用**双保险方案（零性能开销、彻底根治）**：
1. **山丘网格高度裁剪（主方案）**（`src/render3d/rooms/world.js:971-986`）：
   - 将山丘基座 `pos.setY(i, h - 0.35)` 调整为 `Math.max(0, h)`（不低于地表基准 `y = 0`）；
   - 给三层远景山丘材质 `mesaNearMat` / `mesaMidMat` / `mesaFarMat` 统一绑定一条水平裁剪平面：
     ```js
     const groundClipPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0); // 仅保留 y >= 0
     ```
     并确认渲染器开启 `renderer.localClippingEnabled = true`。
2. **地下不透明遮挡幕墙（兜底防漏）**：
   - 在 `buildSurfaceWorld3D` 中或 `elev3d` 场景中，于 **房间后方、山丘前方**（如 `z = -2.2`）添加一块 `y <= 0` 的不透明深色岩土遮挡平面（宽覆盖全地图、高覆盖 B1–B12 及底部外延），确保即使在极端透视俯仰角下，远景地表山丘也绝对无法从地下透出。

#### 验收标准
- 切换至「透视」视角，将画面平移缩放至浅土层、页岩层以及最底部玄武岩层，均看不到任何背景山丘穿透地下不可建造区或可建造网格；
- 回到地表大门上方时，三层远景山丘 silhouettes 正常显示且与地平线自然衔接。

---

### 2.4 UI-04：「材料库存与 BTC 交易」弹出卡片下半部分超出屏幕

#### 问题定位
`css/main.css:216-229` 中，`.glass-popover`（含 `#resPopover`）**完全未设置 `max-height` 与 `overflow-y: auto`**！
`renderResPopover('materials')`（`src/runtime/vault-runtime.js:5971-5995`）包含 6 格材料库存、BTC 汇率兑换按钮以及 5 项 BTC 商城商品列表，总高度在横屏手机（视口高约 `360–412px`）上必然溢出屏幕底部且无法滚动查看。

#### 改造方案
1. **增加最大高度与纵向滚动**（`css/main.css:216-229`）：
   ```css
   .glass-popover {
     max-height: calc(100dvh - 60px - env(safe-area-inset-top) - env(safe-area-inset-bottom));
     overflow-y: auto;
     overflow-x: hidden;
     -webkit-overflow-scrolling: touch;
     touch-action: pan-y;
     overscroll-behavior-y: contain;
   }
   ```
2. **BTC 弹出卡宽度与标题优化**：
   - 当 `#resPopover` 显示 `'materials'` 时，可略微放宽至 `max-width: min(360px, calc(100% - 20px))`，减少单行换行导致的纵向膨胀；
   - 给 `.rp-head` 同样添加 `position: sticky; top: -10px; background: var(--panel); z-index: 2; padding-top: 10px;` 并保留右上角快速关闭 `×` 按钮（便于触屏玩家主动收起）。

#### 验收标准
- 横屏手机点击 BTC 资源条弹出「材料库存与 BTC 交易」后，可顺滑上下滚动查看全部 5 个 BTC 商城商品及底部兑换按钮，无内容被屏幕截断。

---

### 2.5 UI-05：下边栏选项卡切换不互斥（大卡片层层堆叠）

#### 问题定位
`src/runtime/vault-runtime.js` 中各弹窗打开函数各自为政，未清理其他已打开的大卡片：
- `openDwellerModal()`（L6546）：未关闭其他弹窗
- `openWasteModal()`（L6714）：未关闭其他弹窗
- `openLunchboxModal()`（L1598）：未关闭其他弹窗
- `openCodexModal()`（L8071）：未关闭其他弹窗
- `openScheduleModal()`（L7845）：仅关闭了 `dwellerModal`，未关闭其余弹窗
- `openPowerGridModal()`（L6112）与 `openDebugModal()`（L7549）：同样未清理其他弹窗

#### 改造方案
1. **新增统一互斥管理函数**（`src/runtime/vault-runtime.js`）：
   ```js
   const MAIN_MODAL_IDS = [
     'dwellerModal',
     'scheduleModal',
     'wasteModal',
     'lunchboxModal',
     'codexModal',
     'powerGridModal',
     'debugModal',
     'saveModal',
   ];

   function closeAllMainModals(exceptId = null) {
     for (const id of MAIN_MODAL_IDS) {
       if (id === exceptId) continue;
       document.getElementById(id)?.classList.remove('show');
     }
     if (exceptId !== 'buildDrawer') {
       buildType = null;
       pendingBuildCell = null;
       document.getElementById('buildDrawer')?.classList.remove('show');
     }
     activeResPopover = null;
     document.getElementById('resPopover')?.classList.remove('show');
   }
   ```
2. **全入口接入**：
   - 在 `openDwellerModal`、`openScheduleModal`、`openWasteModal`、`openLunchboxModal`、`openCodexModal`、`openPowerGridModal`、`openDebugModal`、`openSaveModal` 第一行统一调用 `closeAllMainModals('<当前弹窗ID>')`；
   - 点击 `#btnBuild` 打开建造栏时，也调用 `closeAllMainModals('buildDrawer')`；
   - 点击已打开的下边栏按钮（可选体验优化）：若该弹窗已处于打开态，再次点击则切换为关闭（toggle）。
3. **补全空白遮罩关闭**：检查并确保所有 `MAIN_MODAL_IDS` 弹窗点击背景遮罩（`e.target === modalEl`）均可关闭。

#### 验收标准
- 依次点击下边栏「探索」→「居民」→「午餐盒」→「图鉴」→「时间表」，屏幕上始终**只显示当前最新点开的那 1 张卡片**，旧卡片自动关闭；
- 弹窗切换无闪烁、无残余遮罩层阻挡点击。

---

## 3. 回归验证清单

- [ ] **UI-01**：横屏手机打开「电网与拉闸总览」，关闭按钮 `×` 始终吸顶可点，列表独立滚动；
- [ ] **UI-02**：安卓设备上按住「调试工具」内部任意区域可顺滑上下滑动；
- [ ] **UI-03**：「透视」视角拉到玄武岩层时，背景山丘不再穿透地下不可建造区或可建造网格；
- [ ] **UI-04**：「材料库存与 BTC 交易」弹窗在短屏/横屏下可完整滚动到底部商城项；
- [ ] **UI-05**：连续切换下边栏多个功能按钮时，屏幕上始终只有 1 张主弹窗卡片，旧卡片自动关闭。
