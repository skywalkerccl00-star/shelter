# 《避难所》功能优化 PRD 计划书（功能优化2）

**文档版本**：v2.2-patch2（交互与默认体验优化）  
**基准代码库**：`shelter-main.zip`（与上一份修复 PRD 基于同一份未改动的源码）  
**目标范围**：解决安卓建造栏横滑苛刻问题、禁用点空地误触建造模式、补齐时间表「专属浴室」UI、默认视角切换为「透视」

---

## 1. 优化目标总览

| 编号 | 优化项 | 影响范围 | 核心改动文件 | 目标效果 |
| :--- | :--- | :--- | :--- | :--- |
| **OPT-03** | 修复安卓设备「建造」栏左右滑动苛刻问题 | 移动端交互（安卓重点） | `css/main.css`、`src/runtime/vault-runtime.js` | 手指按在任意房间卡片区域即可顺滑左右滑动，不再依赖底部滚动条 |
| **OPT-04** | 仅在点击「建造」按钮后才进入建造模式 | 主界面防误触 | `src/runtime/vault-runtime.js` | 点击空白土层不再自动弹出建造抽屉，杜绝误触选房 |
| **OPT-05** | 时间表补齐「专属浴室」选项 | 日程表功能完整性 | `src/runtime/vault-runtime.js`、`index.html`、`src/__tests__/core.test.ts` | 底层 `preferredBathhouseId` 已就绪，补齐前端下拉框与文案及测试 |
| **OPT-06** | 默认 3D 视角从「正交」改为「透视」 | 视觉与开局默认状态 | `src/render3d/engine.js`、`js/04-engine-3d.js`、`index.html`、`src/runtime/vault-runtime.js` | 首次进入游戏默认使用透视 3D 视角，按钮状态与提示同步一致 |

---

## 2. 详细优化规格

### 2.1 OPT-03：修复安卓「建造」栏左右滑动苛刻问题

#### 问题定位
`css/main.css:465-495` 中：
- `.build-grid`（L477–484）仅设置了 iOS 专用属性 `-webkit-overflow-scrolling: touch;`，**缺少 `touch-action: pan-x;` 与 `overscroll-behavior-x: contain;`**；
- 父容器 `#buildDrawer`（L468）设置了 `overflow: hidden;`，全局自定义滚动条仅 `7px` 高（L804）；
- 在安卓 Chrome / WebView 环境下，手指在 `.build-card` 上横向拖动易被识别为按压或被外层手势拦截，导致必须精准按住底部滚动条才能横滑。

#### 改造方案
1. **CSS 触控声明优化**（`css/main.css`）：
   - 在 `.build-grid` 中新增：
     ```css
     touch-action: pan-x;
     overscroll-behavior-x: contain;
     scroll-snap-type: x proximity;
     ```
   - 在 `.build-card` 中新增：
     ```css
     touch-action: pan-x;
     user-select: none;
     -webkit-user-select: none;
     scroll-snap-align: start;
     ```
2. **可选 JS 兜底（兼容部分安卓 WebView 与桌面鼠标）**：
   - 在 `.build-grid` 绑定轻量 Pointer 事件：记录 `pointerdown` 时的 `clientX` 与 `scrollLeft`，移动位移 `> 8px` 时标记为拖动横滑，并在 `pointerup` / `click` 捕获阶段阻止误触发卡片选中。
3. **滚动条触控容错**：移动端保持底部细滚动条可见作为位置指示，不依赖用户精准按住它。

#### 验收标准
- 在安卓真机 Chrome / WebView 上，手指直接按在任意 `.build-card` 房间卡片上左右拖动，可顺滑滚动列表且不误触发选房；
- iOS Safari 上横滑体验不退化；
- 轻点卡片（位移 `< 8px`）正常选中对应房间。

---

### 2.2 OPT-04：仅允许通过点击「建造」按钮进入建造模式

#### 问题定位
`src/runtime/vault-runtime.js:6914-6922` 的 `handlePointerEnd` 中存在隐式入口：
```js
if (cell.row >= 1 && cell.row <= ROWS && cell.col >= 0 && cell.col < COLS && canBuildAt(cell.row, cell.col, 'power')) {
  sfx.click();
  pendingBuildCell = { row: cell.row, col: cell.col };
  closeInspector();
  renderBuildGrid();
  document.getElementById('buildDrawer').classList.add('show');
  toast('选择要建造在此处的房间', 'info');
  return;
}
```
用户只是平移视图或点击空白区域想关闭检查器时，极易误触弹出建造抽屉并进入选房流程。

#### 改造方案
1. 移除 `src/runtime/vault-runtime.js:6914-6922` 的「点击空白可建格自动弹出建造抽屉」分支，改为统一落入 `closeInspector();`。
2. 保留 `#btnBuild` 按钮点击事件（`src/runtime/vault-runtime.js:7088`）作为进入建造模式的**唯一显式入口**。
3. **取消行为保持不变**：再次点击「建造」按钮、点击关闭按钮 `#btnCloseBuild`、点击 `#btnCancelMode` 或按 `Escape` 均清空 `buildType` 与 `pendingBuildCell` 并退出建造模式。

