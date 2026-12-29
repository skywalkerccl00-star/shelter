# 《避难所》Bug 修复与角色表现优化 PRD 计划书（1）

**文档版本**：v2.1-patch1（问题修复与体验打磨）  
**基准代码库**：`shelter-main.zip`（已集成 PRD v2 的 8 大新房间、BTC、子弹与材料系统）  
**目标范围**：解决 3 项功能/渲染缺陷 + 2 项角色头顶标识与 3D 运动表现优化  

---

## 1. 修复目标总览

| 编号 | 模块 / 问题 | 严重度 | 涉及核心文件 | 修复目标 |
| :--- | :--- | :---: | :--- | :--- |
| **FIX-01** | 多单元格新房间紫色合模线未去除 | 中（视觉） | `src/render3d/rooms/exp-*.js`（共 8 个文件） | 彻底移除运行态紫色虚线框与地面紫色半透明分格条 |
| **FIX-02** | BTC 矿场实时运行无法产出（卡死 `0.0000`） | **高（功能阻塞）** | `src/runtime/vault-runtime.js`、`src/core/rules.ts` | 修复每帧浮点舍入下溢 Bug，确保 1×/3× 速度下稳定累计产出 |
| **FIX-03** | `5.56mm` 子弹一直提示 `(待料)` 但仓库仍有余量 | 中（交互/文案） | `src/runtime/vault-runtime.js`、`src/core/config.ts` | 保持整批扣料严谨性的同时，明确展示缺失材料名称与缺口数值 |
| **OPT-01** | 去除角色头顶 ⭐️ 等 emoji，睡觉 💤 改为矢量图 | 中（美术一致） | `src/runtime/vault-runtime.js` | 移除星星/蝴蝶/血滴等 emoji；用 Canvas 矢量路径重绘上浮 `Zzz` |
| **OPT-02** | 3D 角色悬浮浮动、瞬移漂移、步速与腿部动作违和 | **高（核心体验）** | `src/runtime/vault-runtime.js`、`src/render3d/rooms/world.js`、`src/render3d/door-logic.ts` | 贴地校准、静止停弹、匀速步行、步频绑定真实位移 |

---

## 2. 缺陷修复规格

### 2.1 FIX-01：去除 8 个新房间多单元格衔接处的紫色合模线

#### 问题定位
8 个新房间在从 3D HTML 模板迁移时，保留了开发调试用的 `addPartitionMarker`（`0xa855f7` 紫色虚线框）与地面半透明紫条（`0x9333ea`，`opacity: 0.34`）：
- `src/render3d/rooms/exp-armory.js`（L336、L635）
- `src/render3d/rooms/exp-bathhouse.js`（L310、L659）
- `src/render3d/rooms/exp-datacenter.js`（L315、L553）
- `src/render3d/rooms/exp-farm.js`（L272、L504）
- `src/render3d/rooms/exp-mining.js`（L291、L562）
- `src/render3d/rooms/exp-prison.js`（L236、L469）
- `src/render3d/rooms/exp-recycling.js`（L602、L615）
- `src/render3d/rooms/exp-workshop.js`（L689、L702）

#### 改造方案
1. 在上述 8 个文件中，移除 `addPartitionMarker(...)` 的调用与紫色 `LineDashedMaterial` / `stripMat` 网格生成（或统一改为受 `const SHOW_CELL_SEAM_DEBUG = false;` 控制，默认严格关闭）。
2. **保留**各房间原有的真实建筑构件（承重柱、墙体接缝线、地面材质），确保 2 格/3 格合并后房间视觉贯通。

#### 验收标准
- 任意建造 2 格、3 格的 8 类新房间，内部衔接处均无紫色虚线框与地面紫色半透明带。
- 原有 11 类老房间不受影响，照明、墙体与模型渲染无缺失。

---

### 2.2 FIX-02：修复 BTC 实时产出卡死在 `0.0000`

#### 根因分析
`src/runtime/vault-runtime.js:2858` 在每帧累加时执行了 5 位小数四舍五入：
```js
state.btc = Math.round(((state.btc || 0) + (btcRate / HOUR_DURATION_SEC) * sdt) * 100000) / 100000;
```
- 基准参数：Lv.1 矿场 `btcRate ≈ 0.0002 BTC/h`，`HOUR_DURATION_SEC = 30s`。
- 60 FPS 下单帧 `sdt ≈ 0.0166s`，每帧理论增量 ≈ **`1.1e-7 BTC`**（即使 3× 倍速也仅 `3.3e-7 BTC`）。
- 5 位小数取整的进位阈值是 **`5e-6 BTC`**，导致**每一帧增量都被永久抹回 `0`**。
- 此外 `src/core/rules.ts:956` 中 `getMiningBtcPerHour` 同样做了 `100000` 截断，低等级/低加成时易丢失有效精度。

#### 改造方案
1. **去掉实时累加的 `Math.round`**：
   ```js
   // src/runtime/vault-runtime.js
   if (btcRate > 0) {
     state.btc = (state.btc || 0) + (btcRate / HOUR_DURATION_SEC) * sdt;
   }
   ```
