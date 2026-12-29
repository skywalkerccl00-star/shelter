# 《避难所》UI 优化 PRD 计划书（UI优化4）

**文档版本**：v2.4-patch4（对话框质感、图鉴与居民档案扩展、房间面板精简、底部栏背包与控制面板）  
**基准代码库**：`shelter-main.zip`（与前几份 PRD 基于同一份未改动的源码）  
**关联约束**：新增的「背包」与「控制面板」弹窗需统一纳入 `UI优化3` 的 `closeAllMainModals(exceptId)` 互斥管理，并继承 `.modal-card` 吸顶标题与安卓 `touch-action: pan-y` 滚动规范。

---

## 1. 优化目标总览

| 编号 | 需求项 | 涉及核心文件 | 目标效果 |
| :--- | :--- | :--- | :--- |
| **UI-06** | 角色头顶对话框风格重绘 | `src/runtime/vault-runtime.js` | 告别简陋白底直角矩形，统一改为与主界面一致的 Vault-Tec 深色琥珀终端风气泡 |
| **UI-07** | 图鉴新增「敌人」分类 + 「角色」点击看居民档案 | `src/runtime/vault-runtime.js`、`src/types/game.ts`、`src/core/rules.ts` | 图鉴可查阅敌人档案与克制关系；点击已解锁角色可直接弹出居民档案 |
| **UI-08** | 居民档案新增「攻速」并区分「近战 / 远程」 | `src/core/rules.ts`、`src/core/config.ts`、`src/runtime/vault-runtime.js` | 战斗属性完整展示攻击类型（物理/能量/量子）、攻击距离（近战/远程）与攻速 |
| **UI-09** | 房间属性面板精简 + 居民名单收纳至「人员 6/6」 | `src/runtime/vault-runtime.js` | 去掉「运行模式：全自动实时流」「规模」「地层」冗余行，默认折叠具体居民 |
| **UI-10** | 底部栏新增「背包」与「控制面板」 | `index.html`、`css/modals.css`、`src/runtime/vault-runtime.js` | 「背包」集中看资源道具；「控制面板」可视化展示 24h 不同时段各资源波动条 |

---

## 2. 详细设计与改造方案

### 2.1 UI-06：角色头顶对话框改为 Vault-Tec 主界面风格

#### 现状定位
当前 `src/runtime/vault-runtime.js` 共 **4 处**各自用白底直角矩形绘制气泡：
- L5419–5425（常规 2D/内联角色）
- L5475–5481（副分支绘制）
- L5576–5582（门口幸存者）
- L8348–8354（希儿角色）

表现为 `ctx.fillStyle = 'rgba(255,255,255,0.95)'; ctx.fillRect(...)`，在暗色避难所背景下过于刺眼、无圆角、无指向尾、无边框。

#### 改造方案
1. 抽象统一绘制函数 **`drawSpeechBubbleVaultTec(ctx, x, bottomY, text, opts)`**：
   - **底色**：深色半透明终端底 `rgba(15, 23, 42, 0.90)`（与 `--panel` 一致）；
   - **边框与高光**：`1px` 细描边 `rgba(252, 211, 77, 0.55)`（主界面琥珀金 `--amber`），顶部额外加 `1.5px` 微亮金边线或细青边线（传说角色可用 `#60a5fa` / `#facc15` 区分）；
   - **形状**：圆角矩形（`r = 6px`）+ 底部居中小三角指针（指向角色头顶）；
   - **文字**：浅亮灰白 `#f8fafc`，`bold 10.5px` 等宽/无衬线字体，左右留白 `8px`，文本超长时自动截断或换行（上限 14 个汉字）；
   - **动效**：弹出前 `0.2s` 轻微缩放/上浮进入，消失前 `0.3s` 渐隐（`globalAlpha`）。
2. 将上述 4 处全部替换为调用 `drawSpeechBubbleVaultTec(...)`。