#### 验收标准
- 未点击「建造」按钮时，点击或拖拽任意空白土层格子，不会弹出 `#buildDrawer`，不会提示「选择要建造在此处的房间」；
- 点击「建造」按钮后正常打开抽屉、高亮可建造空位，并可正常完成选房与建造。

---

### 2.3 OPT-05：居民时间表补齐「专属浴室」

#### 现状核查
- **底层逻辑已完整就绪**：`src/core/schedule.ts` 已包含：
  - L24：`preferredBathhouseId?: number | null;`
  - L142：`normalizeSchedule` 对 `preferredBathhouseId` 的存档归一化
  - L225 & L266：`resolveTargetRoomForActivity('bathe', ...)` 已优先寻路至专属浴室
- **缺失项仅在 UI 与测试**：
  - `src/runtime/vault-runtime.js:7823-7835` 目前仅渲染「专属餐厅」与「专属宿舍」两个下拉框；
  - `index.html:349` 提示文案仍只写「专属餐厅与宿舍」。

#### 改造方案
1. 在 `src/runtime/vault-runtime.js`（约 L7820–7836）提取 `bathhouses = state.rooms.filter(r => r.type === 'bathhouse')`，并在 `prefsBar` 中追加第三个下拉框：
   ```js
   prefsBar.appendChild(makePrefSelect(`${vt.icon('bath')} 专属浴室`, bathhouses, sched.preferredBathhouseId ?? null, id => {
     sched.preferredBathhouseId = id;
     dispatchScheduleForGroup(sched.id);
     saveGame();
     toast(id ? `已为「${sched.name}」指定专属浴室` : `「${sched.name}」已恢复自动选择浴室`);
   }));
   ```
   > 备注：若图标集中暂无 `bath` 键名，沿用房间表中的已有图标映射（如 `droplet` 或纯矢量水滴图标）。
2. 更新 `index.html:349` 提示文案为：「可为每组指定专属餐厅、浴室与宿舍」。
3. 在 `src/__tests__/core.test.ts`（约 L634–645 附近）补充 `preferredBathhouseId` 的归一化与 `'bathe'` 寻路断言，确保回归安全。

#### 验收标准
- 时间表弹窗中每组作息均显示「专属餐厅 / 专属浴室 / 专属宿舍」三个下拉框；
- 若避难所暂无浴室，下拉框显示「暂无该类房间」且禁用；
- 指定专属浴室后刷新页面配置不丢失，到达 `bathe` 时段居民优先前往所选浴室。

---

### 2.4 OPT-06：默认 3D 视角从「正交」改为「透视」

#### 问题定位
- `src/render3d/engine.js:124`：硬编码 `orthoMode: true,`
- `js/04-engine-3d.js:60`（旧脚本副本）：硬编码 `orthoMode: true,`
- `index.html:240`：按钮初始文本写死为 `正交`
- `src/runtime/vault-runtime.js:8234-8244`：切换按钮点击逻辑已支持双向切换，但初始化 `.active` 状态需与新默认值对齐。

#### 改造方案
1. 将 `src/render3d/engine.js:124` 与 `js/04-engine-3d.js:60` 的 `orthoMode` 默认值均改为 **`false`**。
2. 将 `index.html:240` 按钮初始文案改为：
   ```html
   <button class="tool-btn" id="btnCamMode" title="切换正交 3D 剖面 / 透视 3D 视角"><span data-vt-icon="video"></span> 透视</button>
   ```
3. 在 `src/runtime/vault-runtime.js:8243` 初始化时显式同步按钮文案与高亮：
   ```js
   _btnCamMode.innerHTML = `${vt.icon('video')} ${elev3d.orthoMode ? '正交' : '透视'}`;
   _btnCamMode.classList.toggle('active', elev3d.orthoMode);
   ```

#### 验收标准
- 首次进入游戏时默认呈现透视 3D 视角（有明显地面与纵深透视），菜单内按钮文案显示「透视」；
- 点击该按钮仍可正常切换至「正交」3D 剖面视角，并弹出对应 Toast 提示。

---

## 3. 回归验证清单

- [ ] **OPT-03**：安卓设备按在建造栏任意卡片上横滑流畅，轻点正常选中房间；
- [ ] **OPT-04**：未点「建造」按钮前点击任意空土层不触发建造模式；点击「建造」后正常建造；
- [ ] **OPT-05**：时间表正确显示并持久化「专属浴室」，`bathe` 时段正确寻路；
- [ ] **OPT-06**：新开页面默认视角为「透视」，按钮文案同步，且仍支持手动切换回「正交」；
- [ ] 全量运行 `vitest`（含新增的 `preferredBathhouseId` 断言）全部通过。