2. **放宽 `getMiningBtcPerHour` 返回精度**（`src/core/rules.ts:956`）：直接返回未截断浮点数，或保留至 `1e-8`（聪级别精度）。
3. **显示与扣除分离**：
   - 仅在 UI 展示时格式化为 `.toFixed(4)`（顶部 HUD 建议 hover/弹窗内额外显示 `.toFixed(6)`，便于玩家确认挖矿正在实时跳字）；
   - 扣除/兑换 BTC 时做 `Math.max(0, state.btc - amount)`，避免出现 `-0.00000001` 浮点误差。

#### 验收标准
- 新建 1 格 Lv.1 `mining` 矿场，通电并安排 1 名正常居民在岗，`1×` 速度下约 `15–20` 游戏小时（`7–10` 分钟内；`3×` 速度约 `2–3` 分钟）可在 HUD 上看到 `BTC` 从 `0.0000` 递增到 `0.0001` 以上；矿场弹窗内 `6` 位小数可实时看到每秒跳动。
- `vitest` 现有离线结算与挖矿单测全部通过。

---

### 2.3 FIX-03：优化 `5.56mm` 子弹制造「待料」提示

#### 根因分析
代码中实际口径为 **`5.56mm`**（非 5.62mm）。在 `src/core/config.ts:181-187` 与 `src/runtime/vault-runtime.js:1188-1198, 6456` 中：
- `ammo556` 配方需要车间 **`minLevel: 2`**，单批成本 **`scrapMetal >= 2` 且 `recycledPlastic >= 1`**，开工时一次性扣除。
- 回收站按连续小数产出，仓库里可能残留 `1.6 金属 / 0.8 塑料` 等非整数余额。由于不满足整批门槛，车间停留在 `(待料)`，但 UI 未写明具体缺哪一项、缺多少，造成「明明有资源却不制造」的困惑。

#### 改造方案
1. 新增辅助函数 `getWorkshopMissingCostText(recipe)`，返回缺口清单，例如：
   - 缺少材料：`缺 金属 0.4 · 塑料 0.2`
   - 缺少等级：`需车间 Lv.2`
   - 缺少人力：`需驻守居民`
   - 缺少电力：`已限电/断电`
2. 替换 `src/runtime/vault-runtime.js:6456` 中的静态文案 `'(待料)'`，改为动态展示缺失原因与具体差值。
3. **可选体验优化**：在车间配方列表中高亮可制造配方（绿边）与差值小于 `1` 的即将可制造配方（黄边），并检查 `startWorkshopCraft` 在材料凑齐的下一帧自动无缝开工。

#### 验收标准
- 当 `scrapMetal = 1.6, recycledPlastic = 0.8` 且选中 `5.56mm 弹药箱` 时，界面清晰提示「缺 金属 0.4 · 塑料 0.2」而非笼统的 `(待料)`。
- 一旦金属与塑料达到 `>= 2` 与 `>= 1`（且有在岗居民、车间 Lv.2、已通电），车间自动扣除材料并开始读条制造。

---

## 3. 角色视觉与 3D 运动优化规格

### 3.1 OPT-01：清理头顶 emoji 并重绘矢量睡觉 `Zzz`

#### 问题定位
- `src/runtime/vault-runtime.js:5397`：传说角色/艾莲头顶 `'★'`
- `src/runtime/vault-runtime.js:5403`：倒地状态 `'🚑 昏迷'`
- `src/runtime/vault-runtime.js:5585`：门口幸存者 `'⭐传说幸存者'`
- `src/runtime/vault-runtime.js:8342`：希儿头顶 **`'🩸★' / '🦋★'`**
- `src/runtime/vault-runtime.js:5417`：睡觉 **`'💤'`**（系统 emoji 渲染风格不统一且偏大）

#### 改造方案
1. **直接移除** L5397（`'★'`）、L8342（`'🩸★' / '🦋★'`）头顶符号；L5585 改为纯文本 `'传说幸存者'` 或简洁色标（去掉 `'⭐'`）；L5403 去掉 `'🚑'` emoji，保留红色纯文本 `'昏迷'` 或简洁矢量十字标。
2. **睡觉 `Zzz` 矢量化**：将 L5417 的 `ctx.fillText('💤', ...)` 替换为独立 helper `drawSleepZzzVector(ctx, x, y, t, seed)`：
   - 使用 Canvas `moveTo / lineTo`（带 `lineCap = 'round'`, `lineJoin = 'round'`）绘制 3 个错落渐大的 `Z` 字母；
   - 配色：柔和浅冰蓝填充描边 `#93c5fd` + 深蓝外描边 `rgba(15, 23, 42, 0.75)`；
   - 动画：沿右上弧线缓慢上浮、缩放微增并渐隐循环（周期 `2.4s`，按 `d.id` 错开相位），视觉清爽不挡脸。