#### 验收标准
- 任意角色（含普通居民、希儿、艾莲、门口幸存者）触发台词时，气泡均为深色圆角琥珀终端风，与主界面 UI 视觉统一且清晰可读。

---

### 2.2 UI-07：图鉴新增「敌人」图鉴 + 「角色」点击弹出居民档案

#### 现状定位
- `src/runtime/vault-runtime.js:8009-8145`：`codexTab` 当前仅含 `weapon / outfit / pet / other / room / dweller` 六个页签；
- `src/types/game.ts` 中 `CodexState` 缺少 `enemy: string[]`；
- `renderCodexModal` 中 `dweller` 条目虽有展示，但未绑定点击打开 `openDwellerCard(dweller.id)`。

#### 改造方案
1. **数据结构扩展**：
   - `CodexState` 新增 `enemy: string[]`（存档迁移时自动补默认空数组 `[]`）；
   - 新增静态配置 `ENEMY_CODEX`（放在 `src/core/config.ts`）：
     | ID | 名称 | 类型 | 克制提示 | 解锁方式 |
     | :--- | :--- | :--- | :--- | :--- |
     | `raider` | 废土掠夺者 | 入侵者 | 量子 `1.35×` / 能量 `1.25×` | 击退掠夺者解锁 |
     | `raider_elite` | 精英掠夺者 | 精英入侵 | 量子 `1.35×` / 能量 `1.25×` | 击退精英掠夺者解锁 |
     | `roach` | 辐射巨蟑 | 变异生物 | 量子 `1.25×` / 物理 `1.20×` | 消灭虫灾解锁 |
     | `fire` | 电气火灾 | 房间灾害 | 量子 `1.30×` / 能量 `1.15×` | 扑灭火灾解锁 |
     | `ghoul` | 发光尸鬼 | 废土怪物 | 能量 / 量子高伤 | 废土探索遭遇解锁 |
   - 在 `resolveIncident` 危机解除与废土遭遇结算时，自动调用 `backfillCodex` 写入对应 `enemy` ID。
2. **图鉴页签增加「敌人」**：
   - 在 `codexTabs` 新增 `enemy: '敌人'`；未解锁时显示剪影与解锁条件，解锁后显示名称、属性克制标签与危险等级。
3. **「图鉴 → 角色」点击打开居民档案**：
   - 当 `codexTab === 'dweller'` 且该条目 `unlocked === true` 时，为卡片绑定 `cursor: pointer` 与 `click` 事件；
   - 按 `name` 在 `state.dwellers` 中查找对应居民对象：
     - **若该居民当前存活/在避难所或废土中**：关闭图鉴并调用 `openDwellerCard(dw.id)` 弹出完整居民档案；
     - **若为仅历史解锁但暂不在场角色**：Toast 提示「该角色暂未在避难所内」。

#### 验收标准
- 图鉴页签新增「敌人」并可正确记录/解锁各类入侵与灾害；
- 在「图鉴 → 角色」点击任意已入驻居民，立即弹出其完整居民档案卡片。

---

### 2.3 UI-08：居民档案新增「攻速」，区分「近战 / 远程」

#### 现状定位
- `src/core/rules.ts:56` 的 `getCombatStats(d)` 当前仅返回 `{ atk, atkType, pdef, mdef, critRate, critDmg }`，缺少攻击距离分类与攻击速度。
- `src/runtime/vault-runtime.js:2056+` 的 `openDwellerCard` 战斗属性栏同步需要扩展。

#### 改造方案
1. **武器配置扩展**（`src/core/config.ts`）：为 `WEAPONS` 补充可选字段 `rangeType: '近战' | '远程'` 与 `baseAtkSpeed`（单位：`次/秒`）：
   - **近战 (`近战`)**：`fist` 徒手（`1.20/s`）、`hammer` 动力重锤（`0.65/s`）、`ellen_shears` 巨型剪刀刃（`0.95/s`）、`seele_scythe` 蓝蝴蝶镰刀（`1.05/s`）、`dark_seele_claw` 彼岸猩红爪（`1.25/s`）；
   - **远程 (`远程`)**：`pistol` 10mm手枪（`1.15/s`）、`shotgun` 霰弹枪（`0.70/s`）、`laser` 激光步枪（`1.35/s`）、`plasma` 等离子炮（`0.85/s`）。
2. **`getCombatStats(d)` 扩展**（`src/core/rules.ts`）：
   - 计算最终攻速（受敏捷 `A` 微幅加成）：
     $$\text{atkSpeed} = \text{round}\big(\text{baseAtkSpeed} \times (1 + \min(0.45,\; (A - 1) \times 0.035)) \times 100\big) / 100$$
   - 返回对象新增 **`rangeType`** 与 **`atkSpeed`**。
3. **居民档案 UI 展示**（`src/runtime/vault-runtime.js` `openDwellerCard`）：
   - 在战斗属性区域（`dc-cbox`）新增两格：
     - `攻击方式`：显示 `近战`（琥珀/橙色标签）或 `远程`（青蓝标签）；
     - `攻速`：显示 `${cs.atkSpeed.toFixed(2)} 次/秒`。

#### 验收标准
- 打开任意居民档案，可清晰看到该居民当前武器是「近战」还是「远程」以及实时计算的「攻速（次/秒）」；更换武器或提升敏捷 `A` 后，数值实时变化。

---

### 2.4 UI-09：精简房间属性面板，居民列表收纳进「人员 6/6」

#### 现状定位
在 `src/runtime/vault-runtime.js` `renderInspector()` 中：
- L6321：`<div class="insp-stat">地层 / 规模<b>${strataInfo.label} · ${room.width}格</b></div>`
- L6322：`<div class="insp-stat">运行模式<b>全自动实时流</b></div>`
- L6351：`<div class="insp-stat">规模<b>${room.width} 格 · Lv.${room.level}</b></div>`
- L6354：`<div class="insp-stat">地层<b>${strataInfo.label}</b></div>`
- 房间内具体居民列表直接铺开展示，在 3 格满员（6 人）时非常占空间。

#### 改造方案
1. **删除冗余字段**：
   - 从 `renderInspector()` 中**移除**「运行模式：全自动实时流」、「规模」、「地层」三项展示（保留真正影响决策的实时指标：耗电、工业用水、产出/效率、房间专属模式如过热/赶工/禁闭/清洁）。
   - 房间等级可精简保留在标题栏徽章上（如 `发电厂 · Lv.2`）。
2. **具体居民收纳到「人员 X/Y」可折叠块**：
   - 在房间检查器中显示一个紧凑按钮/折叠条：**`人员 6/6 ▾`**（默认**收起**状态）；
   - 点击后展开该房间内具体居民名单（点击居民名可打开档案）；切换选中房间时默认恢复收起状态（或记住当前房间展开态 `inspectorCrewExpanded`）。

#### 验收标准
- 点击任意房间，面板不再出现「运行模式 全自动实时流」「规模」「地层」文字；
- 默认状态下仅显示简洁的「人员 X/Y」，点击后展开具体居民列表。

---

### 2.5 UI-10：底部栏新增「背包」与「控制面板」

#### 入口改造（`index.html:224-235`）
在 `#bottombar` 的 `.tool-group` 中新增两个按钮（保持简洁图标+文字，适应移动端横滑栏）：
- `<button class="tool-btn" id="btnBackpack"><span data-vt-icon="box"></span> 背包</button>`
- `<button class="tool-btn" id="btnControlPanel"><span data-vt-icon="activity"></span> 控制面板</button>`
（同时确保 `.tool-group` 具备 `touch-action: pan-x;` 以免安卓横滑底栏卡顿。）