#### 验收标准
- 全场景所有角色（普通居民、传说角色、艾莲、希儿双形态、门口幸存者）头顶均不再出现任何星星、蝴蝶、血滴或急救车 emoji。
- 睡觉角色头顶显示平滑上浮的矢量蓝色 `Zzz` 动画，且不与血条或对话气泡重叠。

---

### 3.2 OPT-02：修复 3D 角色悬浮浮动、瞬移漂移与步频违和

#### 根因分析
1. **原地悬浮弹跳**：
   - `src/runtime/vault-runtime.js:2955` 中 `if (!d.sleeping) d.walkPhase += sdt * 2.3;`——**不管角色是否移动，只要醒着就一直累加 `walkPhase`**。
   - `src/render3d/rooms/world.js:1465` 无条件叠加 `bob = Math.abs(Math.sin(d.walkPhase || 0)) * (wantCustom ? 0.035 : 0.055)`，导致所有站立角色也在上下浮动。
   - `src/render3d/rooms/world.js:1460` 固定写死 `floorPad = 0.12 ~ 0.14`，使角色脚底高于地板表面，肉眼明显悬空。
2. **瞬移与冰面漂移**：
   - `src/runtime/vault-runtime.js:3243` 使用指数插值 `d.x += dx * Math.min(1, sdt * 0.85)`，导致远距离起步猛冲、接近终点慢速滑行。
   - `src/render3d/door-logic.ts:206-224` 在路径不连通时返回 `kind: 'teleport'`，在 `vault-runtime.js:3071` 直接硬切 `d.x / d.y`。
3. **步速与腿部动作脱节**：
   - `world.js:1513` 腿部摆角直接使用按固定时间增长的 `Math.sin(d.walkPhase || 0) * 0.55`，与实际水平位移速度完全脱钩。

#### 改造方案
1. **静止停弹 + 位移驱动步频**：
   - 从 `vault-runtime.js:2955` 移除无条件的 `d.walkPhase += sdt * 2.3;`；
   - 在角色实际水平位移更新处计算真实步进距离 `stepDist = Math.abs(nextX - prevX)`：
     - 若 `stepDist > 0.05`（正在步行）：`d.walkPhase += stepDist * STRIDE_FREQ;`（如 `STRIDE_FREQ = 0.18`）；
     - 若静止：停止累加 `walkPhase`，并将 `bob` 平滑收敛到 `0`，腿部摆角平滑回落至 `0`（仅保留极其轻微的呼吸起伏或完全静止）。
2. **地板贴合校准**：
   - 在 `world.js:1460` 将 `floorPad` 按模型脚底基准修正（目标：鞋底与地板上表面贴合误差 `< 0.01m`，建议先将默认程序化角色的 `floorPad` 归零或按模型真实 `Box3.min.y` 自动补偿）。
   - 若角色在 `bob` 起步时有起伏，振幅压低至 `0.025–0.032` 且仅在 `isMovingNow === true` 时生效。
3. **匀速步行消除滑步**：
   - 将 `vault-runtime.js:3243` 改为匀速移动：
     ```js
     const maxStep = walkSpeedPx * sdt;
     if (Math.abs(dx) <= maxStep) {
       d.x = d.targetX;
     } else {
       d.x += Math.sign(dx) * maxStep;
       d.dir = Math.sign(dx);
     }
     ```
   - 保持 `walkSpeedPx` 与 `STRIDE_FREQ` 匹配，使「迈一步」的距离与角色腿长视觉比例一致。
4. **减少无端瞬移**：
   - 跨层移动优先等待/使用电梯轿厢；仅在存档异常修复或确无连通电梯时才触发 `teleport`，避免日常调度期间频繁瞬移。

#### 验收标准
- 静止站立在房间的 3D 角色脚底严实贴合地面，无上下浮动弹跳。
- 角色在房内走动或前往餐厅/浴室/矿场时为匀速自然步行，腿部摆动频率随实际移速匹配，无起步飞冲、末尾滑行或无故瞬移。

---

## 4. 建议实施顺序与回归检查

1. **第一批（低风险快修）**：`FIX-01`（去除 8 个房间紫色合模线） + `FIX-02`（修复 BTC 每帧舍入） + `FIX-03`（车间缺料明确提示）
2. **第二批（表现打磨）**：`OPT-01`（去除 emoji + 矢量 `Zzz`） + `OPT-02`（角色贴地、匀速步行、步频绑定）
3. **回归验证项**：
   - [ ] 2/3 格全部 8 类新房间内部无紫色合模线；
   - [ ] 矿场通电+有人值守时 BTC 实时增长且可正常兑换瓶盖；
   - [ ] `5.56mm` 弹药在资源不足小数时明确提示缺口，凑齐后自动开工；
   - [ ] 希儿/艾莲/传说角色/门口幸存者头顶无 emoji，睡觉角色显示矢量 `Zzz`；
   - [ ] 3D 角色静止贴地不浮动、行走匀速、步态与移速协调。