#### 子模块 A：「背包」弹窗（`#backpackModal`）
- **定位**：替代散落在 BTC 弹窗中的小网格，作为全避难所**资源道具与库存资产**的统一查看入口；
- **展示内容**：
  1. **核心资源道具区**（卡片网格 + 当前数量 / 上限进度条）：
     - `rawFood` 初级食材（附「应急生食」快捷入口）
     - `ammo9mm` 9mm 弹药 / `ammo556` 5.56mm 弹药
     - `computeUnit` 算力数据单元
     - `scrapMetal` 再生金属锭 / `recycledPlastic` 再生塑料颗粒 / `wasteScrap` 待回收废料
  2. **货币与补给速览**：`caps` 瓶盖、`btc` BTC（附跳转交易所按钮）、`stim` 治疗针、`radaway` 消辐宁；
  3. **装备库存统计**：仓库未装备武器/制服/宠物/饰品件数（点击可跳转对应拆解或居民页面）。

#### 子模块 B：「控制面板」弹窗（`#controlPanelModal`）
- **定位**：参考硬核生存游戏的「资源监控台」，让玩家一眼看清**一天 24 小时（00–23h）内不同时间段不同资源的净产耗波动**！
- **可视化波动条设计**（纯 SVG / Flex 条形图，零外部图表库依赖，手机横屏秒开）：
  - 顶部资源切换 Tab：`全部总览` / `电力 ⚡` / `食物 🍖` / `水源 💧` / `BTC · 算力`；
  - 横轴为 **`00` 至 `23` 时（24 根分时柱状/波动条）**，并用一条高亮竖线标记**当前游戏时钟小时（如 `14:00`）**；
  - **颜色语义**：
    - 绿色柱（向上）：该时段预估**净盈余（产出 > 消耗）**；
    - 琥珀/红色柱（向下）：该时段预估**净亏空（消耗 > 产出，如早晚用餐高峰 `07/19` 时或夜间矿场满载）**；
    - 灰暗底格：停电/限电预警区间；
  - **数据来源（100% 基于现有规则函数实时采样估算）**：
    - 对 `h = 0..23` 逐小时遍历当前居民作息表（`getActivityAtHour`），分别汇总该小时在岗人数、正在用餐/沐浴/睡觉人数；
    - 调用现有 `getRoomProdPerHour`、`getRoomPowerDrainPerHour`、`getRoomWaterDrainPerHour`、`getDwellerWaterDrainPerHour`、`getDwellerMealFood`、`getMiningBtcPerHour`、`getDataCenterComputePerHour` 计算每小时净流量；
  - **底部摘要条**：显示「全日净发电」「全日净产粮」「全日净产水」「最大缺口时段（如 `19:00 食物 -48`）」，点击某小时柱条可浮现该时段产耗明细。

#### 验收标准
- 底部栏可见「背包」与「控制面板」按钮，点开后自动关闭其他主弹窗（纳入 `closeAllMainModals`）；
- 「背包」完整展示全部资源道具与上限进度条；
- 「控制面板」准确绘制 00–23 小时不同资源的盈余/亏空波动条，并随玩家修改时间表或增建房间实时刷新。

---

## 3. 回归验证清单

- [ ] **UI-06**：角色头顶台词气泡全部为深色圆角琥珀终端风，无白底直角矩形残留；
- [ ] **UI-07**：图鉴内新增「敌人」分类；点击「角色」中已入驻居民弹出对应居民档案；
- [ ] **UI-08**：居民档案正确显示「近战/远程」与「攻速（次/秒）」，随武器与敏捷变化；
- [ ] **UI-09**：房间属性面板无「全自动实时流 / 规模 / 地层」文字，居民列表收纳在「人员 X/Y」内；
- [ ] **UI-10**：底部栏「背包」正常显示全部资源道具，「控制面板」正常显示 24h 分时资源波动条且与实时作息表联动；
- [ ] 两个新弹窗均遵守 `UI优化3` 的互斥关闭、吸顶关闭按钮与安卓纵滑触控规范。
