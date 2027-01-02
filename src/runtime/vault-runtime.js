// Vault 42 Modular Runtime Entry (bundled by Vite, backed by typed src/core & src/render3d)
import { createVault3DEngine } from "../render3d/engine.js";
import { afterDraw } from "../render3d/quality";
import { createSpineSpriteCache, SEELE_FORM_META } from "./spine-sprite-cache";
import {
  DOOR_CENTER_Z_GAME,
  DOOR_OPEN_HALF_Z,
  DOOR_PASS_THRESHOLD,
  WALL_HALF_THICK,
  PLAYER_RADIUS,
  isNonTaskRoomType,
  isAlignedWithDoorOpening,
  findRoomAtCell,
  findSameRowWalkableSpan,
  planRouteBetweenRooms,
} from "../render3d/door-logic";
import {
  getDoorWorldSpan2D,
  isPointInDoorZone2D,
  getDoorVisitorSlot2D,
  getDoorAcceptSpawnX2D,
  getWastelandWalkPath2D,
  getForecourtZoneRects2D,
  hitTestForecourtZone2D,
  createInitialRooms,
} from "../core/layout-coords";
import {
  DAY_DURATION_SEC,
  HOUR_DURATION_SEC,
  MEAL_GRACE_SEC,
  SCHEDULE_ACTIVITIES,
  ACTIVITY_ORDER,
  createDefaultSchedules,
  ensureSchedules,
  dayTimeToClock,
  clockHourToDayTime,
  getDwellerSchedule,
  getActivityAtHour,
  resolveTargetRoomForActivity,
  createCustomSchedule,
  ROUTINE_BUFF_DURATION_SEC,
  computeRoutineEfficiencyMult,
} from "../core/schedule";
import {
  COLS,
  ROWS,
  VISIBLE_ROWS,
  CARAVAN_COST_CAPS,
  CARAVAN_SUPPLY_AMOUNT,
  CARAVAN_COOLDOWN_SEC,
  FORECOURT_CONFIG,
  DOWNED_AUTO_STABILIZE_SEC,
  DW_CONSUMPTION,
  RADIO_GACHA_CONFIG,
  EXPANSION_CONFIG,
  WORKSHOP_RECIPES,
  PHASE3_CONFIG,
  WEAPON_AMMO_KIND,
  ENEMY_CODEX,
  getStrataForRow,
  STIMPAK_HEAL_RATIO,
  AUTO_MEDBAY_HP_RATIO,
  NO_STIMPAK_HP_RATIO,
  MEDBAY_REGEN_MULT,
  BASE_HP_REGEN_PER_SEC,
  STIMPAK_COOLDOWN_SEC,
  VAULT_TEMP_CONFIG,
  MOTION_LIGHT_CONFIG,
  OPS_MAINT_CONFIG,
  TEMP_OVERLAY_CONFIG,
  HELICOPTER_CONFIG,
  BUILD_CATEGORIES,
  ZOMBIE_VARIANTS,
} from "../core/config";
import {
  SPECIAL_KEYS,
  SPECIAL_DESC,
  buildSpecialRadarModel,
} from "../ui/dweller-radar";
import {
  evaluateMaterialStatus,
  applyControlPanelSimulation,
  computeControlPanelKpis,
  computeSquadStats,
  recommendSquadIds,
  groupExpeditionSquads,
  formatClockDuration,
  computeExpeditionProgress,
  classifyWasteLogEntry,
  WASTELAND_ZONES,
  getWastelandZone,
  evaluateSquadZoneReadiness,
  filterAndSortDwellers,
  computeFormationBonus,
  pickSmartAssignDwellers,
  rollWastelandChoice,
  resolveWastelandChoice,
} from "../ui/modals-logic";

export function bootVaultRuntime({ THREE, bus, saveRepo, fixedLoop, coreRules, skyWeather, vtIcons, initialQualityTier, initialCharacterStyle }) {
  const vt = vtIcons || { icon: () => '', room: () => '', phase: () => '', activity: () => '', gear: () => '' };
  /** Renders compact icon + red down arrow + tabular drain value (muted gray when 0). */
  function renderDrainChip(kind, value) {
    const v = Number(value) || 0;
    const ico = kind === 'water' ? vt.icon('droplet', 'dc-ico') : vt.icon('bolt', 'dc-ico');
    if (v <= 0.01) {
      return `<span class="drain-chip is-zero">${ico}<span class="dc-num">0.0/h</span></span>`;
    }
    const arr = `<span class="dc-arrow">${vt.icon('arrowDown', 'dc-arr-ico')}</span>`;
    return `<span class="drain-chip is-${kind}">${ico}${arr}<span class="dc-num">${v.toFixed(1)}/h</span></span>`;
  }
// ==================== CONFIG ====================
  const SAVE_KEY = 'vault42_landscape_v3';

  const ROOM_TYPES = {
    door:     { id:'door', name:'避难所大门', icon:'🚪', color:'#64748b', cost:0, powerUse:1.5, stat:'E', buildable:false, desc:'自动防护防线（属性取决于挂载武器；Lv.3 双武器挂载；待机 0.0/h，接敌满载耗电），新幸存者在此等候。' },
    elevator: { id:'elevator', name:'电梯井', icon:'🛗', color:'#64748b', cost:40, powerUse:0.4, stat:null, buildable:true, desc:'连接上下楼层，让居民快速通行并向更深地层扩建。' },
    power:    { id:'power', name:'发电厂', icon:'⚡', color:'#eab308', cost:100, powerUse:0, stat:'S', buildable:true, desc:'全自动实时流式产电（无人可基础运行，居民进驻加成；主属性：力量 S），满电待机、停电冷启动。', produces:'power', baseYield:9, baseTime:30 },
    water:    { id:'water', name:'净水站', icon:'💧', color:'#0ea5e9', cost:100, powerUse:1.8, stat:'P', buildable:true, desc:'全自动实时流式产水（无人可基础运行，居民进驻加成；主属性：感知 P），满仓自动保压关电（0.0/h）。', produces:'water', baseYield:9, baseTime:30 },
    diner:    { id:'diner', name:'餐厅', icon:'🍖', color:'#f97316', cost:100, powerUse:1.5, stat:'A', buildable:true, desc:'每小时自动烹饪入仓（主属性：敏捷 A）。等级越高用餐越省粮。', produces:'food', baseYield:8, baseTime:30 },
    quarters: { id:'quarters', name:'宿舍', icon:'🛏️', color:'#a855f7', cost:120, powerUse:0.8, stat:'C', buildable:true, desc:'提升人口上限 +4/格，为居民提供休息空间与舒适度。', popBonus:4 },
    medbay:   { id:'medbay', name:'医务室', icon:'💉', color:'#10b981', cost:160, powerUse:2.2, stat:'I', buildable:true, desc:'合成治疗针（主属性：智力 I），快速恢复受伤居民。', produces:'stim', baseYield:1, baseTime:20 },
    science:  { id:'science', name:'科学实验室', icon:'☢', color:'#60a5fa', cost:175, powerUse:2.5, stat:'I', buildable:true, desc:'合成消辐宁（主属性：智力 I），清除居民体内辐射。', produces:'radaway', baseYield:1, baseTime:22 },
    gym:      { id:'gym', name:'健身房', icon:'🏋️', color:'#ec4899', cost:180, powerUse:1.2, stat:'S', buildable:true, desc:'居民进驻后自动锻炼并永久提升力量 S / 耐力 E 等级！' },
    radio:    { id:'radio', name:'无线电室', icon:'📻', color:'#06b6d4', cost:200, powerUse:2.0, stat:'C', buildable:true, desc:'消耗瓶盖发射招募广播（唯一新居民来源），也可呼叫商队空投。' },
    storage:  { id:'storage', name:'仓库', icon:'📦', color:'#b45309', cost:130, powerUse:0.5, stat:'E', buildable:true, desc:'每格提升电力/食物/水源与食材上限，并降低每日自然损耗。', capBonus:50 },
    prison:   { id:'prison', name:'监狱/禁闭室', icon:'🔒', color:'#64748b', cost:180, powerUse:1.2, stat:'S', buildable:true, desc:'关押骚动或待审居民（豁免 24 小时日程），3 格支持审讯情报。' },
    bathhouse:{ id:'bathhouse', name:'公共浴室', icon:'♨', color:'#14b8a6', cost:160, powerUse:1.4, stat:'E', buildable:true, desc:'沐浴日程场所，大幅恢复心情与精力，并附带清爽增效。' },
    farm:     { id:'farm', name:'垂直水培菜园', icon:'🌱', color:'#22c55e', cost:150, powerUse:1.6, stat:'P', buildable:true, desc:'三级光谱产出初级食材（需送餐厅加工或应急生食）。' },
    armory:   { id:'armory', name:'枪械武器库', icon:'⌖', color:'#f59e0b', cost:210, powerUse:1.1, stat:'P', buildable:true, desc:'训练感知 P / 敏捷 A（互补健身房），战备模式提升防线防御。' },
    recycling:{ id:'recycling', name:'回收站', icon:'♻', color:'#14b8a6', cost:190, powerUse:1.8, stat:'S', buildable:true, desc:'自动将废料转化为再生金属锭与塑料颗粒，并支持多余装备拆解。' },
    workshop: { id:'workshop', name:'武器弹药车间', icon:'⚒', color:'#d97706', cost:240, powerUse:2.4, stat:'I', buildable:true, desc:'消耗金属与塑料制造 9mm/5.56mm 弹药与各阶武器，支持赶工模式。' },
    datacenter:{ id:'datacenter', name:'数据中心', icon:'▤', color:'#06b6d4', cost:320, powerUse:4.0, stat:'I', buildable:true, desc:'液冷高耗电算力阵列，产出算力单元赋能抽卡、矿场与高端武器。' },
    mining:   { id:'mining', name:'BTC 矿场', icon:'₿', color:'#f97316', cost:360, powerUse:5.5, stat:'I', buildable:true, desc:'高耗电挖矿设施持续产出 BTC，可兑换瓶盖或稀缺装备。' },
    emergency:{ id:'emergency', name:'应急中心', icon:'🚨', color:'#ef4444', cost:220, powerUse:1.6, stat:'A', buildable:true, desc:'常驻巡防小队定时跨层巡逻；任意房间发生危机时自动驰援并降低全员受击伤害。' },
    repair:   { id:'repair', name:'维修中心', icon:'🔧', color:'#f59e0b', cost:200, powerUse:1.5, stat:'S', buildable:true, desc:'灾后自动跨层赶往受损房间抢修设备，恢复 100% 生产效率与结构耐久。' },
    hvac:     { id:'hvac', name:'温控室', icon:'🌡️', color:'#38bdf8', cost:210, powerUse:2.0, stat:'I', buildable:true, desc:'监测并自动调节全所室内温度（18–26°C 舒适区间），过冷自动供暖、过热自动通风散热。' },
  };
  const isStreamRoomType = (t) => t === 'power' || t === 'water';
  const isAutoBankRoomType = (t) => t === 'power' || t === 'water' || t === 'diner';

  const WEAPONS = [
    { id:'ellen_shears', name:'巨型剪刀刃', dmg:22, atkType:'物理', rangeType:'近战', baseAtkSpeed:0.95, crit:22, cdmg:65, icon:'✂️', rarity:'legend' },
    { id:'seele_scythe', name:'蓝蝴蝶镰刀', dmg:24, atkType:'量子', rangeType:'近战', baseAtkSpeed:1.05, crit:24, cdmg:70, icon:'🦋', rarity:'legend' },
    { id:'dark_seele_claw', name:'彼岸猩红爪', dmg:26, atkType:'量子', rangeType:'近战', baseAtkSpeed:1.25, crit:28, cdmg:75, icon:'🩸', rarity:'legend' },
    { id:'logic_reason', name:'「逻辑与理性」', dmg:25, atkType:'能量', rangeType:'远程', baseAtkSpeed:1.20, crit:24, cdmg:72, icon:'🔫', rarity:'legend' },
    { id:'fist',    name:'徒手',       dmg:3,  atkType:'物理', rangeType:'近战', baseAtkSpeed:1.20, crit:0,  cdmg:0,  icon:'👊', rarity:'common' },
    { id:'pistol',  name:'10mm手枪',   dmg:6,  atkType:'物理', rangeType:'远程', baseAtkSpeed:1.15, crit:5,  cdmg:10, icon:'🔫', rarity:'common' },
    { id:'shotgun', name:'霰弹枪',     dmg:10, atkType:'物理', rangeType:'远程', baseAtkSpeed:0.70, crit:8,  cdmg:25, icon:'💥', rarity:'rare' },
    { id:'laser',   name:'激光步枪',   dmg:14, atkType:'能量', rangeType:'远程', baseAtkSpeed:1.35, crit:12, cdmg:20, icon:'🔦', rarity:'rare' },
    { id:'plasma',  name:'等离子炮',   dmg:20, atkType:'能量', rangeType:'远程', baseAtkSpeed:0.85, crit:16, cdmg:40, icon:'⚡', rarity:'legend' },
    { id:'hammer',  name:'动力重锤',   dmg:17, atkType:'物理', rangeType:'近战', baseAtkSpeed:0.65, crit:10, cdmg:45, icon:'🔨', rarity:'legend' }
  ];

  const OUTFITS = [
    { id:'vault',   name:'42号连体衣', bonus:{},        pdef:2,  mdef:2,  color:'#1d4ed8', stripe:'#facc15', icon:'👕', rarity:'common' },
    { id:'eng',     name:'重型工程服', bonus:{ S:2, E:1 }, pdef:8,  mdef:4,  color:'#b45309', stripe:'#fef08a', icon:'🦺', rarity:'rare' },
    { id:'lab',     name:'科研白大褂', bonus:{ I:2, P:1 }, pdef:3,  mdef:10, color:'#cbd5e1', stripe:'#38bdf8', icon:'🥼', rarity:'rare' },
    { id:'chef',    name:'复古厨师装', bonus:{ A:2, C:1 }, pdef:4,  mdef:5,  color:'#e2e8f0', stripe:'#fb923c', icon:'🧑‍🍳', rarity:'rare' },
    { id:'ranger',  name:'废土游骑甲', bonus:{ E:2, A:2, P:1 }, pdef:12, mdef:9,  color:'#44403c', stripe:'#ef4444', icon:'🧥', rarity:'legend' },
    { id:'power',   name:'T-45动力甲', bonus:{ S:3, E:3 }, pdef:18, mdef:14, color:'#64748b', stripe:'#facc15', icon:'🤖', rarity:'legend' }
  ];

  const PETS = [
    { id:'none',    name:'无宠物',       icon:'🐾', desc:'尚未携带宠物',       rarity:'common', dmg:0, happy:0, hp:0, prod:0 },
    { id:'dog',     name:'废土牧羊犬',   icon:'🐕', desc:'战斗伤害 +4',        rarity:'common', dmg:4, happy:0, hp:0, prod:0 },
    { id:'cat',     name:'避难所三花猫', icon:'🐈', desc:'幸福度 +10%',        rarity:'common', dmg:0, happy:10, hp:0, prod:0 },
    { id:'parrot',  name:'辐射鹦鹉',     icon:'🦜', desc:'产出/瓶盖 +18%',     rarity:'rare',   dmg:0, happy:5, hp:0, prod:0.18 },
    { id:'golden',  name:'金毛救援犬',   icon:'🦮', desc:'生命上限 +25',       rarity:'rare',   dmg:2, happy:4, hp:25, prod:0 },
    { id:'wolf',    name:'雪原冰狼',     icon:'🐺', desc:'伤害 +8 · 生命 +20', rarity:'legend', dmg:8, happy:0, hp:20, prod:0 },
    { id:'bcat',    name:'暗影黑猫',     icon:'🐈‍⬛', desc:'生产 +25% · 幸+8%', rarity:'legend', dmg:2, happy:8, hp:10, prod:0.25 }
  ];

    const OTHERS = [
    { id:'none',      name:'无饰品',     icon:'🎒', desc:'尚未佩戴其他饰品',   rarity:'common', dmg:0, happy:0, hp:0, prod:0 },
    { id:'coin',      name:'幸运硬币',   icon:'🪙', desc:'产出/瓶盖 +10%',     rarity:'common', dmg:0, happy:3, hp:0, prod:0.10 },
    { id:'goggles',   name:'战术护目镜', icon:'🥽', desc:'战斗伤害 +3',        rarity:'rare',   dmg:3, happy:0, hp:0, prod:0 },
    { id:'watch',     name:'复古怀表',   icon:'⌚', desc:'生产速度 +15%',      rarity:'rare',   dmg:0, happy:4, hp:0, prod:0.15 },
    { id:'charm',     name:'核子护符',   icon:'☢️', desc:'生命 +20 · 幸+6%',   rarity:'legend', dmg:2, happy:6, hp:20, prod:0.08 },
    { id:'harmonica', name:'老式口琴',   icon:'🎵', desc:'幸福度 +12%',        rarity:'rare',   dmg:0, happy:12, hp:0, prod:0.06 }
  ];

    const MALE_NAMES = ['林默','陈昊','赵凯','周铭','张毅','王烁','陆远','吴越','孙浩','郑航','马俊','许诺','沈舟','叶凡'];
  const FEMALE_NAMES = ['苏晴','林溪','顾瑶','沈薇','唐欣','白露','叶知','程夏','许安','宋琪','安然','温宁','楚灵'];
  const LEGEND_NAMES = ['艾莲','希儿','黑希儿','优香','核爆老兵·凯撒','蓝衣博士·艾琳','废土传奇·零号','辐射猎手·诺拉'];
  const HAIR_COLORS = ['#2b1b12','#5a3a22','#a8763e','#d4b46a','#1f2937','#7c2d12','#4c1d95'];
  const SKIN_COLORS = ['#f6d5b8','#e8bc96','#d6a17a','#f0cfb0','#c88e65'];

  const SPEECH_LINES = {
    power: ['齿轮转得很顺！','电力拉满！','今天没跳闸～','再来点力量！'],
    water: ['过滤系统正常','喝一口纯净水','这水没辐射！','注意水压阀'],
    diner: ['烤蟑螂肉出炉啦','香喷喷的晚餐','谁偷吃了面包？','再来份合成肉'],
    quarters: ['床铺真软和','终于能歇会儿','这里的灯光好暖','要不要聊聊人生？'],
    medbay: ['治疗针快造好了','保持卫生！','别碰辐射水！','这管药剂纯度很高'],
    science: ['消辐宁配方稳定了','校准显微镜中…','别摇晃反应瓶！','辐射指标下降中'],
    gym: ['再来十组俯卧撑！','力量 +1！','流汗真爽！','目标 S10！'],
    radio: ['这里是 42 号避难所','有人收到信号吗？','放首老唱片吧～','欢迎加入我们！'],
    storage: ['箱子堆得整整齐齐','清点战前物资','这里真凉快'],
    emergency: ['全所巡防正常！','发现火情立刻冲！','收到报警，马上赶到！','走廊安保确认！'],
    repair: ['焊枪预热完毕！','结构加固中…','马上去修故障设备！','扳手在手，包修好！'],
    hvac: ['全所恒温 22°C！','新风循环已校准','散热管路气压正常','寒潮供暖待命中'],
    incident: ['快拿灭火器！','开火！开火！','顶住！','别让它们跑了！']
  };

  const WASTE_EVENTS = [
    { txt:'在废弃便利店撬开收银机，顺手搬出战前罐头！', caps:[30,70], dmg:[0,0], food:[15,35] },
    { txt:'搜刮旧加油站，捡到瓶盖和密封罐头。', caps:[22,50], dmg:[2,6], food:[15,28] },
    { txt:'击退野生发光尸鬼，搜出净水滤芯与战利品！', caps:[48,105], dmg:[7,14], gearChance:0.35, water:[15,30] },
    { txt:'在废墟诊所找到一支完好的治疗针和瓶装水！', caps:[12,28], dmg:[0,3], stim:1, water:[15,25] },
    { txt:'遇见废土神秘商人，顺手换到一颗核子电池！', caps:[25,55], dmg:[0,0], gearChance:0.45, power:[20,40] },
    { txt:'误入辐射风暴，赶紧躲进报废公交。', caps:[8,20], dmg:[9,16] },
    { txt:'端掉小型掠夺者营地，缴获能源与口粮！', caps:[65,130], dmg:[10,18], gearChance:0.6, food:[20,35], power:[20,40] }
  ];

  // ==================== AUDIO ====================
  class SoundEngine {
    constructor() { this.ctx = null; this.muted = false; }
    unlock() {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) this.ctx = new AC();
      }
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    }
    tone(freq, dur=0.08, type='sine', vol=0.07, slide=0) {
      if (this.muted || !this.ctx) return;
      try {
        const now = this.ctx.currentTime;
        const o = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        o.type = type; o.frequency.setValueAtTime(freq, now);
        if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), now + dur);
        g.gain.setValueAtTime(vol, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + dur);
        o.connect(g); g.connect(this.ctx.destination);
        o.start(now); o.stop(now + dur + 0.01);
      } catch (e) {}
    }
    click() { this.tone(540, 0.045, 'triangle', 0.055, -140); }
    collect() { this.tone(660, 0.07, 'sine', 0.075, 220); setTimeout(() => this.tone(990, 0.11, 'sine', 0.065), 50); }
    build() { this.tone(170, 0.12, 'sawtooth', 0.07, -50); setTimeout(() => this.tone(380, 0.11, 'triangle', 0.075, 140), 65); }
    upgrade() { [523,659,784,1046].forEach((f,i) => setTimeout(() => this.tone(f, 0.11, 'triangle', 0.065), i*55)); }
    shot() { this.tone(240 + Math.random()*80, 0.06, 'sawtooth', 0.05, -180); }
    alarm() { this.tone(420, 0.16, 'sawtooth', 0.065, 200); setTimeout(() => this.tone(640, 0.16, 'sawtooth', 0.065, -200), 170); }
    boxOpen() { [392,523,659,784,1046].forEach((f,i) => setTimeout(() => this.tone(f, 0.18, 'triangle', 0.075), i*70)); }
    error() { this.tone(180, 0.14, 'square', 0.055, -50); }
  }
  const sfx = new SoundEngine();



  // Forward SoundEngine triggers cleanly through EventBus too
  bus.on("sfx", ({ name }) => {
    if (sfx && typeof sfx[name] === "function") sfx[name]();
  });

  // ==================== STATE ====================
  let state = null;
  let nextId = 1;
  let started = false;
  let speed = 1;
  let timeAcc = 0;
  let globalT = 0;
  let incidentTimer = 50;
  let visitorTimer = 34;
  let saveTimer = 0;
  let questCollapsed = true;
  let powerOnline = true;
  let pendingOfflineReport = null;
  let loadedFromSave = false;
  let observerMode = false;
  let activeResPopover = null;
  let overlayMode = 'none'; // PRD9-05: 'none' | 'temp' | 'power'
  const PORTRAIT_VIEW_KEY = 'vault42_portrait_view_v1';
  let portraitViewEnabled = false;
  try { portraitViewEnabled = localStorage.getItem(PORTRAIT_VIEW_KEY) === '1'; } catch (e) {}
  if (portraitViewEnabled && typeof document !== 'undefined') document.body.classList.add('portrait-view-active');
  const heli2d = { phase: 'idle', timer: 0, reason: '', lastTriggerAt: -999 };
  const tempFx = { canvas: null, ctx: null, particles: [], mode: 'none', fade: 0 };
  const OFFLINE_MAX_SEC = 8 * 3600;
  const OFFLINE_MIN_SEC = 60;

  // UI Interaction
  let buildType = null;
  let pendingBuildCell = null;
  let selectedRoomId = null;
  let selectedDwellerId = null;
  let draggingDwellerId = null;
  let pendingDwellerId = null;
  let dwellerHoldTimer = null;
  let gearTargetDwellerId = null;
  let pointerX = 0, pointerY = 0;
  let hoverCell = null;
  let dragStartPos = { x: 0, y: 0 };

  // VFX
  let floaters = [];
  let particles = [];
  let tracers = []; // bullet laser lines
  let dust = [];
  let cameraShake = 0;
  const cam = { x: 0, y: 0, zoom: 1, minZ: 0.35, maxZ: 2.5 };

  function getBuiltFocusRow() {
    if (typeof state === 'undefined' || !state.rooms || !state.rooms.length) return Math.min(ROWS, 3);
    const maxOccupied = Math.max(1, ...state.rooms.map(r => r.row || 0));
    return Math.min(ROWS, Math.max(3, maxOccupied + 1));
  }

  function clampCam() {
    const gridW = layout.cellW * COLS;
    const maxPanX = Math.max(layout.canvasW * 0.6, gridW * 0.62);
    const minCamY = -Math.max(layout.canvasH * 0.38, layout.groundY * 0.65);
    const pitBottomY = layout.groundY + ROWS * layout.cellH;
    const maxCamY = Math.max(layout.canvasH * 0.55, (pitBottomY + layout.cellH * 0.85) - layout.canvasH * 0.5);
    cam.x = clamp(cam.x, -maxPanX, maxPanX);
    cam.y = clamp(cam.y, minCamY, maxCamY);
  }

  function setZoom(nextZ, anchorSX = layout.canvasW * 0.5, anchorSY = layout.canvasH * 0.5) {
    const prevZ = cam.zoom;
    const z = clamp(nextZ, cam.minZ, cam.maxZ);
    if (Math.abs(z - prevZ) < 0.0001) return;
    // Keep world point under (anchorSX, anchorSY) stationary
    const wx = (anchorSX - layout.canvasW * 0.5) / prevZ + layout.canvasW * 0.5 + cam.x;
    const wy = (anchorSY - layout.canvasH * 0.5) / prevZ + layout.canvasH * 0.5 + cam.y;
    cam.zoom = z;
    cam.x = wx - layout.canvasW * 0.5 - (anchorSX - layout.canvasW * 0.5) / z;
    cam.y = wy - layout.canvasH * 0.5 - (anchorSY - layout.canvasH * 0.5) / z;
    clampCam();
    const el = document.getElementById('zoomPct');
    if (el) el.textContent = Math.round(cam.zoom * 100) + '%';
  }

  function resetCamera() {
    cam.x = 0; cam.y = 0; cam.zoom = 1;
    const el = document.getElementById('zoomPct');
    if (el) el.textContent = '100%';
  }

  function screenToWorld(sx, sy) {
    return {
      x: (sx - layout.canvasW * 0.5) / cam.zoom + layout.canvasW * 0.5 + cam.x,
      y: (sy - layout.canvasH * 0.5) / cam.zoom + layout.canvasH * 0.5 + cam.y
    };
  }
  let doorOpenAnim = 0; // 0 closed -> 1 open
  let mergeShockwaves = []; // { x, y, r, maxR, life }

  let layout = { x0:0, y0:0, cellW:110, cellH:76, groundY:110, canvasW:800, canvasH:600 };

  // ==================== HELPERS ====================
  const rand = (a, b) => a + Math.random() * (b - a);
  const randInt = (a, b) => Math.floor(rand(a, b + 1));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const pick = arr => arr[Math.floor(Math.random() * arr.length)];
  const getWeapon = id => WEAPONS.find(w => w.id === id) || WEAPONS[0];
  const getOutfit = id => OUTFITS.find(o => o.id === id) || OUTFITS[0];
  const getPet = id => PETS.find(p => p.id === id) || PETS[0];
  const getOther = id => OTHERS.find(x => x.id === id) || OTHERS[0];

  function toast(msg, kind = '') {
    bus.emit('toast', { text: msg, kind: kind === 'warn' ? 'warn' : kind === 'danger' ? 'danger' : 'info' });
  }

  function getCombatStats(d) {
    const w = getWeapon(d.weapon);
    const o = getOutfit(d.outfit);
    const pt = getPet(d.pet);
    const ot = getOther(d.other);
    const atkType = w.atkType || '物理';
    const atkStat = atkType === '能量' ? effStat(d, 'I') : effStat(d, 'S');
    const atk = Math.round((w.dmg || 3) + (pt.dmg || 0) + (ot.dmg || 0) + atkStat * 1.2 + (d.level - 1));
    const pdef = Math.round(effStat(d, 'E') * 2 + (d.level - 1) * 1.5 + (o.pdef || 0));
    const mdef = Math.round(effStat(d, 'I') * 2 + (d.level - 1) * 1.5 + (o.mdef || 0));
    const critRate = Math.min(75, Math.round(5 + effStat(d, 'L') * 3 + (w.crit || 0)));
    const critDmg = Math.round(150 + effStat(d, 'A') * 5 + effStat(d, 'L') * 3 + (w.cdmg || 0));
    const agility = effStat(d, 'A');
    const rangeType = w.rangeType || (atkType === '能量' || w.id === 'pistol' || w.id === 'shotgun' ? '远程' : '近战');
    const baseAtkSpeed = w.baseAtkSpeed || 1.0;
    const atkSpeed = Math.round(baseAtkSpeed * (1 + Math.min(0.45, Math.max(0, agility - 1) * 0.035)) * 100) / 100;
    return { atk, atkType, pdef, mdef, critRate, critDmg, rangeType, atkSpeed };
  }

  function getTypeCounterMult(atkType, incidentType) {
    return coreRules.getTypeCounterMult(atkType, incidentType);
  }

  const WASTELAND_OUTPOSTS = [
    { id: 'shop',   name: '废弃便利店',   dist: 0.8, icon: '🏪', loot: '瓶盖与基础物资' },
    { id: 'gas',    name: '红火箭加油站', dist: 1.8, icon: '⛽', loot: '宠物与补给线索' },
    { id: 'relay',  name: '核能中继站',   dist: 3.2, icon: '📡', loot: '稀有能量武器' },
    { id: 'armory', name: '旧城军火库',   dist: 5.0, icon: '🪖', loot: '传说级装备掉落' }
  ];

  function checkUnlockOutposts(distKm, notify = true) {
    if (!state.unlockedOutposts) state.unlockedOutposts = [];
    const newly = [];
    for (const op of WASTELAND_OUTPOSTS) {
      if (distKm >= op.dist && !state.unlockedOutposts.includes(op.id)) {
        state.unlockedOutposts.push(op.id);
        newly.push(op);
      }
    }
    if (notify && newly.length) {
      newly.forEach(op => toast(`🗺 区域地图已解锁新据点：${op.icon} ${op.name}（${op.dist}km）`, 'warn'));
    }
    return newly;
  }

  function downDweller(d, reason) {
    if (!d || d.downed) return;
    d.downed = true;
    d.hp = 0;
    d.downedTimer = 0;
    d.happy = Math.max(12, d.happy - 12);
    bus.emit('dwellerDowned', { dwellerId: d.id, name: d.name });
    d.say = '需要急救…';
    d.sayTimer = 4;
    if (d.x) addFloater(d.x, d.y - 30, '🚑 昏迷!', '#f87171');
    toast(`🚑 ${d.name} 因${reason}陷入昏迷！使用治疗针可立即救起`, 'danger');
  }

    function effStat(d, key) {
    const outfit = getOutfit(d.outfit);
    return Math.min(10, (d.special[key] || 1) + (outfit.bonus[key] || 0));
  }

  function makeDweller(opts = {}) {
    const gender = opts.gender || (Math.random() < 0.5 ? 'M' : 'F');
    const name = opts.name || pick(gender === 'M' ? MALE_NAMES : FEMALE_NAMES);
    const special = opts.special || {
      S: randInt(1, 5), P: randInt(1, 5), E: randInt(1, 5),
      C: randInt(1, 5), I: randInt(1, 5), A: randInt(1, 5), L: randInt(1, 5)
    };
    return {
      id: nextId++, name, gender,
      level: opts.level || 1, xp: 0,
      hp: 100, maxHp: 100, rad: 0,
      happy: randInt(74, 94),
      hair: pick(HAIR_COLORS),
      skin: pick(SKIN_COLORS),
      special,
      weapon: opts.weapon || 'fist',
      outfit: opts.outfit || 'vault',
      pet: opts.pet || 'none',
      other: opts.other || 'none',
      roomId: opts.roomId || null,
      status: opts.status || 'vault',
      x: 0, y: 0, targetX: 0,
      walkPhase: Math.random() * 6,
      moodTick: Math.random() * 4,
      say: '', sayTimer: 0,
      trainProg: 0,
      downed: false, downedTimer: 0,
      waste: null,
      legend: !!opts.legend
    };
  }

  function makeQuests() {
    const pool = [
      { id:'build',       text:'建造或合并任意房间', target:2, prog:0, rewardCaps:150, rewardBox:1 },
      { id:'upgrade',     text:'升级任意房间至更高等级', target:1, prog:0, rewardCaps:140, rewardBox:0 },
      { id:'breaker',     text:'调整一次房间拉闸或合闸', target:1, prog:0, rewardCaps:100, rewardBox:0 },
      { id:'rush',        text:'完成极速生产挑战', target:1, prog:0, rewardCaps:110, rewardBox:1 },
      { id:'waste',       text:'派遣居民探索废土', target:1, prog:0, rewardCaps:100, rewardBox:0 },
      { id:'storage_lv2', text:'升级仓库至 Lv.2 降损耗', target:1, prog:0, rewardCaps:160, rewardBox:1 },
      { id:'caravan',     text:'呼叫一次商队紧急空投', target:1, prog:0, rewardCaps:140, rewardBox:0 },
      { id:'survive_day', text:'硬核模式下度过新的一天', target:1, prog:0, rewardCaps:180, rewardBox:1 },
      { id:'pop',         text:'避难所居民达到目标', target:8, prog:0, rewardCaps:200, rewardBox:1 }
    ];
    return [
      { ...pool[0], done:false },
      { ...pool[1], done:false },
      { ...pool[2], done:false }
    ];
  }

  function progressQuest(kind, amount = 1) {
    if (!state || !state.quests) return;
    for (const q of state.quests) {
      if (q.done) continue;
      if (q.id === kind) {
        if (kind === 'pop') q.prog = state.dwellers.filter(d => d.status !== 'door').length;
        else q.prog += amount;
        if (q.prog >= q.target) {
          q.prog = q.target;
          q.done = true;
          toast(`目标完成：${q.text}！（点击左上角领奖）`, 'warn');
          sfx.upgrade();
        }
      }
    }
    renderQuests();
  }

  function claimQuest(idx) {
    const q = state.quests[idx];
    if (!q || !q.done) return;
    state.caps += q.rewardCaps;
    if (q.rewardBox) {
      state.lunchboxes += q.rewardBox;
      triggerVaultHelicopter('lunchbox');
    }
    sfx.boxOpen();
    toast(`获得 ${q.rewardCaps} 瓶盖${q.rewardBox ? ` + ${q.rewardBox} 个午餐盒` : ''}`, 'warn');

    // Roll replacement quest (aligned with real-time survival loop)
    const curPop = state.dwellers.filter(d => d.status !== 'door').length;
    const templates = [
      { id:'collect',     text:'收集 3 次医务室或实验室补给', target:3, prog:0, rewardCaps:150, rewardBox:0 },
      { id:'rush',        text:'成功极速生产 2 次', target:2, prog:0, rewardCaps:160, rewardBox:1 },
      { id:'build',       text:'扩建 1 间新房间', target:1, prog:0, rewardCaps:120, rewardBox:0 },
      { id:'upgrade',     text:'升级 1 间房间', target:1, prog:0, rewardCaps:180, rewardBox:1 },
      { id:'breaker',     text:'在电网总览中调度拉闸/合闸', target:1, prog:0, rewardCaps:120, rewardBox:0 },
      { id:'caravan',     text:'通过无线电呼叫 1 次商队空投', target:1, prog:0, rewardCaps:150, rewardBox:1 },
      { id:'survive_day', text:'硬核模式下度过新的一天', target:1, prog:0, rewardCaps:190, rewardBox:1 },
      { id:'waste',       text:'派遣 1 人探索废土', target:1, prog:0, rewardCaps:140, rewardBox:0 },
      { id:'pop',         text:`居民达到 ${Math.min(24, curPop + 2)} 人`, target:Math.min(24, curPop + 2), prog:curPop, rewardCaps:220, rewardBox:1 }
    ];
    if (!state.rooms.some(r => r.type === 'storage' && r.level >= 2)) {
      templates.push({ id:'storage_lv2', text:'升级仓库至 Lv.2 降低损耗', target:1, prog:0, rewardCaps:180, rewardBox:1 });
    }
    const next = { ...pick(templates), done:false };
    state.quests[idx] = next;
    renderQuests();
    updateUI();
    saveGame();
  }

  function createInitialState() {
    nextId = 1;
    const init = createInitialRooms(nextId);
    const rooms = init.rooms;
    nextId = init.nextId;
    const doorR = rooms.find(r => r.type === 'door');
    if (doorR) doorR.doorWeapons = ['pistol'];
    const powerR = rooms.find(r => r.type === 'power');
    const waterR = rooms.find(r => r.type === 'water');
    const dinerR = rooms.find(r => r.type === 'diner');
    const qR = rooms.find(r => r.type === 'quarters');

    const dwellers = [
      makeDweller({ name:'林默', gender:'M', roomId:powerR.id, weapon:'pistol', outfit:'eng', pet:'dog', special:{ S:5,P:2,E:3,C:2,I:2,A:2,L:3 } }),
      makeDweller({ name:'赵凯', gender:'M', roomId:powerR.id, weapon:'fist', outfit:'vault', special:{ S:4,P:2,E:4,C:1,I:2,A:2,L:2 } }),
      makeDweller({ name:'苏晴', gender:'F', roomId:waterR.id, weapon:'pistol', outfit:'lab', special:{ S:2,P:5,E:2,C:3,I:3,A:2,L:2 } }),
      makeDweller({ name:'顾瑶', gender:'F', roomId:dinerR.id, weapon:'fist', outfit:'chef', special:{ S:2,P:3,E:2,C:2,I:2,A:5,L:3 } }),
      makeDweller({ name:'陆远', gender:'M', roomId:qR.id, weapon:'fist', outfit:'vault', special:{ S:2,P:2,E:3,C:5,I:3,A:2,L:3 } }),
      makeDweller({ name:'白露', gender:'F', roomId:qR.id, weapon:'fist', outfit:'vault', special:{ S:2,P:2,E:2,C:5,I:3,A:3,L:2 } }),
      makeDweller({ name:'周铭', gender:'M', status:'door', roomId:null, weapon:'shotgun', special:{ S:4,P:4,E:4,C:2,I:3,A:3,L:3 } })
    ];

    for (const d of dwellers) {
      d.homeRoomId = d.roomId ?? null;
      d.scheduleId = 'default';
      d.scheduleActivity = 'work';
      d.sleeping = false;
      d.missedMeals = 0;
      d.mealGraceTimer = 0;
      d.mealPending = false;
      d.mealWindowKey = '';
      d.starvedHalf = false;
      d.recentWasteReturnTimer = 0;
    }

    for (const rm of rooms) {
      rm.hp = 100;
      rm.maxHp = 100;
      rm.damaged = false;
    }

    state = {
      power: 185, food: 115, water: 115, caps: 480, btc: 0, btcRate: coreRules.getBtcExchangeRate(1), btcRateDay: 1, stim: 4, radaway: 3,
      tempC: VAULT_TEMP_CONFIG.initialTempC,
      lunchboxes: 1,
      invWeapons: ['pistol'],
      invOutfits: ['eng'],
      invPets: ['cat', 'parrot'],
      invOthers: ['coin', 'watch'],
      materials: coreRules.createDefaultMaterials(12),
      radioGacha: coreRules.createDefaultRadioGacha(),
      prisonState: {},
      unlockedOutposts: [],
      quests: makeQuests(),
      rooms, dwellers, nextId,
      schedules: createDefaultSchedules(),
      pauseDrain: true,
      powerShedLevel: 0,
      caravanCooldownSec: 0,
      forecourt: coreRules.createDefaultForecourtState(),
      day: 1, dayTime: clockHourToDayTime(8, DAY_DURATION_SEC), elevatorY: 1,
      raidersActive: false
    };
    computeCaps();
    powerOnline = state.power > 0.5;
    loadedFromSave = false;
    pendingOfflineReport = null;
  }

  function saveGame() {
    if (!state) return;
    state.nextId = nextId;
    saveRepo.scheduleSave(state, 1500);
  }
  function saveGameNow(forceBackup = false) {
    if (!state) return;
    state.nextId = nextId;
    saveRepo.saveImmediate(state, forceBackup);
  }

  function loadGame() {
    const res = saveRepo.load();
    if (!res) return false;
    state = res.state;
    state.lunchboxes = state.lunchboxes ?? 1;
    state.invWeapons = state.invWeapons || [];
    state.invOutfits = state.invOutfits || [];
    state.invPets = state.invPets || ['dog', 'cat'];
    state.invOthers = state.invOthers || ['coin', 'watch'];
    state.unlockedOutposts = state.unlockedOutposts || [];
    state.quests = state.quests || makeQuests();
    if (typeof state.radaway !== 'number') state.radaway = 3;
    if (typeof state.pauseDrain !== 'boolean') state.pauseDrain = true;
    if (typeof state.powerShedLevel !== 'number') state.powerShedLevel = 0;
    if (typeof state.caravanCooldownSec !== 'number') state.caravanCooldownSec = 0;
    if (typeof state.btc !== 'number' || !Number.isFinite(state.btc)) state.btc = 0;
    if (typeof state.btcRate !== 'number' || !Number.isFinite(state.btcRate)) state.btcRate = coreRules.getBtcExchangeRate(state.day || 1);
    if (typeof state.btcRateDay !== 'number') state.btcRateDay = state.day || 1;
    coreRules.ensureMaterials(state);
    coreRules.ensureForecourtState(state);
    if (!state.radioGacha || typeof state.radioGacha !== 'object') state.radioGacha = coreRules.createDefaultRadioGacha();
    if (!Array.isArray(state.radioGacha.history)) state.radioGacha.history = [];
    if (!state.prisonState || typeof state.prisonState !== 'object') state.prisonState = {};
    if (typeof state.tempC !== 'number' || !Number.isFinite(state.tempC)) state.tempC = VAULT_TEMP_CONFIG.initialTempC;
    state.schedules = ensureSchedules(state.schedules);
    for (const r of state.rooms) {
      if (isAutoBankRoomType(r.type)) r.ready = false;
      if (typeof r.manualOff !== 'boolean') r.manualOff = false;
      r.maxHp = (typeof r.maxHp === 'number' && r.maxHp > 0) ? r.maxHp : 100;
      r.hp = (typeof r.hp === 'number' && Number.isFinite(r.hp)) ? r.hp : r.maxHp;
      r.damaged = typeof r.damaged === 'boolean' ? r.damaged : (r.hp < r.maxHp);
      if (typeof r.aged !== 'boolean') r.aged = false;
      if (typeof r.agedProg !== 'number' || !Number.isFinite(r.agedProg)) r.agedProg = 0;
      if (typeof r.trashCount !== 'number' || !Number.isFinite(r.trashCount)) r.trashCount = 0;
      r.trashCount = Math.max(0, Math.min(OPS_MAINT_CONFIG.maxTrashPerRoom, Math.floor(r.trashCount)));
      if (typeof r.lightOn !== 'boolean') r.lightOn = true;
      if (typeof r.lightOffTimer !== 'number' || !Number.isFinite(r.lightOffTimer)) r.lightOffTimer = 0;
      if (typeof r.lightLevel !== 'number' || !Number.isFinite(r.lightLevel)) r.lightLevel = r.lightOn ? 1 : 0;
      if (r.type === 'bathhouse' && typeof r.hygiene !== 'number') r.hygiene = 100;
      if (r.type === 'farm' && typeof r.wilted !== 'boolean') r.wilted = false;
      if (r.type === 'farm' && !r.mode) r.mode = 'growing';
      if (r.type === 'bathhouse' && !r.mode) r.mode = 'open';
      if (r.type === 'prison' && !r.mode) r.mode = 'guard';
      if (r.type === 'armory' && !r.mode) r.mode = 'training';
      if (r.type === 'armory' && !r.armoryFocus) r.armoryFocus = 'balanced';
      if (r.type === 'recycling' && !r.mode) r.mode = 'auto';
      if (r.type === 'workshop' && !r.mode) r.mode = 'normal';
      if (r.type === 'workshop' && !r.craftRecipeId) r.craftRecipeId = 'ammo9mm';
      if (r.type === 'datacenter' && !r.mode) r.mode = 'normal';
      if (r.type === 'mining' && !r.mode) r.mode = 'full';
      if (r.type === 'emergency' && !r.mode) r.mode = 'patrol';
      if (r.type === 'repair' && !r.mode) r.mode = 'routine';
      if (r.type === 'hvac' && !r.mode) r.mode = 'standby';
      if (r.type === 'door') {
        const maxSlots = coreRules.getDoorMaxWeaponSlots(r);
        r.doorWeapons = Array.isArray(r.doorWeapons)
          ? r.doorWeapons.filter(id => typeof id === 'string' && id.length > 0 && id !== 'fist').slice(0, maxSlots)
          : [];
      }
    }
    // Finalize any in-flight reassignment from a previous session cleanly at the destination room
    for (const d of state.dwellers) {
      if (d.pendingRoomId != null) {
        if (state.rooms.some(r => r.id === d.pendingRoomId)) d.roomId = d.pendingRoomId;
        d.pendingRoomId = null;
      }
      if (d.homeRoomId == null && d.roomId != null) d.homeRoomId = d.roomId;
      if (!d.scheduleId || !state.schedules.some(s => s.id === d.scheduleId)) d.scheduleId = state.schedules[0].id;
      d.sleeping = false;
      d.detained = Boolean(d.detained);
      d.cleanTimer = typeof d.cleanTimer === 'number' ? Math.max(0, d.cleanTimer) : 0;
      d.fedTimer = typeof d.fedTimer === 'number' ? Math.max(0, d.fedTimer) : 0;
      d.restedTimer = typeof d.restedTimer === 'number' ? Math.max(0, d.restedTimer) : 0;
      d.missedMeals = typeof d.missedMeals === 'number' ? Math.max(0, Math.floor(d.missedMeals)) : 0;
      d.mealGraceTimer = typeof d.mealGraceTimer === 'number' ? Math.max(0, d.mealGraceTimer) : 0;
      d.mealPending = Boolean(d.mealPending);
      d.starvedHalf = Boolean(d.starvedHalf);
      d.recentWasteReturnTimer = typeof d.recentWasteReturnTimer === 'number' ? Math.max(0, d.recentWasteReturnTimer) : 0;
      d.travelState = null;
      d.roaming = false;
      d.roamTargetX = null;
      d.worldRow = null;
    }
    nextId = state.nextId || (Math.max(10, ...state.rooms.map(r => r.id), ...state.dwellers.map(d => d.id)) + 1);
    computeCaps();
    powerOnline = state.power > 0.5;
    loadedFromSave = true;
    if (res.source !== 'primary' || res.migratedFrom) {
      bus.emit('saveRecovered', { source: res.source, migratedFrom: res.migratedFrom });
    }
    return true;
  }

  function isPowerOnline() {
    if (!state) return false;
    if (state.pauseDrain) { powerOnline = true; return true; }
    powerOnline = coreRules.updatePowerOnline(powerOnline, state.power, getMaxResources().power);
    return powerOnline && (state.powerShedLevel || 0) < 3;
  }

  function getRoomPowerContextNow(room) {
    const inRoom = getDwellersInRoom(room.id);
    const activeWorkers = inRoom.filter(d => !d.downed && !d.detained).length;
    let occupants = inRoom.filter(d => !d.downed).length;
    if (room.type === 'elevator' && Array.isArray(state?.dwellers)) {
      const riding = state.dwellers.some(d => d.status === 'vault' && !d.downed && d.travelState && (d.travelState.phase === 'elevWait' || d.travelState.phase === 'elevMove') && Math.round(d.worldRow ?? room.row) === room.row);
      if (riding) occupants = Math.max(1, occupants);
    }
    const prisoners = room.type === 'prison'
      ? (state?.dwellers || []).filter(d => d.detained && d.roomId === room.id).length
      : 0;
    const maxR = getMaxResources();
    const powerFull = Boolean(state && state.power >= maxR.power - 0.1);
    const powerZero = Boolean(state && !state.pauseDrain && state.power <= 0.1);
    const waterFull = Boolean(state && state.water >= maxR.water - 0.1);
    const waterZero = Boolean(state && !state.pauseDrain && state.water <= 0.1);
    const mat = state ? coreRules.ensureMaterials(state) : null;
    const maxMat = state ? coreRules.getMaxMaterials(state) : null;
    const rawFoodFull = Boolean(mat && maxMat && mat.rawFood >= maxMat.rawFood - 0.01);
    const computeFull = Boolean(mat && maxMat && mat.computeUnit >= maxMat.computeUnit - 0.01);
    let craftCanRun;
    if (room.type === 'workshop') {
      const recipe = WORKSHOP_RECIPES.find(x => x.id === (room.craftRecipeId || 'ammo9mm'));
      const levelOk = Boolean(recipe && (room.level || 1) >= recipe.minLevel && (!recipe.minCells || (room.width || 1) >= recipe.minCells));
      craftCanRun = Boolean(room.craftActive || (recipe && levelOk && canAffordWorkshopRecipe(recipe)));
    }
    let activeDispatch = false;
    if (room.type === 'emergency' && Array.isArray(state?.dwellers)) {
      const hasHomeResponder = state.dwellers.some(d => d.status === 'vault' && d.homeRoomId === room.id && !d.downed && !d.detained);
      const travelingOut = state.dwellers.some(d => d.status === 'vault' && d.homeRoomId === room.id && (d.travelState?.reason === 'emergency' || d.travelState?.reason === 'patrol'));
      activeDispatch = travelingOut || (hasHomeResponder && state.rooms.some(x => x.incident));
    } else if (room.type === 'repair' && Array.isArray(state?.dwellers)) {
      const hasHomeRepairer = state.dwellers.some(d => d.status === 'vault' && d.homeRoomId === room.id && !d.downed && !d.detained);
      const travelingOut = state.dwellers.some(d => d.status === 'vault' && d.homeRoomId === room.id && d.travelState?.reason === 'repair');
      activeDispatch = travelingOut || (hasHomeRepairer && state.rooms.some(x => (x.damaged || x.aged) && !x.incident));
    }
    return {
      activeWorkers,
      occupants,
      prisoners,
      powerFull,
      powerZero,
      waterFull,
      waterZero,
      rawFoodFull,
      computeFull,
      craftCanRun,
      activeDispatch,
    };
  }

  function getRoomPowerStatusNow(room) {
    if (!room) return 'autoOff';
    if (room.manualOff) return 'manualOff';
    const shedLv = (state && !state.pauseDrain) ? (state.powerShedLevel || 0) : 0;
    if (!coreRules.isRoomPowered(room, shedLv)) return 'shed';
    const ctx = getRoomPowerContextNow(room);
    if (coreRules.isRoomAutoCutOff(room, ctx.activeWorkers, ctx)) return 'autoOff';
    return 'on';
  }

  function isRoomPoweredNow(room) {
    return getRoomPowerStatusNow(room) === 'on';
  }

  function isRoomGridPoweredNow(room) {
    if (!room || room.manualOff) return false;
    if (state && state.pauseDrain) return true;
    return coreRules.isRoomPowered(room, (state && state.powerShedLevel) || 0);
  }

  function runOfflineProgressIfNeeded() {
    if (!loadedFromSave || !state || !state.lastSaveTime) return null;
    const report = coreRules.resolveOfflineProgress(state, Date.now());
    powerOnline = state.power > 0.5;
    saveGameNow(false);
    if (!report) return null;
    pendingOfflineReport = report;
    return report;
  }

  window.addEventListener('pagehide', () => { if (state && started) saveGameNow(false); });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && state && started) saveGameNow(false);
  });

  // ==================== DERIVED ====================
  function getMaxResources() {
    let power = 60, food = 50, water = 50, pop = 4, stim = 6, radaway = 6;
    for (const r of state.rooms) {
      const cfg = ROOM_TYPES[r.type];
      if (!cfg) continue;
      if (r.type === 'power')    power += 60 * r.width * (1 + 0.28 * (r.level - 1));
      if (r.type === 'diner')    food  += 50 * r.width * (1 + 0.28 * (r.level - 1));
      if (r.type === 'water')    water += 50 * r.width * (1 + 0.28 * (r.level - 1));
      if (r.type === 'quarters') pop   += cfg.popBonus * r.width * (r.level === 1 ? 1 : r.level === 2 ? 1.5 : 2);
      if (r.type === 'medbay')   stim  += 4 * r.width;
      if (r.type === 'science')  radaway += 4 * r.width;
      if (r.type === 'storage') {
        power += cfg.capBonus * r.width;
        food  += cfg.capBonus * r.width;
        water += cfg.capBonus * r.width;
      }
    }
    return { power:Math.round(power), food:Math.round(food), water:Math.round(water), pop:Math.round(pop), stim:Math.round(stim), radaway:Math.round(radaway) };
  }

  function computeCaps() {
    const m = getMaxResources();
    state.power = clamp(state.power, 0, m.power);
    state.food  = clamp(state.food,  0, m.food);
    state.water = clamp(state.water, 0, m.water);
    state.stim  = clamp(state.stim,  0, m.stim);
    state.radaway = clamp(state.radaway || 0, 0, m.radaway);
    return m;
  }

  const getRoomById = id => state.rooms.find(r => r.id === id) || null;
  const getRoomAt = (row, col) => state.rooms.find(r => r.row === row && col >= r.col && col < r.col + r.width) || null;
  const getDwellersInRoom = roomId => state.dwellers.filter(d => d.status === 'vault' && !d.travelState && d.roomId === roomId);
  const getReservedWorkersInRoom = roomId => state.dwellers.filter(d => d.status === 'vault' && !d.medbayPatient && ((d.homeRoomId ?? d.roomId) === roomId || (d.pendingRoomId === roomId) || (d.travelTargetRoomId === roomId)));
  const getRoomMaxWorkers = room => coreRules.getRoomWorkerCapacity(room);
  const getRoomMaxOccupants = (room, role = 'any') => coreRules.getRoomOccupantCapacity(room, role);
  const countRoomOccupantsLive = (room, role = 'any', excludeId = null) => coreRules.countRoomOccupants(room, state.dwellers, role, excludeId);
  const canDwellerOccupyRoom = (d, room, role = 'any') => {
    if (!room) return false;
    const cap = getRoomMaxOccupants(room, role);
    if (cap <= 0) return false;
    return countRoomOccupantsLive(room, role, d?.id ?? null) < cap;
  };

  function getRoomYield(room) {
    return coreRules.getRoomYield(room, state.dwellers);
  }

  function getRoomRate(room) {
    const cfg = ROOM_TYPES[room.type];
    if (!cfg || !cfg.baseTime) return 0;
    const workers = getDwellersInRoom(room.id).filter(w => !w.downed && !w.detained);
    const isAutoStream = isStreamRoomType(room.type);
    if (!workers.length && !isAutoStream) return 0;
    const routineMult = workers.length
      ? workers.reduce((s, d) => {
          const cleanAdd = (d.cleanTimer || 0) > 0 ? EXPANSION_CONFIG.bathCleanEfficiencyBonus : 0;
          return s + computeRoutineEfficiencyMult(d.fedTimer, d.restedTimer) + cleanAdd;
        }, 0) / workers.length
      : 1;
    const m = getMaxResources();
    const waterLow = !state.pauseDrain && m.water > 0 && (state.water / m.water) < DW_CONSUMPTION.waterLowThreshold;
    const waterPenalty = (waterLow && (room.type === 'diner' || room.type === 'medbay' || room.type === 'science'))
      ? DW_CONSUMPTION.waterLowProdMult
      : 1;
    const dmgMult = coreRules.getRoomDamageEfficiencyMult(room);
    const agedMult = coreRules.getRoomAgingEfficiencyMult(room);
    const tempMult = coreRules.getVaultTempStatus(coreRules.ensureVaultTempState(state)).prodMult;
    // Match active-room workers (excludes traveling & detained dwellers)
    return coreRules.getRoomProductionRate(room, workers, { routineMult, extraMult: waterPenalty * dmgMult * agedMult * tempMult });
  }

  function getRoomProdPerHourLive(room) {
    const cfg = ROOM_TYPES[room.type];
    if (!cfg || !cfg.baseTime || !cfg.produces) return 0;
    if (!isRoomPoweredNow(room) || room.incident) return 0;
    const workers = getDwellersInRoom(room.id).filter(w => !w.downed && !w.detained);
    const isAutoStream = isStreamRoomType(room.type);
    if (!workers.length && !isAutoStream) return 0;
    const routineMult = workers.length
      ? workers.reduce((s, d) => {
          const cleanAdd = (d.cleanTimer || 0) > 0 ? EXPANSION_CONFIG.bathCleanEfficiencyBonus : 0;
          return s + computeRoutineEfficiencyMult(d.fedTimer, d.restedTimer) + cleanAdd;
        }, 0) / workers.length
      : 1;
    const m = getMaxResources();
    const waterLow = !state.pauseDrain && m.water > 0 && (state.water / m.water) < DW_CONSUMPTION.waterLowThreshold;
    const waterPenalty = (waterLow && (room.type === 'diner' || room.type === 'medbay' || room.type === 'science'))
      ? DW_CONSUMPTION.waterLowProdMult
      : 1;
    const dmgMult = coreRules.getRoomDamageEfficiencyMult(room);
    const agedMult = coreRules.getRoomAgingEfficiencyMult(room);
    const tempMult = coreRules.getVaultTempStatus(coreRules.ensureVaultTempState(state)).prodMult;
    let ph = coreRules.getRoomProdPerHour(room, workers, { routineMult, extraMult: waterPenalty * dmgMult * agedMult * tempMult });
    if (room.type === 'diner' && (coreRules.ensureMaterials(state).rawFood || 0) <= 0.01) {
      ph *= EXPANSION_CONFIG.dinerNoRawFoodMult;
    }
    return ph;
  }

  function getHardcoreHourlyFlows() {
    const m = getMaxResources();
    const drainPaused = Boolean(state.pauseDrain);
    const waterFull = state.water >= m.water - 0.1;
    const waterLow = !drainPaused && m.water > 0 && (state.water / m.water) < DW_CONSUMPTION.waterLowThreshold;
    let prodPower = 0, prodFood = 0, prodWater = 0;
    let drainPower = 0, drainFood = 0, drainWater = 0;

    for (const r of state.rooms) {
      const cfg = ROOM_TYPES[r.type];
      if (!cfg) continue;
      const pCtx = getRoomPowerContextNow(r);
      const pStatus = getRoomPowerStatusNow(r);
      const rPowered = pStatus === 'on';
      if (cfg.produces && !r.incident && rPowered) {
        const ph = getRoomProdPerHourLive(r);
        if (cfg.produces === 'power') prodPower += ph;
        else if (cfg.produces === 'food') prodFood += ph;
        else if (cfg.produces === 'water') prodWater += ph;
      }
      if (!drainPaused && rPowered) {
        drainPower += coreRules.getRoomPowerDrainPerHour(r, pCtx.activeWorkers, pCtx);
        if (!waterLow) {
          drainWater += coreRules.getRoomWaterDrainPerHour(r, pCtx.activeWorkers, rPowered, pCtx);
          if (r.type === 'bathhouse' && r.mode === 'open' && pCtx.occupants > 0 && (r.hygiene ?? 100) > 5) {
            drainWater += pCtx.occupants * EXPANSION_CONFIG.bathExtraWaterPerBatherPerHour;
          }
        }
      }
    }

    if (!drainPaused) {
      const dinerLv = coreRules.getMaxDinerLevel(state.rooms);
      for (const d of state.dwellers) {
        if (d.status !== 'vault') continue;
        const curRm = getRoomById(d.roomId);
        const homeRm = getRoomById(d.homeRoomId ?? d.roomId);
        drainWater += coreRules.getDwellerWaterDrainPerHour(d, curRm);
        // Expected daily meal water/food expressed as hourly average for display & ETA
        drainWater += (coreRules.getDwellerMealWater(dinerLv) * 2) / 24;
        drainFood += (coreRules.getDwellerMealFood(d, homeRm, dinerLv) * 2) / 24;
      }
      const wRatioNow = (m.water > 0) ? (state.water / m.water) : 1;
      const wBuf = coreRules.getHardcoreWaterBufferMult(state.day, wRatioNow, state.waterSavingMode);
      drainWater *= wBuf.mult;
    }

    return {
      prod: { power: prodPower, food: prodFood, water: prodWater },
      drain: { power: drainPower, food: drainFood, water: drainWater },
      net: { power: prodPower - drainPower, food: prodFood - drainFood, water: prodWater - drainWater },
      waterFull,
      waterLow,
      drainPaused,
    };
  }

  function getNetResourceRates() {
    const f = getHardcoreHourlyFlows();
    return f.net;
  }

  function getBuildCost(typeId) {
    const cfg = ROOM_TYPES[typeId];
    if (!cfg) return 9999;
    const count = state.rooms.filter(r => r.type === typeId).length;
    return Math.round(cfg.cost * (1 + Math.max(0, count - 1) * 0.2));
  }

  function canBuildAt(row, col, typeId) {
    if (row < 1 || row > ROWS || col < 0 || col >= COLS) return false;
    if (getRoomAt(row, col)) return false;
    const left = getRoomAt(row, col - 1), right = getRoomAt(row, col + 1);
    const up = getRoomAt(row - 1, col), down = getRoomAt(row + 1, col);
    if (typeId === 'elevator') return (up && up.type === 'elevator') || (down && down.type === 'elevator') || !!left || !!right;
    return !!left || !!right || (up && up.type === 'elevator') || (down && down.type === 'elevator');
  }

  function roomCenterWorld(room) {
    return {
      x: layout.x0 + (room.col + room.width * 0.5) * layout.cellW,
      y: room.row === 0 ? layout.groundY - layout.cellH * 0.42 : layout.groundY + (room.row - 0.5) * layout.cellH
    };
  }

  function mergeAdjacentRooms(row) {
    let changed = true;
    while (changed) {
      changed = false;
      const rowRooms = state.rooms.filter(r => r.row === row).sort((a, b) => a.col - b.col);
      for (let i = 0; i < rowRooms.length - 1; i++) {
        const a = rowRooms[i], b = rowRooms[i + 1];
        if (a.type === b.type && a.type !== 'elevator' && a.type !== 'door' &&
            a.col + a.width === b.col && a.width + b.width <= 3) {
          a.width += b.width;
          a.level = Math.max(a.level, b.level);
          a.ready = a.ready || b.ready;
          a.progress = Math.max(a.progress, b.progress);
          for (const d of state.dwellers) {
            if (d.roomId === b.id) d.roomId = a.id;
            if (d.pendingRoomId === b.id) d.pendingRoomId = a.id;
            if (d.travelState && d.travelState.targetRoomId === b.id) d.travelState.targetRoomId = a.id;
          }
          state.rooms = state.rooms.filter(r => r.id !== b.id);
          if (selectedRoomId === b.id) selectedRoomId = a.id;
          const c = roomCenterWorld(a);
          mergeShockwaves.push({ x:c.x, y:c.y, r:12, maxR:a.width * layout.cellW * 0.65, life:0 });
          addBurst(c.x, c.y, '#facc15', 22);
          toast(`✨ ${ROOM_TYPES[a.type].name}已合并为 ${a.width} 格超级房间！`, 'warn');
          cameraShake = 5;
          changed = true;
          break;
        }
      }
    }
  }

  // ==================== VFX ====================
  function addFloater(x, y, text, color = '#facc15') {
    floaters.push({ x, y, text, color, life: 0, maxLife: 1.25 });
  }
  function addBurst(x, y, color = '#4ade80', n = 12) {
    for (let i = 0; i < n; i++) {
      const ang = Math.random() * Math.PI * 2, spd = rand(35, 130);
      particles.push({ x, y, vx:Math.cos(ang)*spd, vy:Math.sin(ang)*spd - 25, color, life:0, maxLife:rand(0.32,0.75), size:rand(2.5,5) });
    }
  }
  function addTracer(x1, y1, x2, y2, color = '#fde047') {
    tracers.push({ x1, y1, x2, y2, color, life: 0, maxLife: 0.14 });
  }

  // ==================== ACTIONS ====================
  function collectRoom(room, opts = {}) {
    if (!room || !room.ready || isAutoBankRoomType(room.type)) return false;
    const isAuto = Boolean(opts && opts.auto);
    const cfg = ROOM_TYPES[room.type];
    const amt = getRoomYield(room);
    const maxR = computeCaps();
    const c = roomCenterWorld(room);
    if (cfg.produces === 'stim') { state.stim = Math.min(maxR.stim, state.stim + amt); addFloater(c.x, c.y - 16, `+${amt} 治疗针${isAuto ? ' (自动)' : ''}`, '#34d399'); }
    else if (cfg.produces === 'radaway') { state.radaway = Math.min(maxR.radaway, (state.radaway || 0) + amt); addFloater(c.x, c.y - 16, `+${amt} 消辐宁${isAuto ? ' (自动)' : ''}`, '#a3e635'); }

    const bonusCaps = randInt(5, 12) * room.width * room.level;
    state.caps += bonusCaps;
    addFloater(c.x + 20, c.y - 2, `+${bonusCaps} 瓶盖`, '#fde047');
    addBurst(c.x, c.y, cfg.color, isAuto ? 8 : 14);

    for (const d of getDwellersInRoom(room.id)) {
      d.xp += 20;
      if (d.xp >= d.level * 50) {
        d.xp = 0; d.level++; d.maxHp += 10; d.hp = d.maxHp;
        d.happy = Math.min(100, d.happy + 8);
        addFloater(c.x, c.y - 30, `升级 ${d.name} Lv.${d.level}`, '#4ade80');
      }
    }
    room.ready = false; room.progress = 0; room.readyElapsed = 0;
    if (!isAuto) sfx.collect();
    progressQuest('collect', 1);
    updateUI();
    return true;
  }

  function collectAll() {
    let n = 0;
    for (const r of state.rooms) if (r.ready && !isAutoBankRoomType(r.type) && collectRoom(r)) n++;
    if (n === 0) toast('当前没有可收集的资源哦');
    else toast(`一键收集了 ${n} 个房间`);
  }

  function tryBuildRoom(row, col, typeId) {
    if (!canBuildAt(row, col, typeId)) { sfx.error(); toast('需紧邻已有房间或电梯建造', 'warn'); return; }
    const cost = getBuildCost(typeId);
    if (state.caps < cost) { sfx.error(); toast(`瓶盖不足！需要 ${cost} 💰`, 'danger'); return; }
    state.caps -= cost;
    const room = { id:nextId++, type:typeId, row, col, width:1, level:1, progress:0, ready:false, incident:null, rushRisk:18, rushCool:0 };
    state.rooms.push(room);
    mergeAdjacentRooms(row);
    const placed = getRoomAt(row, col);
    const c = roomCenterWorld(placed);
    addBurst(c.x, c.y, '#facc15', 16);
    addFloater(c.x, c.y - 12, `-${cost} 💰`, '#fca5a5');
    sfx.build();
    const milestone = coreRules.checkStrataMilestone(state, row);
    if (milestone) {
      addBurst(c.x, c.y, '#38bdf8', 24);
      addFloater(c.x, c.y - 30, `🏆 ${milestone.label} +${milestone.caps}💰`, '#7dd3fc');
      toast(`解锁地层里程碑「${milestone.label}」！奖励 ${milestone.caps} 瓶盖 · 饭盒 +${milestone.lunchboxes} · 金属 +${milestone.scrapMetal}`, 'ok');
      sfx.upgrade();
    }
    computeCaps();
    progressQuest('build', 1);
    saveGame();
    renderBuildGrid();
    updateUI();
  }

  function upgradeRoom(room) {
    if (!room || room.level >= 3 || room.type === 'elevator') return;
    const cost = coreRules.getRoomUpgradeCost(room);
    if (!cost) return;
    if (state.caps < cost) { sfx.error(); toast(`升级需要 ${cost} 💰`, 'danger'); return; }
    state.caps -= cost;
    room.level++;
    const c = roomCenterWorld(room);
    mergeShockwaves.push({ x:c.x, y:c.y, r:10, maxR:room.width * layout.cellW * 0.55, life:0 });
    addBurst(c.x, c.y, '#facc15', 20);
    addFloater(c.x, c.y - 16, `Lv.${room.level}!`, '#facc15');
    sfx.upgrade();
    computeCaps();
    progressQuest('upgrade', 1);
    if (room.type === 'storage' && room.level >= 2) progressQuest('storage_lv2', 1);
    if (room.type === 'door') {
      if (room.level >= 3) toast('🛡️ 避难所大门升至 Lv.3！解锁双武器自动防护挂载！', 'ok');
      else toast('🛡️ 避难所大门升至 Lv.2！自动防卫系统满载功率提升', 'ok');
    }
    renderInspector();
    updateUI();
    saveGame();
  }

  function mountDoorWeapon(room, slotIdx, weaponId) {
    if (!room || room.type !== 'door' || !weaponId || weaponId === 'fist') return false;
    const maxSlots = coreRules.getDoorMaxWeaponSlots(room);
    if (slotIdx < 0 || slotIdx >= maxSlots) return false;
    const mounted = coreRules.getDoorMountedWeapons(room);
    const invIdx = (state.invWeapons || []).indexOf(weaponId);
    if (invIdx === -1) {
      sfx.error();
      toast('仓库中没有该武器库存', 'warn');
      return false;
    }
    state.invWeapons.splice(invIdx, 1);
    let replacedId = null;
    if (slotIdx < mounted.length) {
      replacedId = mounted[slotIdx];
      mounted[slotIdx] = weaponId;
    } else if (mounted.length < maxSlots) {
      mounted.push(weaponId);
    } else {
      state.invWeapons.push(weaponId);
      return false;
    }
    if (replacedId && replacedId !== 'fist') state.invWeapons.push(replacedId);
    room.doorWeapons = mounted;
    ensureCodex();
    sfx.click();
    const wp = getWeapon(weaponId);
    toast(`🛡️ 避难所大门已挂载 ${wp.icon}${wp.name}`, 'ok');
    renderInspector();
    updateUI();
    saveGame();
    return true;
  }

  function unmountDoorWeapon(room, slotIdx) {
    if (!room || room.type !== 'door') return false;
    const mounted = coreRules.getDoorMountedWeapons(room);
    if (slotIdx < 0 || slotIdx >= mounted.length) return false;
    const [removedId] = mounted.splice(slotIdx, 1);
    if (removedId && removedId !== 'fist') {
      if (!Array.isArray(state.invWeapons)) state.invWeapons = [];
      state.invWeapons.push(removedId);
    }
    room.doorWeapons = mounted;
    sfx.click();
    const wp = getWeapon(removedId);
    toast(`已卸下大门武器 ${wp.icon}${wp.name}，已退回仓库`);
    renderInspector();
    updateUI();
    saveGame();
    return true;
  }

  function triggerIncident(room, kind) {
    const day = Math.max(1, state.day || 1);
    let t = kind;
    if (!t) {
      // Weighted incident table scaling raid frequency gently with vault day
      const wRaider = Math.min(38, 18 + (day - 1) * 2.5);
      const wFire = 38;
      const wRoach = Math.max(24, 100 - wRaider - wFire);
      const roll = Math.random() * (wRaider + wFire + wRoach);
      t = roll < wRaider ? 'raider' : (roll < wRaider + wFire ? 'fire' : 'roach');
    }
    const targetRoom = t === 'raider' ? (state.rooms.find(r => r.type === 'door') || room) : room;
    if (targetRoom.incident) return;

    const vaultDs = state.dwellers.filter(d => d.status === 'vault');
    const avgAtk = vaultDs.length ? vaultDs.reduce((s, d) => s + getCombatStats(d).atk, 0) / vaultDs.length : 8;
    const scaleFactor = 1 + (day - 1) * 0.08 + Math.max(0, vaultDs.length - 6) * 0.04 + Math.max(0, avgAtk - 10) * 0.018;
    const elite = t === 'raider' && day >= 4 && Math.random() < 0.30;
    const zombieVariant = t === 'fire' ? undefined : coreRules.pickZombieVariant(t, elite, day, targetRoom.row || 1, nextId + day * 13);
    const vHpMult = zombieVariant ? (ZOMBIE_VARIANTS[zombieVariant]?.hpMult || 1.0) : 1.0;
    const baseHp = t === 'raider' ? (95 * (elite ? 1.55 : 1)) : (70 + targetRoom.width * 25 + targetRoom.level * 15);
    const maxHp = Math.round(baseHp * scaleFactor * vHpMult);
    const fcNow = coreRules.ensureForecourtState(state);
    const escortEvent = Boolean(t === 'raider' && targetRoom.type === 'door' && fcNow.caravanDocked && fcNow.caravanStaySec > 0);

    targetRoom.incident = {
      type: t,
      elite,
      zombieVariant,
      escortEvent,
      hp: maxHp,
      maxHp,
      shotT: 0.4
    };
    if (t === 'raider') doorOpenAnim = 1;
    cameraShake = elite ? 12 : 9;
    sfx.alarm();
    const vLabel = zombieVariant ? ZOMBIE_VARIANTS[zombieVariant]?.label || '' : '';
    const label = t === 'fire' ? '🔥 火灾' : (t === 'roach' ? `🪳 辐射蟑螂${vLabel ? `·${vLabel}` : ''}` : (elite ? '☠️ 阿尔法头目突袭' : `🔫 废土突袭${vLabel ? `·${vLabel}` : ''}`));
    bus.emit('incidentStarted', { roomId: targetRoom.id, type: t, elite });
    if (escortEvent) {
      toast('🛡️ 商队遭遇袭击！守住防线赢取护卫赏金与限时 8 折！', 'danger');
    } else {
      toast(`警报！${ROOM_TYPES[targetRoom.type].name}发生${label}（HP ${maxHp}）！`, 'danger');
    }
  }

  function rushRoom(room) {
    const cfg = ROOM_TYPES[room.type];
    if (!cfg || !cfg.produces) return;
    if (isStreamRoomType(room.type)) {
      toast('发电厂与净水站为全自动实时运行，不支持极速生产', 'info');
      return;
    }
    if (room.incident) { toast('正在处理危机，无法极速生产', 'danger'); return; }
    if (!isRoomPoweredNow(room)) { toast('房间已断电或拉闸，无法极速生产', 'warn'); return; }
    if (getDwellersInRoom(room.id).length === 0) { sfx.error(); toast('请先指派至少 1 名居民', 'warn'); return; }
    if (Math.random() * 100 < room.rushRisk) {
      triggerIncident(room, Math.random() < 0.5 ? 'fire' : 'roach');
      room.rushRisk = Math.min(85, room.rushRisk + 12);
    } else {
      const c = roomCenterWorld(room);
      if (room.type === 'diner') {
        const amt = getRoomYield(room);
        const maxR = computeCaps();
        state.food = Math.min(maxR.food, state.food + amt);
        room.progress = 0;
        room.ready = false;
        addFloater(c.x, c.y - 16, `+${amt} 食物`, '#fb923c');
        addBurst(c.x, c.y, cfg.color, 14);
        progressQuest('collect', 1);
      } else {
        room.ready = true;
        collectRoom(room);
      }
      const bonus = 18 * room.width * room.level;
      state.caps += bonus;
      addFloater(c.x, c.y - 34, `极速成功 +${bonus} 瓶盖`, '#4ade80');
      sfx.upgrade();
      room.rushRisk = Math.min(85, room.rushRisk + 10);
      room.rushCool = 22;
      progressQuest('rush', 1);
    }
    renderInspector();
    updateUI();
  }

  function callCaravanSupply(kind) {
    if (!state) return;
    if ((state.caravanCooldownSec || 0) > 0) {
      sfx.error();
      toast('商队仍在路上，请等待冷却结束', 'warn');
      return;
    }
    if (state.caps < CARAVAN_COST_CAPS) {
      sfx.error();
      toast(`瓶盖不足！需要 ${CARAVAN_COST_CAPS} 瓶盖`, 'danger');
      return;
    }
    const maxR = getMaxResources();
    state.caps -= CARAVAN_COST_CAPS;
    state.caravanCooldownSec = CARAVAN_COOLDOWN_SEC;
    if (kind === 'food') {
      const prev = state.food;
      state.food = Math.min(maxR.food, state.food + CARAVAN_SUPPLY_AMOUNT);
      toast(`商队空投已抵达：食物 +${Math.round(state.food - prev)}`, 'ok');
    } else {
      const prev = state.water;
      state.water = Math.min(maxR.water, state.water + CARAVAN_SUPPLY_AMOUNT);
      toast(`商队空投已抵达：水源 +${Math.round(state.water - prev)}`, 'ok');
    }
    sfx.upgrade();
    triggerVaultHelicopter('caravan');
    progressQuest('caravan', 1);
    renderInspector();
    updateUI();
    saveGame();
  }

  // ==================== EXPANSION PHASE 1+2 HELPERS ====================
  let radioComputeBoost = false;

  function makeGachaLegendDweller(name) {
    const isEllen = name === '艾莲';
    const isSeele = name === '希儿';
    const isDarkSeele = name === '黑希儿';
    const isYuuka = name === '优香';
    const uniqueLook = isEllen ? 'ellen' : isDarkSeele ? 'dark_seele' : isSeele ? 'seele' : isYuuka ? 'yuuka' : undefined;
    const weapon = isEllen ? 'ellen_shears' : isDarkSeele ? 'dark_seele_claw' : isSeele ? 'seele_scythe' : 'laser';
    const outfit = isEllen || isSeele || isDarkSeele || isYuuka ? 'ranger' : 'power';
    const gender = (isEllen || isSeele || isDarkSeele || isYuuka || name.includes('艾琳') || name.includes('诺拉')) ? 'F' : 'M';
    return makeDweller({
      name,
      gender,
      status: 'door',
      roomId: null,
      legend: true,
      level: 3,
      uniqueLook,
      seeleForm: isSeele ? '01' : undefined,
      weapon,
      outfit,
      special: { S: 7, P: 6, E: 7, C: 6, I: 7, A: 6, L: 7 },
    });
  }

  function performRadioGachaPull(room, count, useComputeBoost) {
    if (!state || !room || room.type !== 'radio') return;
    if (!state.radioGacha) state.radioGacha = coreRules.createDefaultRadioGacha();
    const g = state.radioGacha;
    const mat = coreRules.ensureMaterials(state);

    if (room.manualOff || !isRoomPoweredNow(room)) {
      sfx.error();
      toast('无线电室未通电或已限电断开，无法发射信号', 'danger');
      return;
    }
    const workers = getDwellersInRoom(room.id).filter(d => !d.downed && !d.detained);
    if (!workers.length) {
      sfx.error();
      toast('至少需要 1 名可用居民在无线电室值守才能抽卡', 'warn');
      return;
    }
    if ((g.cooldownSec || 0) > 0) {
      sfx.error();
      toast(`发信机散热中，还需 ${Math.ceil(g.cooldownSec)}s`, 'warn');
      return;
    }
    const cost = count >= 5 ? RADIO_GACHA_CONFIG.multiCost : RADIO_GACHA_CONFIG.singleCost;
    if (state.caps < cost) {
      sfx.error();
      toast(`瓶盖不足！需要 ${cost} 瓶盖`, 'danger');
      return;
    }
    const boostPerPull = RADIO_GACHA_CONFIG.computeBoostCost;
    const canBoost = Boolean(useComputeBoost && mat.computeUnit >= boostPerPull);
    if (useComputeBoost && !canBoost) {
      toast('算力数据单元不足，已按常规信号广播', 'warn');
    }

    state.caps -= cost;
    const odds = coreRules.computeRadioGachaOdds(room, workers, canBoost);
    g.cooldownSec = odds.cooldownSec;
    const clk = dayTimeToClock(state.dayTime || 0, DAY_DURATION_SEC);
    const results = [];
    let gotAnySuccess = false;
    let gotLegend = false;

    for (let i = 0; i < count; i++) {
      let usedBoost = false;
      if (canBoost && mat.computeUnit >= boostPerPull) {
        mat.computeUnit -= boostPerPull;
        usedBoost = true;
      }
      const pullOdds = usedBoost ? coreRules.computeRadioGachaOdds(room, workers, true) : coreRules.computeRadioGachaOdds(room, workers, false);
      const outcome = coreRules.rollRadioGachaOutcome(pullOdds, g);
      let dwellerName = undefined;

      if (outcome === 'common') {
        const d = makeDweller({ status: 'door', roomId: null, level: 1 });
        state.dwellers.push(d);
        dwellerName = d.name;
        gotAnySuccess = true;
        results.push(`普通:${d.name}`);
      } else if (outcome === 'rare') {
        const rareW = pick(WEAPONS.filter(w => w.rarity === 'rare'));
        const rareO = pick(OUTFITS.filter(o => o.rarity === 'rare'));
        const d = makeDweller({
          status: 'door', roomId: null, level: 2,
          weapon: rareW ? rareW.id : 'shotgun',
          outfit: rareO ? rareO.id : 'eng',
          special: { S: randInt(2, 5), P: randInt(2, 5), E: randInt(2, 5), C: randInt(2, 5), I: randInt(2, 5), A: randInt(2, 5), L: randInt(2, 5) },
        });
        state.dwellers.push(d);
        dwellerName = d.name;
        gotAnySuccess = true;
        results.push(`稀有:${d.name}`);
      } else if (outcome === 'legend') {
        const existingNames = new Set(state.dwellers.map(x => x.name));
        const unowned = LEGEND_NAMES.filter(n => !existingNames.has(n));
        const pickedName = pick(unowned.length ? unowned : LEGEND_NAMES);
        const hero = makeGachaLegendDweller(pickedName);
        state.dwellers.push(hero);
        dwellerName = hero.name;
        gotAnySuccess = true;
        gotLegend = true;
        results.push(`传说:${hero.name}`);
      } else {
        results.push('无人回应');
      }

      g.history.unshift({
        day: state.day || 1,
        timeText: clk.text,
        outcome,
        dwellerName,
        capsSpent: i === 0 ? cost : 0,
        usedComputeBoost: usedBoost,
      });
    }
    if (g.history.length > 20) g.history.length = 20;

    if (typeof ensureCodex === 'function') ensureCodex();
    if (gotLegend) {
      sfx.boxOpen();
      cameraShake = 5;
      triggerVaultHelicopter('visitor');
      toast(`金色信号！传说幸存者已抵达门口：${results.join(' / ')}`, 'warn');
    } else if (gotAnySuccess) {
      sfx.upgrade();
      triggerVaultHelicopter('visitor');
      toast(`电波收到回应（已前往门口等候）：${results.join(' / ')}`, 'ok');
    } else {
      sfx.error();
      toast(`频段寂静，未收到回应（连续失败 ${g.failStreak}/${RADIO_GACHA_CONFIG.failStreakPity}）`, 'warn');
    }
    renderInspector();
    updateUI();
    saveGame();
  }

  function eatRawFoodEmergency() {
    const mat = coreRules.ensureMaterials(state);
    if (mat.rawFood < 1) {
      sfx.error();
      toast('没有可用的初级食材！请先等待菜园产出。', 'warn');
      return;
    }
    const maxR = getMaxResources();
    mat.rawFood -= 1;
    const prev = state.food;
    state.food = Math.min(maxR.food, state.food + EXPANSION_CONFIG.rawFoodDirectEatFood);
    for (const d of state.dwellers) {
      if (d.status === 'vault' && !d.detained) {
        d.happy = Math.max(0, d.happy - EXPANSION_CONFIG.rawFoodDirectEatHappyPenalty);
      }
    }
    sfx.click();
    toast(`应急生食：-1 食材 → +${Math.round(state.food - prev)} 食物（在场心情 -${EXPANSION_CONFIG.rawFoodDirectEatHappyPenalty}）`, 'warn');
    renderInspector();
    updateUI();
    saveGame();
  }

  let noAmmoWarnCooldown = 0;

  function canAffordWorkshopRecipe(recipe) {
    if (!recipe) return false;
    const mat = coreRules.ensureMaterials(state);
    const c = recipe.cost || {};
    if (c.scrapMetal && mat.scrapMetal < c.scrapMetal) return false;
    if (c.recycledPlastic && mat.recycledPlastic < c.recycledPlastic) return false;
    if (c.computeUnit && mat.computeUnit < c.computeUnit) return false;
    if (c.caps && state.caps < c.caps) return false;
    if (c.btc && (state.btc || 0) < c.btc) return false;
    return true;
  }

  function deductWorkshopRecipe(recipe) {
    const mat = coreRules.ensureMaterials(state);
    const c = recipe.cost || {};
    if (c.scrapMetal) mat.scrapMetal = Math.max(0, mat.scrapMetal - c.scrapMetal);
    if (c.recycledPlastic) mat.recycledPlastic = Math.max(0, mat.recycledPlastic - c.recycledPlastic);
    if (c.computeUnit) mat.computeUnit = Math.max(0, mat.computeUnit - c.computeUnit);
    if (c.caps) state.caps = Math.max(0, state.caps - c.caps);
    if (c.btc) {
      const rem = Number(state.btc || 0) - c.btc;
      state.btc = rem < 1e-10 ? 0 : rem;
    }
  }

  function startWorkshopCraft(room, recipeId) {
    const recipe = WORKSHOP_RECIPES.find(x => x.id === recipeId);
    if (!recipe) return;
    if ((room.level || 1) < recipe.minLevel || (recipe.minCells && (room.width || 1) < recipe.minCells)) {
      sfx.error();
      toast(`需要车间 Lv.${recipe.minLevel}${recipe.minCells ? ` · ${recipe.minCells} 格` : ''}`, 'warn');
      return;
    }
    room.craftRecipeId = recipe.id;
    room.craftProgress = 0;
    room.craftActive = false;
    const mat = coreRules.ensureMaterials(state);
    const activeW = getDwellersInRoom(room.id).filter(x => !x.detained && !x.downed).length;
    const rPowered = isRoomGridPoweredNow(room);
    if (rPowered && activeW > 0 && canAffordWorkshopRecipe(recipe)) {
      deductWorkshopRecipe(recipe);
      room.craftActive = true;
      sfx.click();
      toast(`开始制造：${recipe.name}`, 'ok');
    } else {
      const info = coreRules.getWorkshopMissingCostInfo(recipe, {
        roomLevel: room.level || 1,
        roomWidth: room.width || 1,
        powered: rPowered,
        workerCount: activeW,
        materials: mat,
        caps: state.caps,
        btc: state.btc || 0,
      });
      sfx.error();
      toast(`已选中 ${recipe.name}：${info.shortText}`, 'warn');
    }
    renderInspector();
    updateUI();
    saveGame();
  }

  function clearRecyclingJam(room) {
    if (!room || room.type !== 'recycling') return;
    room.mode = 'auto';
    room.jamTimer = 0;
    sfx.collect();
    toast('已疏通回收站卡料，生产线恢复运转！', 'ok');
    renderInspector();
    updateUI();
    saveGame();
  }

  function disassembleGear(kind, itemId) {
    const inv = kind === 'weapon' ? state.invWeapons : state.invOutfits;
    if (!Array.isArray(inv)) return;
    const idx = inv.indexOf(itemId);
    if (idx < 0) return;
    inv.splice(idx, 1);
    const y = coreRules.getScrapYieldForGear(kind, itemId);
    const mat = coreRules.ensureMaterials(state);
    const maxM = coreRules.getMaxMaterials(state);
    mat.scrapMetal = Math.min(maxM.scrapMetal, mat.scrapMetal + y.scrapMetal);
    mat.recycledPlastic = Math.min(maxM.recycledPlastic, mat.recycledPlastic + y.recycledPlastic);
    state.caps += y.caps;
    sfx.collect();
    const label = kind === 'weapon' ? getWeapon(itemId).name : getOutfit(itemId).name;
    toast(`拆解「${label}」：+${y.scrapMetal}金属锭 +${y.recycledPlastic}塑料颗粒 +${y.caps}瓶盖`, 'ok');
    renderInspector();
    updateUI();
    saveGame();
  }

  function exchangeBtcToCaps(btcAmount) {
    const cur = Number(state.btc || 0);
    if (cur < btcAmount) {
      sfx.error();
      toast('BTC 余额不足！', 'warn');
      return;
    }
    const rate = state.btcRate || coreRules.getBtcExchangeRate(state.day || 1);
    const capsGain = Math.round((btcAmount / 0.001) * rate);
    const rem = cur - btcAmount;
    state.btc = rem < 1e-10 ? 0 : rem;
    state.caps += capsGain;
    sfx.collect();
    toast(`BTC 兑换成功：-${btcAmount.toFixed(4)} BTC → +${capsGain} 瓶盖`, 'ok');
    if (activeResPopover === 'materials') renderResPopover('materials');
    renderInspector();
    updateUI();
    saveGame();
  }

  function buyBtcShopItem(itemId) {
    const item = PHASE3_CONFIG.btcShopItems.find(x => x.id === itemId);
    if (!item) return;
    const cur = Number(state.btc || 0);
    if (cur < item.costBtc) {
      sfx.error();
      toast(`需要 ${item.costBtc.toFixed(4)} BTC`, 'warn');
      return;
    }
    const rem = cur - item.costBtc;
    state.btc = rem < 1e-10 ? 0 : rem;
    const mat = coreRules.ensureMaterials(state);
    const maxM = coreRules.getMaxMaterials(state);
    if (item.id === 'lunchbox') {
      state.lunchboxes = (state.lunchboxes || 0) + 1;
    } else if (item.id === 'compute_pack') {
      mat.computeUnit = Math.min(maxM.computeUnit, mat.computeUnit + 4);
    } else if (item.id === 'ammo_bundle') {
      mat.ammo9mm = Math.min(maxM.ammo9mm, mat.ammo9mm + 24);
      mat.ammo556 = Math.min(maxM.ammo556, mat.ammo556 + 16);
    } else if (item.id === 'plasma_bp') {
      state.invWeapons.push('plasma');
    } else if (item.id === 'power_armor') {
      state.invOutfits.push('power');
    }
    backfillCodex(state);
    sfx.upgrade();
    toast(`黑市兑换成功：${item.name}`, 'ok');
    if (activeResPopover === 'materials') renderResPopover('materials');
    renderInspector();
    updateUI();
    saveGame();
  }

  function detainDwellerInPrison(dweller, reason = '禁闭隔离') {
    if (!dweller || dweller.status !== 'vault') return false;
    const prisons = state.rooms.filter(r => r.type === 'prison');
    if (!prisons.length) {
      sfx.error();
      toast('避难所尚未建造监狱/禁闭室！', 'warn');
      return false;
    }
    if (!state.prisonState) state.prisonState = {};
    const targetPrison = prisons.find(p => state.dwellers.filter(x => x.detained && x.roomId === p.id).length < (p.width || 1)) || prisons[0];
    if (state.dwellers.filter(x => x.detained && x.roomId === targetPrison.id).length >= (targetPrison.width || 1)) {
      sfx.error();
      toast('所有牢房已满，请扩建或释放其他囚犯！', 'warn');
      return false;
    }
    dweller.detained = true;
    dweller.roomId = targetPrison.id;
    dweller.travelState = null;
    dweller.pendingRoomId = null;
    dweller.sleeping = false;
    dweller.mealPending = false;
    dweller.say = '被关禁闭了…';
    dweller.sayTimer = 3.0;
    state.prisonState[String(dweller.id)] = {
      dwellerId: dweller.id,
      prisonRoomId: targetPrison.id,
      detainedAtDay: state.day || 1,
      reason,
      lockdown: targetPrison.mode === 'lockdown',
    };
    sfx.tone(180, 0.18, 'square', 0.08, -60);
    toast(`${dweller.name} 已被关押至 ${ROOM_TYPES.prison.name}（完全豁免日程表）`, 'warn');
    updateUI();
    saveGame();
    return true;
  }

  function releaseDwellerFromPrison(dweller) {
    if (!dweller) return;
    dweller.detained = false;
    if (state.prisonState) delete state.prisonState[String(dweller.id)];
    const fallback = getRoomById(dweller.homeRoomId) || state.rooms.find(r => r.type === 'quarters') || state.rooms.find(r => r.type === 'power');
    if (fallback && fallback.type !== 'prison') dweller.roomId = fallback.id;
    dweller.say = '终于出来了！';
    dweller.sayTimer = 2.8;
    sfx.click();
    toast(`${dweller.name} 已解除禁闭，恢复正常作息`, 'ok');
    updateUI();
    saveGame();
  }

  function interrogatePrisoner(prisonRoom) {
    if (!prisonRoom || prisonRoom.type !== 'prison' || (prisonRoom.width || 1) < 3) return;
    const prisoners = state.dwellers.filter(d => d.detained && d.roomId === prisonRoom.id);
    if (!prisoners.length) {
      sfx.error();
      toast('当前牢房内没有可审讯的被关押人员', 'warn');
      return;
    }
    const target = pick(prisoners);
    target.happy = Math.max(0, target.happy - 10);
    if (Math.random() < 0.72) {
      const bonus = randInt(40, 90);
      state.caps += bonus;
      sfx.collect();
      toast(`审讯 ${target.name} 成功！挖出隐藏物资线索，获 +${bonus} 瓶盖`, 'ok');
    } else {
      sfx.error();
      toast(`审讯 ${target.name} 未获有用情报（心情 -10）`, 'warn');
    }
    renderInspector();
    updateUI();
    saveGame();
  }

  function destroyRoom(room) {
    if (!room || room.type === 'door') return;
    if (room.type === 'elevator' && state.rooms.some(r => r.row === room.row && r.id !== room.id)) {
      toast('该楼层仍有其他房间，无法拆除电梯', 'warn'); return;
    }
    const refund = Math.round(ROOM_TYPES[room.type].cost * room.width * 0.4);
    state.caps += refund;
    const fb = state.rooms.find(r => r.type === 'quarters' && r.id !== room.id) || state.rooms.find(r => r.type === 'power' && r.id !== room.id);
    for (const d of state.dwellers) {
      if (d.roomId === room.id) d.roomId = fb ? fb.id : null;
      if (d.pendingRoomId === room.id) {
        d.pendingRoomId = null;
        d.travelState = null;
        d.worldRow = null;
      }
      if (d.travelState && d.travelState.targetRoomId === room.id) {
        d.travelState = null;
        d.pendingRoomId = null;
        d.worldRow = null;
      }
    }
    state.rooms = state.rooms.filter(r => r.id !== room.id);
    selectedRoomId = null; closeInspector();
    toast(`已拆除房间，返还 ${refund} 💰`);
    sfx.click(); computeCaps(); updateUI(); saveGame();
  }

  function startDwellerTravel(d, targetRoomId, reason = 'manual') {
    const targetRoom = getRoomById(targetRoomId);
    if (!d || !targetRoom) {
      if (d) {
        d.roomId = targetRoomId || null;
        if (reason === 'manual') d.homeRoomId = targetRoomId || null;
        d.pendingRoomId = null;
        d.travelState = null;
        d.roaming = false;
        d.roamTargetX = null;
        d.worldRow = null;
        d.sleeping = false;
      }
      return;
    }
    if (reason === 'manual') {
      d.homeRoomId = targetRoom.id;
      d.sleeping = false;
    }
    // Determine starting room from current world coordinate if possible (for mid-walk reassignments)
    let fromRoom = null;
    if (typeof d.x === 'number' && layout && layout.cellW > 0) {
      const colFloat = Math.floor((d.x - layout.x0) / layout.cellW);
      const curRow = typeof d.worldRow === 'number'
        ? Math.round(d.worldRow)
        : (getRoomById(d.roomId)?.row ?? targetRoom.row);
      fromRoom = findRoomAtCell(state.rooms, curRow, colFloat);
    }
    if (!fromRoom) fromRoom = getRoomById(d.roomId);

    d.status = 'vault';
    d.roaming = false;
    d.roamTargetX = null;
    d.sleeping = false;

    // Keep mid-ride elevator passengers inside the elevator when retargeted along the same shaft
    if (d.travelState && d.travelState.phase === 'inElev' && Number.isFinite(d.x)) {
      const eCol = d.travelState.elevatorCol;
      const toSpan = findSameRowWalkableSpan(state.rooms, targetRoom.row, targetRoom.col);
      const hasElevAtTarget = eCol != null
        && eCol >= toSpan.minCol
        && eCol < toSpan.maxCol
        && state.rooms.some(r => r.type === 'elevator' && r.col === eCol && r.row === targetRoom.row);
      if (hasElevAtTarget) {
        if (reason === 'manual') d.pendingRoomId = targetRoom.id;
        d.travelState.targetRoomId = targetRoom.id;
        d.travelState.toRow = targetRoom.row;
        d.travelState.reason = reason;
        d.travelTargetRoomId = targetRoom.id;
        return;
      }
    }

    const plan = planRouteBetweenRooms(state.rooms, fromRoom, targetRoom);
    if (plan.kind === 'teleport' || !fromRoom || !Number.isFinite(d.x)) {
      d.roomId = targetRoom.id;
      d.pendingRoomId = reason === 'manual' ? null : d.pendingRoomId;
      d.travelState = null;
      d.travelTargetRoomId = null;
      d.worldRow = null;
      const c = roomCenterWorld(targetRoom);
      d.x = c.x;
      d.targetX = c.x;
      d.y = c.y;
      d.isMoving = false;
      if (reason === 'schedule' && d.scheduleActivity === 'sleep') d.sleeping = true;
      return;
    }
    // Already inside the destination room and not crossing rooms
    if (fromRoom.id === targetRoom.id && !d.travelState) {
      d.roomId = targetRoom.id;
      if (reason === 'manual') d.pendingRoomId = null;
      d.travelState = null;
      d.travelTargetRoomId = null;
      d.worldRow = null;
      if (reason === 'schedule' && d.scheduleActivity === 'sleep') d.sleeping = true;
      return;
    }
    if (reason === 'manual') d.pendingRoomId = targetRoom.id;
    d.travelTargetRoomId = targetRoom.id;
    d.worldRow = fromRoom.row;
    if (plan.kind === 'same-floor') {
      d.travelState = { targetRoomId: targetRoom.id, phase: 'toTarget', reason };
    } else {
      d.travelState = {
        targetRoomId: targetRoom.id,
        elevatorCol: plan.elevatorCol,
        fromRow: fromRoom.row,
        toRow: targetRoom.row,
        phase: 'toElev',
        reason,
      };
    }
  }

  function assignDwellerToRoom(dwellerId, roomId) {
    const d = state.dwellers.find(x => x.id === dwellerId);
    const room = getRoomById(roomId);
    if (!d || !room) return;
    if (room.type === 'elevator') { toast('不能指派到电梯井', 'warn'); return; }
    if (room.type === 'door') {
      // Allow moving to vault door to guard against raiders!
      d.medbayPatient = false; d.medbayWaiting = false;
      startDwellerTravel(d, room.id, 'manual');
      toast(`${d.name} 正在前往避难所大门执勤警戒！`);
      selectedDwellerId = null; draggingDwellerId = null; sfx.click(); updateUI(); saveGame(); return;
    }
    d.medbayPatient = false; d.medbayWaiting = false; d.medbayReturnRoomId = null;
    const curAssigned = d.pendingRoomId ?? d.homeRoomId ?? d.roomId;
    if (curAssigned === room.id && d.roomId === room.id && !d.travelState) {
      selectedDwellerId = null; draggingDwellerId = null; return;
    }
    const workers = getReservedWorkersInRoom(room.id).filter(w => w.id !== d.id);
    const maxW = getRoomMaxWorkers(room);
    if (curAssigned !== room.id && workers.length >= maxW) {
      const oldRoomId = curAssigned;
      const swapped = workers[0];
      swapped.homeRoomId = oldRoomId;
      d.homeRoomId = room.id;
      startDwellerTravel(swapped, oldRoomId, 'manual');
      startDwellerTravel(d, room.id, 'manual');
      toast(`${d.name} 正与 ${swapped.name} 互换岗位`);
    } else {
      d.homeRoomId = room.id;
      startDwellerTravel(d, room.id, 'manual');
      const viaElev = d.travelState && d.travelState.phase === 'toElev';
      toast(viaElev
        ? `${d.name} 正在前往电梯，到达${ROOM_TYPES[room.type].name}后开始工作`
        : `${d.name} 正在前往 ${ROOM_TYPES[room.type].name}`);
    }
    d.say = pick(SPEECH_LINES[room.type] || ['收到！']);
    d.sayTimer = 2.6;
    sfx.click();
    selectedDwellerId = null; draggingDwellerId = null;
    updateUI();
    if (selectedRoomId) renderInspector();
    saveGame();
  }

  function acceptVisitor(d) {
    const maxR = getMaxResources();
    const curPop = state.dwellers.filter(x => x.status !== 'door').length;
    if (curPop >= maxR.pop) { sfx.error(); toast(`人口已满 (${curPop}/${maxR.pop})！请扩建宿舍`, 'danger'); return; }
    const target = state.rooms.find(r => r.type !== 'door' && r.type !== 'elevator' && getReservedWorkersInRoom(r.id).length < getRoomMaxWorkers(r))
      || state.rooms.find(r => r.type === 'quarters') || state.rooms.find(r => r.type === 'power');
    d.status = 'vault';
    d.roomId = state.rooms.find(r => r.type === 'door')?.id ?? (target ? target.id : null);
    d.x = getDoorAcceptSpawnX2D(state.rooms, layout);
    d.y = layout.groundY - 6;
    if (target) startDwellerTravel(d, target.id);
    d.say = '太好了！这里好安全！';
    d.sayTimer = 3.5;
    doorOpenAnim = 1;
    sfx.upgrade();
    progressQuest('pop', 1);
    triggerVaultHelicopter('visitor');
    toast(`欢迎 ${d.name} 加入避难所！`, 'warn');
    updateUI(); saveGame();
  }

  function healDweller(d, opts = {}) {
    const auto = Boolean(opts.auto);
    if (!d) return false;
    if (!d.downed && coreRules.isStimpakBlocked(d)) {
      if (!auto) toast('生命值高于 90%，正在自然恢复中', 'info');
      return false;
    }
    if (!d.downed && d.hp >= d.maxHp) {
      if (!auto) toast(`${d.name} 生命值已满`);
      return false;
    }
    if (state.stim <= 0) {
      if (!auto) { sfx.error(); toast('没有治疗针了！建造医务室可生产', 'danger'); }
      return false;
    }
    const wasDowned = !!d.downed;
    const healAmt = wasDowned
      ? Math.max(1, Math.round(d.maxHp * 0.25))
      : coreRules.getStimpakHealAmount(d.maxHp);
    state.stim--;
    d.downed = false;
    d.downedTimer = 0;
    d.hp = wasDowned ? Math.min(d.maxHp, Math.max(healAmt, d.hp + healAmt)) : Math.min(d.maxHp, d.hp + healAmt);
    d.stimpakCooldown = STIMPAK_COOLDOWN_SEC;
    d.happy = Math.min(100, d.happy + (wasDowned ? 12 : 6));
    if (wasDowned && d.status === 'vault') {
      const openMed = state.rooms.find(r => r.type === 'medbay' && canDwellerOccupyRoom(d, r, 'patient'));
      if (openMed) {
        d.medbayPatient = true;
        d.medbayWaiting = false;
        if (d.medbayReturnRoomId == null) d.medbayReturnRoomId = d.homeRoomId ?? d.roomId;
        startDwellerTravel(d, openMed.id, 'medbay');
      } else {
        d.medbayWaiting = state.rooms.some(r => r.type === 'medbay');
      }
    }
    if (!auto) {
      sfx.collect();
      toast(wasDowned ? `${d.name} 已急救拉起 (+${healAmt} HP)` : `${d.name} 注射治疗针 (+${healAmt} HP)`);
      renderInspector(); updateUI(); saveGame();
    } else {
      const c = roomCenterWorld(getRoomById(d.roomId) || state.rooms[0]);
      if (c) addFloater(c.x, c.y - 26, `+${healAmt}HP`, '#4ade80');
      updateUI();
    }
    return true;
  }

  function useRadAway(d) {
    if ((state.radaway || 0) <= 0) { sfx.error(); toast('没有消辐宁了！收集科学实验室或废土可获得', 'danger'); return; }
    if ((d.rad || 0) <= 0) { toast(`${d.name} 没有受到辐射`); return; }
    state.radaway--; d.rad = 0; d.happy = Math.min(100, d.happy + 8);
    sfx.collect();
    toast(`${d.name} 的辐射已全部清除！`);
    renderInspector(); updateUI(); saveGame();
  }

  function pushWasteTimeline(d, kind, text, explicitActor) {
    if (!d?.waste) return;
    d.waste.logs = d.waste.logs || [];
    d.waste.logs.unshift(text);
    if (d.waste.logs.length > 36) d.waste.logs.pop();
    d.waste.timeline = d.waste.timeline || [];
    d.waste.timeline.push({
      t: Math.round((d.waste.time || 0) * 10) / 10,
      dist: Math.round((d.waste.dist || 0) * 100) / 100,
      actor: explicitActor || d.name,
      kind,
      text,
    });
    if (d.waste.timeline.length > 48) d.waste.timeline.shift();
  }

  function recordWasteLootItem(d, kind, itemObj) {
    if (!d?.waste || !itemObj) return;
    d.waste.gear = d.waste.gear || [];
    d.waste.gear.push(itemObj.name);
    d.waste.lootItems = d.waste.lootItems || [];
    const existing = d.waste.lootItems.find(x => x.kind === kind && x.id === itemObj.id);
    if (existing) {
      existing.count = (existing.count || 1) + 1;
    } else {
      d.waste.lootItems.push({
        kind,
        id: itemObj.id,
        name: itemObj.name,
        rarity: itemObj.rarity || 'common',
        count: 1,
      });
    }
  }

  function sendToWasteland(d, carryStim = 0, carryRad = 0) {
    const cS = Math.min(state.stim || 0, Math.max(0, carryStim));
    const cR = Math.min(state.radaway || 0, Math.max(0, carryRad));
    state.stim -= cS;
    state.radaway = (state.radaway || 0) - cR;
    d.status = 'wasteland'; d.roomId = null; doorOpenAnim = 1;
    const initLog = `${d.name} 推开大门踏入废土（携带治疗针 ${cS} / 消辐宁 ${cR}）`;
    d.waste = {
      time: 0, dist: 0, eventTimer: 4, caps: 0, stim: 0, radaway: 0,
      scrapMetal: 0, recycledPlastic: 0,
      carryStim: cS, carryRad: cR, gear: [], lootItems: [],
      returning: false, returnTime: 0,
      logs: [initLog],
      timeline: [{ t: 0, dist: 0, actor: d.name, kind: 'start', text: initLog }],
    };
    sfx.build();
    progressQuest('waste', 1);
    toast(`${d.name} 已出发探索废土！`);
    renderWasteModal(); updateUI(); saveGame();
  }

  function sendSquadToWasteland(members, sharedStim = 0, sharedRad = 0, zoneId = 'outskirts') {
    const valid = members.filter(d => d && d.status === 'vault' && !d.detained && !d.downed && d.hp > 0).slice(0, 5);
    if (valid.length < 3) {
      toast(`小队至少需要 3 名居民（还差 ${3 - valid.length} 人）`, 'warn');
      return false;
    }
    const zone = getWastelandZone(zoneId);
    const cS = Math.min(state.stim || 0, Math.max(0, Math.floor(sharedStim)));
    const cR = Math.min(state.radaway || 0, Math.max(0, Math.floor(sharedRad)));
    state.stim -= cS;
    state.radaway = (state.radaway || 0) - cR;
    const squadNum = (state._nextSquadNum || 1);
    state._nextSquadNum = squadNum + 1;
    const squadId = `sq_${Date.now().toString(36)}_${squadNum}`;
    const squadName = `先锋 ${squadNum} 队`;
    const squadZone = zone.name;
    const names = valid.map(m => m.name).join('、');
    const meleeN = valid.filter(m => getCombatStats(m).rangeType === '近战').length;
    const rangedN = valid.length - meleeN;
    const formBonus = computeFormationBonus(meleeN, rangedN);

    valid.forEach((d, idx) => {
      const isLeader = idx === 0;
      const initText = isLeader
        ? `${squadName}（${names}）开赴【${zone.name}·${zone.riskLabel}】· ${formBonus.label}（${formBonus.summary}）`
        : `随 ${squadName} 前往【${zone.name}】执行战术外勤任务`;
      d.status = 'wasteland';
      d.roomId = null;
      d.waste = {
        time: 0, dist: 0, eventTimer: 4 + idx * 1.2, caps: 0, stim: 0, radaway: 0,
        scrapMetal: 0, recycledPlastic: 0,
        carryStim: isLeader ? cS : 0,
        carryRad: isLeader ? cR : 0,
        gear: [],
        lootItems: [],
        returning: false, returnTime: 0,
        squadId,
        squadName,
        squadZone,
        squadZoneId: zone.id,
        squadSize: valid.length,
        squadMelee: meleeN,
        squadRanged: rangedN,
        isSquadLeader: isLeader,
        logs: isLeader ? [initText] : [],
        timeline: isLeader ? [{ t: 0, dist: 0, actor: d.name, kind: 'start', text: initText }] : [],
      };
    });
    activeWasteSquadKey = squadId;
    selectedWasteLootKey = null;
    doorOpenAnim = 1;
    sfx.build();
    progressQuest('waste', 1);
    toast(`${squadName}（${valid.length} 人）已开赴【${zone.name}】！`);
    updateUI(); saveGame();
    return true;
  }

  function recallFromWasteland(d) {
    if (!d.waste || d.waste.returning) return;
    d.waste.returning = true;
    d.waste.returnTime = Math.max(4, Math.min(10, Math.round(d.waste.time * 0.2)));
    pushWasteTimeline(d, 'recall', `收到召回信号，返程预计 ${d.waste.returnTime} 秒。`);
    sfx.click(); renderWasteModal();
  }

  function recallSquadFromWasteland(members) {
    let any = false;
    for (const d of members) {
      if (d.waste && !d.waste.returning) {
        d.waste.returning = true;
        d.waste.returnTime = Math.max(4, Math.min(10, Math.round(d.waste.time * 0.2)));
        pushWasteTimeline(d, 'recall', `收到总控台召回信号，全队返程预计 ${d.waste.returnTime} 秒。`);
        any = true;
      }
    }
    if (any) {
      sfx.click();
      toast('已下达小队召回指令！', 'warn');
      renderWasteModal();
      saveGame();
    }
  }

  // ==================== MODAL MUTUAL EXCLUSION ====================
  const MAIN_MODAL_IDS = [
    'dwellerModal',
    'scheduleModal',
    'wasteModal',
    'lunchboxModal',
    'codexModal',
    'backpackModal',
    'controlPanelModal',
    'powerGridModal',
    'forecourtModal',
    'debugModal',
    'saveModal',
    'mapModal',
    'elev3dModal',
  ];

  function closeAllMainModals(exceptId = null) {
    for (const id of MAIN_MODAL_IDS) {
      if (id === exceptId) continue;
      if (id === 'elev3dModal' && typeof elev3d !== 'undefined' && elev3d.modalOpen) {
        closeElev3DModal();
        continue;
      }
      document.getElementById(id)?.classList.remove('show');
    }
    if (exceptId !== 'buildDrawer') {
      buildType = null;
      pendingBuildCell = null;
      document.getElementById('buildDrawer')?.classList.remove('show');
    }
    if (exceptId !== 'dwellerCardModal') {
      document.getElementById('dwellerCardModal')?.classList.remove('show');
    }
    if (exceptId !== 'gearModal') {
      document.getElementById('gearModal')?.classList.remove('show');
    }
    activeResPopover = null;
    document.getElementById('resPopover')?.classList.remove('show', 'is-materials');
    document.getElementById('sysMenu')?.classList.remove('show');
    const vm = document.getElementById('viewMenu');
    const bvm = document.getElementById('btnViewMenu');
    if (vm && vm.classList.contains('show')) {
      vm.classList.remove('show');
      if (bvm) {
        bvm.classList.remove('active');
        bvm.innerHTML = `${vt.icon('sliders')} 视角 ▴`;
      }
    }
  }

  // ==================== LUNCHBOX ====================
  function openLunchboxModal() {
    closeAllMainModals('lunchboxModal');
    const modal = document.getElementById('lunchboxModal');
    const grid = document.getElementById('lbGrid');
    const btn = document.getElementById('btnLBAction');
    grid.innerHTML = '';
    if (state.lunchboxes <= 0) {
      grid.innerHTML = `<div style="grid-column:1/-1;padding:24px;color:var(--muted)">暂无午餐盒，完成左上角「避难所目标」即可免费获取！</div>`;
      btn.textContent = '关闭';
      btn.onclick = () => modal.classList.remove('show');
    } else {
      grid.innerHTML = `<div style="grid-column:1/-1;padding:26px 10px;color:var(--amber);display:flex;justify-content:center">${vt.icon('gift', 'vt-ico-hero')}</div>`;
      btn.innerHTML = `${vt.icon('sparkles')} 打开午餐盒 (剩余 ${state.lunchboxes})`;
      btn.onclick = crackLunchbox;
    }
    modal.classList.add('show');
  }

  function crackLunchbox() {
    if (state.lunchboxes <= 0) return;
    state.lunchboxes--;
    sfx.boxOpen();
    triggerVaultHelicopter('lunchbox');
    cameraShake = 6;
    const maxR = getMaxResources();
    const capsAmt = randInt(120, 260);
    state.caps += capsAmt;
    state.stim = Math.min(maxR.stim, state.stim + 2);
    state.power = Math.min(maxR.power, state.power + 35);
    state.food = Math.min(maxR.food, state.food + 30);

    const cards = [
      { icon: vt.icon('coins', 'vt-ico-lg'), name:`+${capsAmt} 瓶盖`, sub:'战前硬通货', rarity:'rare' },
      { icon: vt.icon('syringe', 'vt-ico-lg'), name:'+2 治疗针', sub:'紧急医疗补给', rarity:'common' }
    ];

    // Roll weapon or outfit
    if (Math.random() < 0.7) {
      const w = pick(WEAPONS.slice(2));
      state.invWeapons.push(w.id);
      cards.push({ icon: vt.gear('weapon', w.id, 'vt-ico-lg'), name:w.name, sub:`武器 · 伤害 ${w.dmg}`, rarity:w.rarity });
    } else {
      const o = pick(OUTFITS.slice(1));
      state.invOutfits.push(o.id);
      cards.push({ icon: vt.gear('outfit', o.id, 'vt-ico-lg'), name:o.name, sub:'属性加成服装', rarity:o.rarity });
    }

    // Roll pet or high-value caps/gear (legend dwellers moved exclusively to Radio Gacha)
    if (Math.random() < 0.55) {
      const pet = pick(PETS.slice(1));
      state.invPets.push(pet.id);
      cards.push({ icon: vt.gear('pet', pet.id, 'vt-ico-lg'), name:pet.name, sub:`宠物 · ${pet.desc}`, rarity:pet.rarity });
    } else if (Math.random() < 0.5) {
      const bonusCaps = randInt(300, 500);
      state.caps += bonusCaps;
      cards.push({ icon: vt.icon('coins', 'vt-ico-lg'), name:`+${bonusCaps} 瓶盖`, sub:'无线电招募补贴（传说槽）', rarity:'legend' });
    } else {
      const o = pick(OUTFITS.slice(1));
      state.invOutfits.push(o.id);
      cards.push({ icon: vt.gear('outfit', o.id, 'vt-ico-lg'), name:o.name, sub:'服装 · 放入背包', rarity:o.rarity });
    }

    const grid = document.getElementById('lbGrid');
    grid.innerHTML = cards.map((c, i) => `
      <div class="lb-card ${c.rarity}" style="animation-delay:${i * 90}ms">
        <div class="lb-icon">${c.icon}</div>
        <div class="lb-name">${c.name}</div>
        <div class="lb-sub">${c.sub}</div>
      </div>
    `).join('');

    const btn = document.getElementById('btnLBAction');
    if (state.lunchboxes > 0) {
      btn.innerHTML = `${vt.icon('sparkles')} 再开一个 (剩余 ${state.lunchboxes})`;
      btn.onclick = crackLunchbox;
    } else {
      btn.textContent = '收下奖励';
      btn.onclick = () => document.getElementById('lunchboxModal').classList.remove('show');
    }
    updateUI(); saveGame();
  }

  // ==================== DWELLER PROFILE CARD ====================
  function renderSeeleFullBodySVG(d) {
    const isDark = d && (d.uniqueLook === 'dark_seele' || d.name === '黑希儿');
    const form = isDark ? '03' : (d && (d.seeleForm === '02' || d.seeleForm === '04') ? d.seeleForm : '01');
    const pal = form === '03'
      ? { h1:'#27212e', h2:'#18141c', h3:'#09090b', d1:'#27272a', d2:'#18181b', d3:'#09090b', stroke:'#ef4444', trim:'#991b1b', eye:'#ef4444', bow:'#e11d48', glow:'rgba(239,68,68,0.42)', clip:'#ef4444', b1:'#fda4af', b2:'#ef4444' }
      : form === '02'
        ? { h1:'#334155', h2:'#1e293b', h3:'#0f172a', d1:'#f8fafc', d2:'#e2e8f0', d3:'#cbd5e1', stroke:'#3b82f6', trim:'#dbeafe', eye:'#2563eb', bow:'#3b82f6', glow:'rgba(96,165,250,0.40)', clip:'#e2e8f0', b1:'#bfdbfe', b2:'#60a5fa' }
        : form === '04'
          ? { h1:'#818cf8', h2:'#6366a8', h3:'#312e81', d1:'#eef2ff', d2:'#cbd5f5', d3:'#93c5fd', stroke:'#7dd3fc', trim:'#e0f2fe', eye:'#60a5fa', bow:'#7dd3fc', glow:'rgba(125,211,252,0.48)', clip:'#7dd3fc', b1:'#e0f2fe', b2:'#7dd3fc' }
          : { h1:'#312e81', h2:'#1e1b4b', h3:'#0f172a', d1:'#1e3a8a', d2:'#172554', d3:'#0f172a', stroke:'#60a5fa', trim:'#e0f2fe', eye:'#38bdf8', bow:'#38bdf8', glow:'rgba(56,189,248,0.45)', clip:'#38bdf8', b1:'#7dd3fc', b2:'#38bdf8' };
    return `<svg viewBox="0 0 110 135" xmlns="http://www.w3.org/2000/svg" style="width:100%;height:100%;display:block;overflow:visible">
      <defs>
        <linearGradient id="seHair_${form}" x1="0" y1="0" x2="0.4" y2="1">
          <stop offset="0%" stop-color="${pal.h1}"/>
          <stop offset="55%" stop-color="${pal.h2}"/>
          <stop offset="100%" stop-color="${pal.h3}"/>
        </linearGradient>
        <linearGradient id="seDress_${form}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${pal.d1}"/>
          <stop offset="60%" stop-color="${pal.d2}"/>
          <stop offset="100%" stop-color="${pal.d3}"/>
        </linearGradient>
        <linearGradient id="seBlade_${form}" x1="0" y1="0" x2="1" y2="0.6">
          <stop offset="0%" stop-color="${pal.trim}"/>
          <stop offset="45%" stop-color="${pal.eye}"/>
          <stop offset="100%" stop-color="${pal.stroke}"/>
        </linearGradient>
        <radialGradient id="seGlow_${form}" cx="50%" cy="45%" r="50%">
          <stop offset="0%" stop-color="${pal.glow}"/>
          <stop offset="100%" stop-color="rgba(0,0,0,0)"/>
        </radialGradient>
      </defs>
      <circle cx="55" cy="64" r="46" fill="url(#seGlow_${form})"/>
      <g>
        <line x1="22" y1="126" x2="88" y2="20" stroke="#475569" stroke-width="3.6" stroke-linecap="round"/>
        <line x1="22" y1="126" x2="88" y2="20" stroke="${pal.b1}" stroke-width="1" stroke-linecap="round" opacity="0.65"/>
        <path d="M88 20 C68 6, 36 8, 18 28 C38 22, 60 22, 76 34 Z" fill="url(#seBlade_${form})" stroke="${pal.trim}" stroke-width="1.2"/>
        <circle cx="88" cy="20" r="4" fill="${pal.eye}" stroke="${pal.trim}" stroke-width="1.2"/>
      </g>
      <path d="M31 44 C26 68, 22 92, 29 108 C35 96, 38 78, 40 66 Z" fill="url(#seHair_${form})"/>
      <path d="M79 44 C84 68, 88 92, 81 108 C75 96, 72 78, 70 66 Z" fill="url(#seHair_${form})"/>
      ${form === '04' ? `<path d="M24 44 C18 78, 20 112, 30 124 L80 124 C90 112, 92 78, 86 44 Z" fill="url(#seHair_${form})" opacity="0.92"/>` : ''}
      <rect x="44" y="96" width="8" height="24" rx="3" fill="#fde6d8"/>
      <rect x="58" y="96" width="8" height="24" rx="3" fill="#fde6d8"/>
      <path d="M43 108 h10 v17 c0 3 -2 4 -5 4 s-5 -1 -5 -4 z" fill="#1e293b"/>
      <path d="M57 108 h10 v17 c0 3 -2 4 -5 4 s-5 -1 -5 -4 z" fill="#1e293b"/>
      <rect x="43" y="109" width="10" height="2.4" fill="${pal.eye}"/>
      <rect x="57" y="109" width="10" height="2.4" fill="${pal.eye}"/>
      <path d="M40 72 L70 72 L81 101 Q55 108 29 101 Z" fill="url(#seDress_${form})" stroke="${pal.stroke}" stroke-width="1.1"/>
      <path d="M36 97 Q55 105 74 97 L77 102 Q55 110 33 102 Z" fill="${pal.trim}" opacity="0.82"/>
      <path d="M43 56 L67 56 L70 75 L40 75 Z" fill="${pal.d1}"/>
      <path d="M47 56 L55 68 L63 56 Z" fill="#f8fafc"/>
      <path d="M55 63 L48 59 L48 67 Z M55 63 L62 59 L62 67 Z" fill="${pal.bow}"/>
      <circle cx="55" cy="63" r="2.2" fill="${pal.trim}"/>
      <path d="M43 58 L33 76 L39 79 L46 65 Z" fill="${pal.d1}"/>
      <path d="M67 58 L77 76 L71 79 L64 65 Z" fill="${pal.d1}"/>
      <circle cx="35.5" cy="78" r="3.4" fill="#fde6d8"/>
      <circle cx="74.5" cy="78" r="3.4" fill="#fde6d8"/>
      <rect x="51.5" y="48" width="7" height="10" fill="#fde6d8"/>
      <ellipse cx="55" cy="39" rx="14.5" ry="15.5" fill="#fff0e6"/>
      <ellipse cx="46" cy="43" rx="3" ry="1.6" fill="#fda4af" opacity="0.45"/>
      <ellipse cx="64" cy="43" rx="3" ry="1.6" fill="#fda4af" opacity="0.45"/>
      <ellipse cx="49" cy="40" rx="2.9" ry="3.7" fill="#0f172a"/>
      <ellipse cx="61" cy="40" rx="2.9" ry="3.7" fill="#0f172a"/>
      <ellipse cx="49" cy="41.2" rx="2.1" ry="2.2" fill="${pal.eye}"/>
      <ellipse cx="61" cy="41.2" rx="2.1" ry="2.2" fill="${pal.eye}"/>
      <circle cx="48" cy="38.2" r="1.2" fill="#ffffff"/>
      <circle cx="60" cy="38.2" r="1.2" fill="#ffffff"/>
      <path d="M52.5 47 Q55 ${form === '03' ? 45.5 : 49} 57.5 47" stroke="#9f1239" stroke-width="1.2" fill="none" stroke-linecap="round"/>
      <path d="M36 42 C34 25, 44 17, 55 17 C66 17, 76 25, 74 42 C72 34, 67 28, 63 27 L61 36 L55 28 L49 36 L47 27 C42 29, 38 35, 36 42 Z" fill="url(#seHair_${form})"/>
      <path d="M40 24 Q55 18 70 24" stroke="${pal.stroke}" stroke-width="1.4" fill="none" opacity="0.55"/>
      <g transform="translate(${form === '02' ? 69 : 41},24) rotate(${form === '02' ? 18 : -18})">
        <path d="M0 0 C-7 -7, -11 1, -2 2 Z M0 0 C7 -7, 11 1, 2 2 Z M0 1 C-6 3, -7 9, -1 5 Z M0 1 C6 3, 7 9, 1 5 Z" fill="${pal.clip}" stroke="${pal.trim}" stroke-width="0.6"/>
      </g>
      <g transform="translate(22,48) rotate(-18) scale(0.75)" opacity="0.9">
        <path d="M0 0 C-7 -6, -9 2, -1 2 Z M0 0 C7 -6, 9 2, 1 2 Z" fill="${pal.b1}"/>
      </g>
      <g transform="translate(88,68) rotate(22) scale(0.65)" opacity="0.85">
        <path d="M0 0 C-7 -6, -9 2, -1 2 Z M0 0 C7 -6, 9 2, 1 2 Z" fill="${pal.b2}"/>
      </g>
    </svg>`;
  }

  function renderEllenFullBodySVG(d) {
    return `
    <svg viewBox="0 0 112 138" width="100%" height="100%" style="overflow:visible;display:block;">
      <defs>
        <linearGradient id="elHair" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#2c2f36"/><stop offset="100%" stop-color="#14161a"/>
        </linearGradient>
        <linearGradient id="elTailTop" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#45414b"/><stop offset="100%" stop-color="#26232a"/>
        </linearGradient>
        <linearGradient id="elSteel" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="#94a3b8"/><stop offset="50%" stop-color="#e2e8f0"/><stop offset="100%" stop-color="#475569"/>
        </linearGradient>
        <linearGradient id="elDress" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#2a2830"/><stop offset="100%" stop-color="#121116"/>
        </linearGradient>
        <radialGradient id="elAura" cx="50%" cy="62%" r="48%">
          <stop offset="0%" stop-color="#ef4444" stop-opacity="0.28"/>
          <stop offset="100%" stop-color="#0f172a" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <ellipse cx="56" cy="84" rx="48" ry="48" fill="url(#elAura)"/>
      <ellipse cx="54" cy="128" rx="28" ry="5.5" fill="rgba(0,0,0,0.48)"/>

      <!-- Giant mechanical shears / polearm behind back -->
      <g transform="translate(56,64) rotate(-32)">
        <rect x="-3" y="-60" width="5.5" height="92" rx="2" fill="url(#elSteel)" stroke="#0f172a" stroke-width="0.9"/>
        <rect x="4" y="-44" width="4.2" height="76" rx="1.6" fill="#64748b" stroke="#0f172a" stroke-width="0.8"/>
        <path d="M-3,-46 L-9,-58 L2,-54 Z" fill="#dc2626" stroke="#7f1d1d" stroke-width="0.7"/>
        <circle cx="1.5" cy="12" r="4.5" fill="#1e293b" stroke="#cbd5e1" stroke-width="1"/>
        <path d="M-6,-22 L-1,-36 L1,-20 Z" fill="#e2e8f0" stroke="#334155" stroke-width="0.6"/>
        <path d="M6,-12 L12,-28 L9,-10 Z" fill="#cbd5e1" stroke="#334155" stroke-width="0.6"/>
      </g>

      <!-- Big animated shark tail with belly, gill marks, fishbone patch & bandage -->
      <g class="ellen-tail">
        <path d="M52,92 C78,86 102,94 98,113 C95,124 79,126 67,120 C76,114 82,107 78,101 C72,96 60,99 50,101 Z"
              fill="url(#elTailTop)" stroke="#0f172a" stroke-width="1.2"/>
        <path d="M56,98 C74,94 91,100 90,111 C88,118 78,120 71,117 C79,112 83,106 78,101 C73,98 63,100 56,102 Z"
              fill="#8b8891" opacity="0.75"/>
        <!-- Gill stripes -->
        <path d="M67,92 L65,97 M71,92 L69,97 M75,93 L73,98" stroke="#18181b" stroke-width="1.1" stroke-linecap="round"/>
        <!-- Red fishbone sticker -->
        <g transform="translate(76,104) rotate(18)">
          <rect x="-7" y="-3.2" width="14" height="6.4" rx="1.2" fill="#dc2626" stroke="#fee2e2" stroke-width="0.5"/>
          <line x1="-5" y1="0" x2="5" y2="0" stroke="#fff" stroke-width="0.8"/>
          <line x1="-2.5" y1="-1.8" x2="-2.5" y2="1.8" stroke="#fff" stroke-width="0.7"/>
          <line x1="0.5" y1="-1.8" x2="0.5" y2="1.8" stroke="#fff" stroke-width="0.7"/>
          <circle cx="4" cy="0" r="1.2" fill="none" stroke="#fff" stroke-width="0.6"/>
        </g>
        <!-- White cross bandage -->
        <g transform="translate(90,104) rotate(-25)">
          <rect x="-3.4" y="-1.3" width="6.8" height="2.6" rx="0.6" fill="#f8fafc"/>
          <rect x="-1.3" y="-3.4" width="2.6" height="6.8" rx="0.6" fill="#f8fafc"/>
        </g>
        <!-- Tail dorsal fin notch -->
        <path d="M97,112 L106,106 L101,116 Z" fill="#27242c" stroke="#0f172a" stroke-width="0.9"/>
      </g>

      <g class="ellen-body">
        <!-- Legs & dark diamond-edge tights + boots -->
        <rect x="42" y="96" width="9" height="24" rx="4" fill="#26232c" stroke="#0f172a" stroke-width="0.9"/>
        <rect x="55" y="96" width="9" height="24" rx="4" fill="#1e1b24" stroke="#0f172a" stroke-width="0.9"/>
        <polygon points="42,96 46,101 51,96 51,102 46,107 42,102" fill="#0f0e13" opacity="0.7"/>
        <path d="M40,118 L52,118 L52,126 C52,128 39,128 39,125 Z" fill="#111115" stroke="#475569" stroke-width="0.8"/>
        <path d="M54,118 L66,118 L67,125 C67,128 54,128 54,126 Z" fill="#111115" stroke="#475569" stroke-width="0.8"/>
        <rect x="40" y="121" width="11" height="2" fill="#dc2626" opacity="0.85"/>
        <rect x="55" y="121" width="11" height="2" fill="#dc2626" opacity="0.85"/>

        <!-- Layered gothic maid ruffled skirt -->
        <path d="M35,76 L72,76 L83,103 Q73,108 64,104 Q54,110 44,104 Q34,108 26,102 Z" fill="url(#elDress)" stroke="#0f172a" stroke-width="1.2"/>
        <!-- White pleated ruffle underhem -->
        <path d="M27,100 Q32,107 37,101 Q43,108 49,102 Q55,109 61,102 Q67,108 73,101 Q78,107 82,100 L80,106 Q72,112 64,107 Q54,113 44,107 Q35,112 28,105 Z"
              fill="#e2e8f0" stroke="#475569" stroke-width="0.7"/>
        <!-- White maid front apron & waist belt + chain -->
        <path d="M45,74 L63,74 L65,94 Q54,98 43,94 Z" fill="#f1f5f9" stroke="#64748b" stroke-width="0.8"/>
        <rect x="37" y="72" width="33" height="6" rx="1.8" fill="#18181b" stroke="#cbd5e1" stroke-width="0.8"/>
        <rect x="50" y="71.5" width="7" height="7" rx="1" fill="#94a3b8" stroke="#0f172a" stroke-width="0.6"/>
        <path d="M39,78 Q53,86 67,78" fill="none" stroke="#cbd5e1" stroke-width="1.1" stroke-dasharray="2.2,1.6"/>
        <!-- Red waist bow accent -->
        <path d="M66,73 L74,70 L72,77 Z" fill="#dc2626"/>

        <!-- Torso & gothic maid bodice + puffed sleeves -->
        <path d="M40,51 Q54,48 67,51 L68,74 L39,74 Z" fill="url(#elDress)" stroke="#0f172a" stroke-width="1"/>
        <!-- White frilled shoulder collar -->
        <path d="M38,50 Q45,58 53,53 Q61,58 69,50 L66,46 Q53,48 41,46 Z" fill="#f8fafc" stroke="#64748b" stroke-width="0.8"/>
        <!-- Black choker collar with silver spikes -->
        <rect x="47" y="45" width="13" height="4.5" rx="1.5" fill="#111827" stroke="#94a3b8" stroke-width="0.6"/>
        <polygon points="48,45 50,42 52,45" fill="#cbd5e1"/>
        <polygon points="55,45 57,42 59,45" fill="#cbd5e1"/>
        <!-- Puffed short sleeves with red ribbon trim -->
        <ellipse cx="37" cy="57" rx="7" ry="8" fill="#25232b" stroke="#0f172a" stroke-width="0.9"/>
        <ellipse cx="70" cy="57" rx="7" ry="8" fill="#25232b" stroke="#0f172a" stroke-width="0.9"/>
        <rect x="31.5" y="61" width="10.5" height="2.4" fill="#dc2626"/>
        <rect x="65" y="61" width="10.5" height="2.4" fill="#dc2626"/>
        <!-- Arms -->
        <path d="M33,62 L29,76 L35,78 L39,65 Z" fill="#fde2c8" stroke="#c2957a" stroke-width="0.7"/>
        <path d="M72,62 L76,77 L68,81 L65,67 Z" fill="#fde2c8" stroke="#c2957a" stroke-width="0.7"/>
        <!-- Black spiked wrist cuffs -->
        <rect x="28" y="74" width="7" height="3.2" rx="1" fill="#18181b" stroke="#cbd5e1" stroke-width="0.6"/>
        <rect x="68" y="75" width="7.5" height="3.2" rx="1" fill="#18181b" stroke="#cbd5e1" stroke-width="0.6"/>

        <!-- Head & crimson inner-highlight bob hair -->
        <!-- Back dark bob hair -->
        <path d="M33,31 C30,17 44,10 55,10 C67,10 78,19 75,34 C74,43 69,48 63,49 L41,49 C35,47 32,40 33,31 Z"
              fill="url(#elHair)" stroke="#09090b" stroke-width="1"/>
        <!-- Crimson inner hair highlights peeking out -->
        <path d="M34,34 L30,45 L39,46 L40,36 Z" fill="#dc2626"/>
        <path d="M72,34 L77,45 L67,46 L67,36 Z" fill="#b91c1c"/>

        <!-- White ruffled spiked maid headband -->
        <path d="M34,25 Q39,14 45,19 Q53,9 61,19 Q68,14 73,25 L69,28 Q53,21 38,28 Z"
              fill="#f8fafc" stroke="#475569" stroke-width="0.9"/>
        <!-- Silver shark-tooth spikes on headband -->
        <polygon points="39,23 41,15 44,21" fill="#94a3b8" stroke="#0f172a" stroke-width="0.6"/>
        <polygon points="50,19 53,10 56,19" fill="#cbd5e1" stroke="#0f172a" stroke-width="0.6"/>
        <polygon points="62,21 65,15 68,23" fill="#94a3b8" stroke="#0f172a" stroke-width="0.6"/>
        <path d="M40,24 Q53,18 67,24" fill="none" stroke="#dc2626" stroke-width="1.3"/>

        <!-- Face -->
        <path d="M39,28 C39,21 68,21 68,28 C68,40 62,46 53.5,46 C45,46 39,40 39,28 Z"
              fill="#fde6d2" stroke="#c89e82" stroke-width="0.7"/>
        <!-- Subtle cheek blush -->
        <ellipse cx="44" cy="38.5" rx="3" ry="1.4" fill="#fca5a5" opacity="0.45"/>
        <ellipse cx="63" cy="38.5" rx="3" ry="1.4" fill="#fca5a5" opacity="0.45"/>
        <!-- Sharp ruby-red eyes -->
        <g>
          <path d="M42.5,33.2 Q46.5,30.6 50.2,33.4 Q46.5,36.8 42.5,33.2 Z" fill="#fff"/>
          <ellipse cx="46.7" cy="33.8" rx="2.4" ry="2.5" fill="#dc2626"/>
          <circle cx="46.7" cy="34.1" r="1.15" fill="#18181b"/>
          <circle cx="45.8" cy="32.9" r="0.8" fill="#fff"/>
          <path d="M42,32.8 Q46.5,30.1 50.8,33.2" fill="none" stroke="#18181b" stroke-width="1.6" stroke-linecap="round"/>

          <path d="M56.8,33.4 Q60.5,30.6 64.5,33.2 Q60.5,36.8 56.8,33.4 Z" fill="#fff"/>
          <ellipse cx="60.3" cy="33.8" rx="2.4" ry="2.5" fill="#dc2626"/>
          <circle cx="60.3" cy="34.1" r="1.15" fill="#18181b"/>
          <circle cx="59.4" cy="32.9" r="0.8" fill="#fff"/>
          <path d="M56.2,33.2 Q60.5,30.1 65,32.8" fill="none" stroke="#18181b" stroke-width="1.6" stroke-linecap="round"/>
        </g>
        <!-- Cool neutral slight smirk -->
        <path d="M51,41.2 Q54,42.3 56.6,41.0" fill="none" stroke="#7f1d1d" stroke-width="1" stroke-linecap="round"/>

        <!-- Front choppy bob bangs & crossed hairpins -->
        <path d="M36,27 C39,19 67,19 71,28 L68,35 L64,28 L60,33 L56,26 L51,34 L46,27 L41,34 L38,29 Z"
              fill="url(#elHair)" stroke="#09090b" stroke-width="0.8"/>
        <path d="M64,31 L71,36 M70,31 L63,36" stroke="#94a3b8" stroke-width="1.1" stroke-linecap="round"/>
      </g>
    </svg>`;
  }

  function renderYuukaFullBodySVG() {
    return `<svg class="dc-fullbody-svg" viewBox="0 0 110 132" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="ykHair" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#4c4878"/>
          <stop offset="100%" stop-color="#2c2952"/>
        </linearGradient>
        <linearGradient id="ykJacket" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#1e293b"/>
          <stop offset="100%" stop-color="#0f172a"/>
        </linearGradient>
        <linearGradient id="ykHalo" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="#38bdf8"/>
          <stop offset="50%" stop-color="#e0f2fe"/>
          <stop offset="100%" stop-color="#22d3ee"/>
        </linearGradient>
      </defs>
      <g>
        <!-- Floor shadow -->
        <ellipse cx="55" cy="124" rx="22" ry="4" fill="rgba(15,23,42,0.35)"/>
        <!-- Glowing cyan Millennium halo -->
        <ellipse cx="55" cy="13" rx="20" ry="4.6" fill="none" stroke="url(#ykHalo)" stroke-width="2.4"/>
        <ellipse cx="55" cy="13" rx="13" ry="2.2" fill="none" stroke="#7dd3fc" stroke-width="1.2" opacity="0.85"/>
        <!-- Twin-tails -->
        <path d="M36,30 C22,38 17,64 25,92 C28,84 31,72 34,62 Z" fill="url(#ykHair)" stroke="#1e1b4b" stroke-width="0.8"/>
        <path d="M74,30 C88,38 93,64 85,92 C82,84 79,72 76,62 Z" fill="url(#ykHair)" stroke="#1e1b4b" stroke-width="0.8"/>
        <!-- Hair ties -->
        <rect x="31" y="29" width="7" height="4" rx="2" fill="#38bdf8"/>
        <rect x="72" y="29" width="7" height="4" rx="2" fill="#38bdf8"/>
        <!-- Legs & loafers -->
        <rect x="44" y="92" width="8.5" height="24" rx="4" fill="#fde6d2"/>
        <rect x="57.5" y="92" width="8.5" height="24" rx="4" fill="#fde6d2"/>
        <rect x="43.5" y="106" width="9.5" height="11" rx="2" fill="#f8fafc"/>
        <rect x="57" y="106" width="9.5" height="11" rx="2" fill="#f8fafc"/>
        <ellipse cx="48" cy="120" rx="6.5" ry="3.5" fill="#1e293b"/>
        <ellipse cx="62" cy="120" rx="6.5" ry="3.5" fill="#1e293b"/>
        <!-- Pleated skirt -->
        <path d="M38,79 L72,79 L77,95 L33,95 Z" fill="#1e293b" stroke="#0f172a" stroke-width="0.9"/>
        <path d="M40,92 L70,92" stroke="#38bdf8" stroke-width="1.3"/>
        <!-- Shirt & Millennium blazer -->
        <path d="M39,51 L71,51 L75,80 L35,80 Z" fill="url(#ykJacket)" stroke="#0f172a" stroke-width="0.9"/>
        <path d="M48,51 L62,51 L58,72 L52,72 Z" fill="#f8fafc"/>
        <path d="M53.5,52 L56.5,52 L57.5,64 L55,67 L52.5,64 Z" fill="#2563eb"/>
        <path d="M43,53 L47,53 L46,56 L42,56 Z" fill="#38bdf8"/>
        <!-- Arms -->
        <path d="M39,53 L31,73 L36,76 L43,59 Z" fill="#1e293b"/>
        <path d="M71,53 L79,73 L74,76 L67,59 Z" fill="#1e293b"/>
        <circle cx="33.5" cy="75.5" r="3.2" fill="#fde6d2"/>
        <circle cx="76.5" cy="75.5" r="3.2" fill="#fde6d2"/>
        <!-- Head & face -->
        <path d="M40,29 C40,21 70,21 70,29 C70,41 63.5,48 55,48 C46.5,48 40,41 40,29 Z" fill="#fde6d2" stroke="#c89e82" stroke-width="0.7"/>
        <ellipse cx="45.5" cy="39" rx="3" ry="1.4" fill="#fca5a5" opacity="0.4"/>
        <ellipse cx="64.5" cy="39" rx="3" ry="1.4" fill="#fca5a5" opacity="0.4"/>
        <!-- Bright violet-blue eyes -->
        <ellipse cx="48" cy="34.5" rx="2.6" ry="3" fill="#4f46e5"/>
        <circle cx="48" cy="34.8" r="1.2" fill="#1e1b4b"/>
        <circle cx="47.2" cy="33.4" r="0.9" fill="#fff"/>
        <ellipse cx="62" cy="34.5" rx="2.6" ry="3" fill="#4f46e5"/>
        <circle cx="62" cy="34.8" r="1.2" fill="#1e1b4b"/>
        <circle cx="61.2" cy="33.4" r="0.9" fill="#fff"/>
        <path d="M44.5,31.2 Q48,29.5 51.2,31.5" fill="none" stroke="#1e1b4b" stroke-width="1.3" stroke-linecap="round"/>
        <path d="M58.8,31.5 Q62,29.5 65.5,31.2" fill="none" stroke="#1e1b4b" stroke-width="1.3" stroke-linecap="round"/>
        <path d="M52,42 Q55,44 58,42" fill="none" stroke="#9f1239" stroke-width="1" stroke-linecap="round"/>
        <!-- Bangs -->
        <path d="M37,29 C40,19 70,19 73,29 L70,35 L66,27 L61,34 L55,25 L49,34 L44,27 L40,35 Z" fill="url(#ykHair)" stroke="#1e1b4b" stroke-width="0.8"/>
      </g>
    </svg>`;
  }

  function renderDwellerFullBodySVG(d) {
    if (d && (d.uniqueLook === 'dark_seele' || d.name === '黑希儿' || d.uniqueLook === 'seele' || d.name === '希儿')) return renderSeeleFullBodySVG(d);
    if (d && (d.uniqueLook === 'ellen' || d.name === '艾莲')) return renderEllenFullBodySVG(d);
    if (d && (d.uniqueLook === 'yuuka' || d.name === '优香')) {
      const portraitUrl = typeof captureDwellerPortrait === 'function' ? captureDwellerPortrait(d) : null;
      if (portraitUrl) return `<img class="cdx-portrait-img" style="width:100%;height:100%;object-fit:cover;border-radius:6px;" src="${portraitUrl}" alt="${d.name || '优香'}" />`;
      return renderYuukaFullBodySVG();
    }
    const o = getOutfit(d.outfit);
    const pt = getPet(d.pet);
    const ot = getOther(d.other);
    const wColor = d.weapon === 'laser' ? '#38bdf8' : d.weapon === 'plasma' ? '#4ade80' : d.weapon === 'hammer' ? '#f59e0b' : '#cbd5e1';
    const hasGun = d.weapon && d.weapon !== 'fist';
    const petSvg = (d.pet && d.pet !== 'none')
      ? `<text x="18" y="96" font-size="20" text-anchor="middle">${pt.icon}</text>`
      : '';
    const otherBadge = (d.other && d.other !== 'none')
      ? `<g><circle cx="76" cy="20" r="10" fill="rgba(12,22,14,0.88)" stroke="#38bdf8" stroke-width="1.2"/><text x="76" y="24" font-size="11" text-anchor="middle">${ot.icon}</text></g>`
      : '';
    const weaponSvg = hasGun
      ? (d.weapon === 'hammer'
          ? `<g transform="translate(64,52)"><rect x="0" y="-14" width="4.5" height="34" rx="2" fill="#78350f"/><rect x="-6" y="-19" width="16" height="10" rx="2" fill="#94a3b8" stroke="#334155" stroke-width="1"/></g>`
          : `<g transform="translate(60,59)"><rect x="0" y="0" width="22" height="7" rx="2" fill="${wColor}" stroke="#0f172a" stroke-width="0.8"/><rect x="2" y="6" width="5.5" height="8" rx="1.5" fill="#1e293b"/>${d.weapon==='laser'||d.weapon==='plasma'?'<circle cx="21" cy="3.5" r="2.6" fill="#ffffff"/>':''}</g>`)
      : '';
    const starSvg = d.legend ? `<text x="45" y="13" font-size="12" fill="#facc15" text-anchor="middle">★</text>` : '';
    const isFemale = d.gender === 'F';
    const hairBack = isFemale
      ? `<path d="M29,28 Q26,45 33,49 L57,49 Q64,45 61,28 Z" fill="${d.hair}"/>`
      : '';
    return `<svg class="dc-portrait-svg" viewBox="0 0 92 110" aria-label="${d.name}">
      ${starSvg}
      <!-- Subtle pedestal ring -->
      <ellipse cx="46" cy="99" rx="26" ry="5" fill="rgba(74,222,128,0.12)" stroke="rgba(74,222,128,0.35)" stroke-width="1"/>
      ${hairBack}
      <!-- Legs -->
      <rect x="34" y="72" width="10" height="22" rx="3.5" fill="#172554"/>
      <rect x="48" y="72" width="10" height="22" rx="3.5" fill="#172554"/>
      <!-- Boots -->
      <rect x="31" y="90" width="13" height="7" rx="2.5" fill="#0f172a"/>
      <rect x="48" y="90" width="13" height="7" rx="2.5" fill="#0f172a"/>
      <rect x="33" y="92" width="5" height="1.8" rx="1" fill="#334155"/>
      <rect x="54" y="92" width="5" height="1.8" rx="1" fill="#334155"/>
      <!-- Left & Right Arms -->
      <rect x="23" y="44" width="9" height="24" rx="4.5" fill="${o.color}"/>
      <rect x="60" y="44" width="9" height="22" rx="4.5" fill="${o.color}"/>
      <circle cx="27.5" cy="69" r="4.5" fill="${d.skin}"/>
      <circle cx="64.5" cy="67" r="4.5" fill="${d.skin}"/>
      <!-- Torso / Equipped Outfit -->
      <rect x="30" y="42" width="32" height="33" rx="7" fill="${o.color}"/>
      <rect x="42.5" y="42" width="7" height="33" fill="${o.stripe}"/>
      <!-- Collar / Subtle shading -->
      <path d="M36,42 L46,49 L56,42" fill="none" stroke="${o.stripe}" stroke-width="2" stroke-linejoin="round"/>
      <rect x="52" y="42" width="10" height="33" rx="5" fill="rgba(0,0,0,0.14)"/>
      <!-- Belt & Buckle -->
      <rect x="30" y="65" width="32" height="4.5" fill="#0f172a"/>
      <rect x="41.5" y="64" width="9" height="6.5" rx="1.5" fill="#eab308"/>
      <!-- Head -->
      <circle cx="46" cy="28" r="15" fill="${d.skin}"/>
      <!-- Rosy cheeks -->
      <ellipse cx="37.5" cy="31.5" rx="2.6" ry="1.5" fill="rgba(244,114,182,0.28)"/>
      <ellipse cx="54.5" cy="31.5" rx="2.6" ry="1.5" fill="rgba(244,114,182,0.28)"/>
      <!-- Hair bangs -->
      <path d="M30.5,27 A15.5,15.5 0 0,1 61.5,27 L61.5,21 Q46,9 30.5,21 Z" fill="${d.hair}"/>
      <!-- Eyes & Smile -->
      <circle cx="41" cy="28.5" r="2.1" fill="#0f172a"/>
      <circle cx="51" cy="28.5" r="2.1" fill="#0f172a"/>
      <circle cx="41.7" cy="27.8" r="0.7" fill="#ffffff"/>
      <circle cx="51.7" cy="27.8" r="0.7" fill="#ffffff"/>
      <path d="M42,35.5 Q46,38.8 50,35.5" stroke="#7c2d12" stroke-width="1.6" fill="none" stroke-linecap="round"/>
      ${weaponSvg}
      ${petSvg}
      ${otherBadge}
    </svg>`;
  }

  function renderDwellerMiniAvatar(d) {
    if (!d) return '';
    const borderCol = d.legend ? '#facc15' : (d.gender === 'M' ? '#60a5fa' : '#f472b6');
    const cls = `dw-avatar${d.legend ? ' is-legend' : ''}`;
    let inner = '';
    if (d.uniqueLook === 'yuuka' || d.name === '优香') {
      const portraitUrl = typeof captureDwellerPortrait === 'function' ? captureDwellerPortrait(d) : null;
      if (portraitUrl) {
        inner = `<img class="dw-avatar-img" src="${portraitUrl}" alt="${d.name || '优香'}" />`;
      } else {
        inner = `<div class="dw-avatar-svg-wrap is-special">${renderYuukaFullBodySVG()}</div>`;
      }
    } else if (d.uniqueLook === 'dark_seele' || d.name === '黑希儿' || d.uniqueLook === 'seele' || d.name === '希儿') {
      inner = `<div class="dw-avatar-svg-wrap is-special">${renderSeeleFullBodySVG(d)}</div>`;
    } else if (d.uniqueLook === 'ellen' || d.name === '艾莲') {
      inner = `<div class="dw-avatar-svg-wrap is-special">${renderEllenFullBodySVG(d)}</div>`;
    } else {
      const o = getOutfit(d.outfit);
      const isFemale = d.gender === 'F';
      const hairBack = isFemale
        ? `<path d="M29,28 Q26,45 33,49 L57,49 Q64,45 61,28 Z" fill="${d.hair}"/>`
        : '';
      const starSvg = d.legend ? `<text x="46" y="13" font-size="11" fill="#facc15" text-anchor="middle">★</text>` : '';
      inner = `<svg class="dw-avatar-svg" viewBox="18 8 56 56" aria-hidden="true">
        ${starSvg}
        ${hairBack}
        <rect x="23" y="44" width="9" height="22" rx="4.5" fill="${o.color}"/>
        <rect x="60" y="44" width="9" height="22" rx="4.5" fill="${o.color}"/>
        <rect x="30" y="42" width="32" height="28" rx="7" fill="${o.color}"/>
        <rect x="42.5" y="42" width="7" height="28" fill="${o.stripe}"/>
        <path d="M36,42 L46,49 L56,42" fill="none" stroke="${o.stripe}" stroke-width="2" stroke-linejoin="round"/>
        <circle cx="46" cy="28" r="15" fill="${d.skin}"/>
        <ellipse cx="37.5" cy="31.5" rx="2.6" ry="1.5" fill="rgba(244,114,182,0.28)"/>
        <ellipse cx="54.5" cy="31.5" rx="2.6" ry="1.5" fill="rgba(244,114,182,0.28)"/>
        <path d="M30.5,27 A15.5,15.5 0 0,1 61.5,27 L61.5,21 Q46,9 30.5,21 Z" fill="${d.hair}"/>
        <circle cx="41" cy="28.5" r="2.1" fill="#0f172a"/>
        <circle cx="51" cy="28.5" r="2.1" fill="#0f172a"/>
        <circle cx="41.7" cy="27.8" r="0.7" fill="#ffffff"/>
        <circle cx="51.7" cy="27.8" r="0.7" fill="#ffffff"/>
        <path d="M42,35.5 Q46,38.8 50,35.5" stroke="#7c2d12" stroke-width="1.6" fill="none" stroke-linecap="round"/>
      </svg>`;
    }
    return `<div class="${cls}" style="border-color:${borderCol}">${inner}</div>`;
  }

  let dcCardTab = 'special';
  let dcSpecialHelpOpen = false;
  let lastDcDwellerId = null;

  function renderSpecialRadarSvg(radar) {
    const ringPolys = radar.rings
      .map((pts, idx) => `<polygon points="${pts}" fill="none" stroke="rgba(148,163,184,${idx === radar.rings.length - 1 ? 0.36 : 0.16})" stroke-width="${idx === radar.rings.length - 1 ? 1.1 : 0.8}"/>`)
      .join('');
    const spokeLines = radar.spokes
      .map((s) => `<line x1="${s.x1}" y1="${s.y1}" x2="${s.x2}" y2="${s.y2}" stroke="rgba(148,163,184,0.18)" stroke-width="0.8"/>`)
      .join('');
    const basePoly = radar.hasBoost
      ? `<polygon points="${radar.basePolygon}" fill="none" stroke="rgba(52,211,153,0.65)" stroke-width="1.2" stroke-dasharray="3 2.5"/>`
      : '';
    const dots = radar.points
      .map((p) => `<circle cx="${p.x}" cy="${p.y}" r="3.1" fill="#fef08a" stroke="#d97706" stroke-width="0.9"/>`)
      .join('');
    const labels = radar.points
      .map((p) => {
        const valColor = p.boosted ? '#fef08a' : '#fcd34d';
        const anchor = p.textAnchor;
        return `<g>
          <text x="${p.labelX}" y="${p.labelY - 5}" text-anchor="${anchor}" fill="#e2e8f0" font-size="11.5" font-weight="700">${p.label}</text>
          <text x="${p.labelX}" y="${p.labelY + 9}" text-anchor="${anchor}" fill="${valColor}" font-size="12" font-weight="900" font-family="var(--font-mono)">${p.key} ${p.eff}</text>
        </g>`;
      })
      .join('');
    return `<svg class="dc-radar-svg" viewBox="0 0 248 220" role="img" aria-label="SPECIAL 七维雷达图">
      <defs>
        <radialGradient id="dcRadarFill" cx="50%" cy="50%" r="55%">
          <stop offset="0%" stop-color="rgba(253,224,71,0.72)"/>
          <stop offset="68%" stop-color="rgba(250,204,21,0.42)"/>
          <stop offset="100%" stop-color="rgba(217,119,6,0.22)"/>
        </radialGradient>
        <filter id="dcRadarGlow" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="2.4" result="blur"/>
          <feMerge>
            <feMergeNode in="blur"/>
            <feMergeNode in="SourceGraphic"/>
          </feMerge>
        </filter>
      </defs>
      ${ringPolys}
      ${spokeLines}
      ${basePoly}
      <polygon points="${radar.effPolygon}" fill="url(#dcRadarFill)" stroke="#fde047" stroke-width="1.9" stroke-linejoin="round" filter="url(#dcRadarGlow)"/>
      ${dots}
      ${labels}
    </svg>`;
  }

  function openDwellerCard(dwellerId) {
    const d = state.dwellers.find(x => x.id === dwellerId);
    if (!d) return;
    const modal = document.getElementById('dwellerCardModal');
    const isSameOpen = modal && modal.classList.contains('show') && lastDcDwellerId === d.id;
    if (!isSameOpen) {
      dcCardTab = 'special';
      dcSpecialHelpOpen = false;
      lastDcDwellerId = d.id;
    }

    const room = getRoomById(d.roomId);
    const w = getWeapon(d.weapon), o = getOutfit(d.outfit), pt = getPet(d.pet), ot = getOther(d.other);
    const loc = d.status === 'door' ? `${vt.icon('door')} 避难所门口` : d.status === 'wasteland' ? `${vt.icon('compass')} 废土探险中` : (room ? `${vt.room(room.type)} ${ROOM_TYPES[room.type].name}` : '闲置');
    const xpPct = clamp((d.xp / (d.level * 50)) * 100, 0, 100);
    const hpPct = clamp((d.hp / d.maxHp) * 100, 0, 100);
    const radPct = clamp(d.rad, 0, 75);

    const baseMap = {};
    const effMap = {};
    for (const k of SPECIAL_KEYS) {
      baseMap[k] = d.special[k] || 1;
      effMap[k] = effStat(d, k);
    }
    const radar = buildSpecialRadarModel(baseMap, effMap);
    const cs = getCombatStats(d);
    const tColor = cs.atkType === '能量' ? '#38bdf8' : (cs.atkType === '量子' ? '#c084fc' : '#fbbf24');
    const rCls = cs.rangeType === '近战' ? 'melee' : 'ranged';

    const homeRm = getRoomById(d.homeRoomId ?? d.roomId);
    const dinerLv = coreRules.getMaxDinerLevel(state.rooms);
    const dayFood = coreRules.getDwellerMealFood(d, homeRm, dinerLv) * 2;
    const dayWater = coreRules.getDwellerWaterDrainPerHour(d, room) * 24 + coreRules.getDwellerMealWater(dinerLv) * 2;

    const statusTagsHtml = (d.detained || (d.cleanTimer || 0) > 0 || (d.fedTimer || 0) > 0 || (d.restedTimer || 0) > 0 || (d.missedMeals || 0) > 0 || d.starvedHalf)
      ? `<div class="dc-buffs">${d.detained ? `<span class="sched-buff-tag" style="background:rgba(127,29,29,0.55);color:#fecaca;border-color:#ef4444">${vt.icon('bars')} 已禁闭 · 豁免日程</span>` : ''}${(d.cleanTimer || 0) > 0 ? `<span class="sched-buff-tag" style="background:rgba(13,148,136,0.38);color:#99f6e4;border-color:#2dd4bf">${vt.icon('bath')} 清爽 +6%</span>` : ''}${(d.fedTimer || 0) > 0 ? `<span class="sched-buff-tag fed">${vt.icon('utensils')} 饱腹 +10%</span>` : ''}${(d.restedTimer || 0) > 0 ? `<span class="sched-buff-tag rested">${vt.icon('bed')} 精力 +12%</span>` : ''}${(d.missedMeals || 0) >= 3 ? `<span class="sched-buff-tag" style="background:rgba(185,28,28,0.45);color:#fecaca;border-color:#ef4444">${vt.icon('alert')} 严重饥饿 (${d.missedMeals}餐)</span>` : (d.missedMeals || 0) === 2 ? `<span class="sched-buff-tag" style="background:rgba(217,119,6,0.35);color:#fde68a;border-color:#f59e0b">${vt.icon('alert')} 饥饿 (${d.missedMeals}餐)</span>` : (d.missedMeals || 0) === 1 ? `<span class="sched-buff-tag" style="background:rgba(100,116,139,0.35);color:#e2e8f0">错过 1 餐</span>` : d.starvedHalf ? `<span class="sched-buff-tag" style="background:rgba(217,119,6,0.28);color:#fde68a">半饥饿</span>` : ''}</div>`
      : '';

    document.getElementById('dcTitle').innerHTML = `${d.legend ? `${vt.icon('star', 'ico-amber')}` : `${vt.icon('user')}`}<span>${d.name} · 居民档案</span>`;

    // Quick resident switcher in modal header
    const switcher = document.getElementById('dcSwitcher');
    if (switcher) {
      const sortedDwellers = [...state.dwellers].sort((a, b) => (b.legend ? 1 : 0) - (a.legend ? 1 : 0));
      switcher.innerHTML = sortedDwellers
        .map(item => `<button type="button" role="tab" aria-selected="${item.id === d.id ? 'true' : 'false'}" class="dc-switch-btn${item.id === d.id ? ' active' : ''}" data-dc-switch="${item.id}">${item.name}</button>`)
        .join('');
      switcher.querySelectorAll('[data-dc-switch]').forEach(btn => {
        btn.onclick = () => {
          const targetId = Number(btn.getAttribute('data-dc-switch'));
          if (targetId && targetId !== d.id) {
            sfx.click();
            openDwellerCard(targetId);
          }
        };
      });
      const activeSwitch = switcher.querySelector('.dc-switch-btn.active');
      if (activeSwitch && typeof activeSwitch.scrollIntoView === 'function') {
        activeSwitch.scrollIntoView({ inline: 'nearest', block: 'nearest' });
      }
    }

    const body = document.getElementById('dcBody');
    const estDps = (cs.atk * cs.atkSpeed * (1 + (cs.critRate / 100) * ((cs.critDmg - 100) / 100))).toFixed(1);
    const isCombatTab = dcCardTab === 'combat';
    body.innerHTML = `
      <div class="dc-split-row">
        <div class="dc-left-col">
          <div class="dc-portrait-stage${d.legend ? ' is-legend' : ''}" style="border-color:${d.legend ? '#facc15' : (d.gender === 'M' ? '#60a5fa' : '#f472b6')}">
            ${renderDwellerFullBodySVG(d)}
          </div>
          <div class="dc-left-right">
            <div class="dc-id-card">
              <div class="dc-name-row">
                <span class="dc-name">${d.legend ? '<span class="dc-star">★</span>' : ''}${d.name}</span>
              </div>
              <div class="dc-id-badges">
                <span class="dc-subline">${d.gender === 'M' ? '♂ 男' : '♀ 女'} · Lv.${d.level}</span>
                <span class="dc-happy">${vt.icon('smile')} ${Math.round(d.happy)}%</span>
              </div>
              <div class="dc-id-divider"></div>
              <div class="dc-loc-line">${loc}</div>
            </div>
            <div class="dc-stats-card">
              <div class="dc-stat-row">
                <span class="dc-stat-line dc-stat-hp">HP ${Math.round(d.hp)}/${d.maxHp}${d.rad > 0 ? ` · RAD ${Math.round(d.rad)}%` : ''}</span>
                <span class="dc-stat-line dc-stat-pct">${Math.round(hpPct)}%</span>
              </div>
              <div class="dc-hp-bar">
                <div class="dc-hp-fill" style="width:${hpPct}%"></div>
                ${radPct > 0 ? `<div class="dc-rad-fill" style="width:${radPct}%"></div>` : ''}
              </div>
              <div class="dc-stat-row">
                <span class="dc-stat-line dc-stat-exp">EXP ${Math.round(d.xp)}/${d.level * 50}</span>
              </div>
              <div class="dc-xp-bar" title="升级经验进度">
                <div class="dc-xp-fill" style="width:${xpPct}%"></div>
              </div>
              <div class="dc-stat-line dc-stat-drain">预计日耗: 粮 ${dayFood.toFixed(0)} · 水 ${dayWater.toFixed(0)}${d.missedMeals ? ` · 错餐 ${d.missedMeals}` : ''}</div>
              ${statusTagsHtml}
            </div>
          </div>
        </div>

        <div class="dc-special-card">
          <div class="dc-sp-head">
            <div class="dc-sp-heading">${isCombatTab ? `${vt.icon('sword', 'ico-amber')}<span>战斗属性</span>` : `${vt.icon('star', 'ico-amber')}<span>SPECIAL 属性</span>`}</div>
            <div class="dc-sp-controls" role="tablist" aria-label="属性面板切换">
              <button type="button" class="dc-sp-help-btn dc-sp-tab-btn${!isCombatTab ? ' active' : ''}" id="dcTabSpecialBtn" role="tab" aria-selected="${!isCombatTab ? 'true' : 'false'}" title="切换到 SPECIAL 属性">SPECIAL</button>
              <button type="button" class="dc-sp-help-btn dc-sp-tab-btn${isCombatTab ? ' active' : ''}" id="dcTabCombatBtn" role="tab" aria-selected="${isCombatTab ? 'true' : 'false'}" title="切换到战斗属性">战斗属性</button>
              <button type="button" class="dc-sp-help-btn${dcSpecialHelpOpen ? ' active' : ''}" id="dcSpHelpBtn" aria-expanded="${dcSpecialHelpOpen ? 'true' : 'false'}" aria-label="${isCombatTab ? '战斗属性说明' : 'SPECIAL 属性说明'}">?</button>
            </div>
          </div>
          ${dcSpecialHelpOpen ? (isCombatTab
            ? `<div class="dc-sp-help-box"><div><b>攻击</b>基础 + 武器 + 力量/武器加成</div><div><b>防御</b>物防抗实体伤，魔防抗能量伤</div><div><b>攻速</b>受敏捷与武器类型共同影响</div><div><b>暴击</b>受幸运影响，暴伤倍率结算</div></div>`
            : `<div class="dc-sp-help-box">${SPECIAL_KEYS.map(k => `<div><b>${k}</b>${SPECIAL_DESC[k]}</div>`).join('')}</div>`) : ''}
          ${isCombatTab ? `
            <div class="dc-combat-panel">
              <div class="dc-combat-hero">
                <div class="dc-ch-box atk">
                  <span class="dc-ch-lbl">${vt.icon('sword')} 攻击</span>
                  <b class="dc-ch-val">${cs.atk}</b>
                </div>
                <div class="dc-ch-box def">
                  <span class="dc-ch-lbl">${vt.icon('shield')} 防御 (物/魔)</span>
                  <b class="dc-ch-val">${cs.pdef}<span class="dc-ch-sep">/</span>${cs.mdef}</b>
                </div>
                <div class="dc-ch-box hp">
                  <span class="dc-ch-lbl">${vt.icon('medkit')} 生命</span>
                  <b class="dc-ch-val">${Math.round(d.hp)}<span class="dc-ch-sep">/</span>${d.maxHp}</b>
                </div>
              </div>
              <div class="dc-combat-panel-grid">
                <div class="dc-cbox"><span>${vt.icon('sparkles')} 攻击属性</span><b style="color:${tColor}">${cs.atkType}</b></div>
                <div class="dc-cbox"><span>${vt.icon('crosshair')} 攻击方式</span><b class="dc-range-tag ${rCls}">${cs.rangeType}</b></div>
                <div class="dc-cbox"><span>${vt.icon('bolt')} 攻击速度</span><b style="color:#6ee7b7">${cs.atkSpeed.toFixed(2)}次/s</b></div>
                <div class="dc-cbox"><span>${vt.icon('target')} 暴击率</span><b style="color:#f472b6">${cs.critRate}%</b></div>
                <div class="dc-cbox"><span>${vt.icon('flame')} 暴击伤害</span><b style="color:#fb923c">${cs.critDmg}%</b></div>
                <div class="dc-cbox"><span>${vt.icon('radiation')} 辐射占比</span><b style="color:${(d.rad || 0) > 0 ? '#f87171' : '#a3e635'}">${Math.round(d.rad || 0)}%</b></div>
              </div>
            </div>
            <div class="dc-sp-foot">
              <span>预计 DPS <b>${estDps}</b></span>
              <span>·</span>
              <span class="dc-sp-bonus">${w.name}</span>
            </div>
          ` : `
            <div class="dc-sp-content">
              <div class="dc-radar-wrap">${renderSpecialRadarSvg(radar)}</div>
              <div class="dc-sp-bars">
                ${radar.points.map(p => `
                  <div class="dc-sp-bar-row" title="${p.label}（${p.key}）：基础 ${p.base} / 含装备 ${p.eff}">
                    <span class="dc-sp-bar-lbl">${p.label}</span>
                    <div class="dc-sp-bar-track"><div class="dc-sp-bar-fill${p.boosted ? ' boosted' : ''}" style="width:${(p.eff / radar.maxStat) * 100}%"></div></div>
                    <span class="dc-sp-bar-val${p.boosted ? ' boosted' : ''}">${p.eff}</span>
                  </div>
                `).join('')}
              </div>
            </div>
            <div class="dc-sp-foot">
              <span>总属性 <b>${radar.totalEff}</b>/70</span>
              ${radar.totalBonus > 0 ? `<span>·</span><span class="dc-sp-bonus">装备加成 +${radar.totalBonus}</span>` : ''}
            </div>
          `}
        </div>
      </div>

      <div class="dc-gear-row dc-gear-row-full">
        <button type="button" class="dc-gear-slot slot-w" id="dcGearW">
          <span class="dc-gear-ico">${vt.gear('weapon', w.id, 'vt-ico-md')}</span>
          <span class="dc-gear-txt">
            <span class="dc-gear-lbl" style="display:block">武器</span>
            <span class="dc-gear-val" style="display:block;color:var(--amber)">${w.name}</span>
          </span>
        </button>
        <button type="button" class="dc-gear-slot slot-o" id="dcGearO">
          <span class="dc-gear-ico">${vt.gear('outfit', o.id, 'vt-ico-md')}</span>
          <span class="dc-gear-txt">
            <span class="dc-gear-lbl" style="display:block">服装</span>
            <span class="dc-gear-val" style="display:block;color:#34d399">${o.name}</span>
          </span>
        </button>
        <button type="button" class="dc-gear-slot slot-p" id="dcGearP">
          <span class="dc-gear-ico">${vt.gear('pet', pt.id, 'vt-ico-md')}</span>
          <span class="dc-gear-txt">
            <span class="dc-gear-lbl" style="display:block">宠物</span>
            <span class="dc-gear-val" style="display:block;color:#f472b6">${pt.name}</span>
          </span>
        </button>
        <button type="button" class="dc-gear-slot slot-x" id="dcGearX">
          <span class="dc-gear-ico">${vt.gear('other', ot.id, 'vt-ico-md')}</span>
          <span class="dc-gear-txt">
            <span class="dc-gear-lbl" style="display:block">其他</span>
            <span class="dc-gear-val" style="display:block;color:#38bdf8">${ot.name}</span>
          </span>
        </button>
      </div>

      ${(d.uniqueLook === 'seele' || d.name === '希儿') && d.uniqueLook !== 'dark_seele' && d.name !== '黑希儿' ? `
      <div class="seele-form-row">
        <span class="seele-form-lbl">${vt.icon('sparkles')} 形态切换：</span>
        ${[['01','蓝紫日常'],['02','表希儿·白裙'],['04','生死律装']].map(([id, lbl]) =>
          `<button type="button" class="seele-form-btn${(d.seeleForm || '01') === id ? ' active' : ''}" data-seele-form="${id}">${lbl}</button>`
        ).join('')}
      </div>` : ''}
      <div class="insp-btns dc-actions">
        <button class="insp-btn" id="dcBtnHeal" ${state.stim <= 0 || (!d.downed && d.hp >= d.maxHp) ? 'disabled' : ''} ${d.downed ? 'style="border-color:#ef4444;color:#fca5a5;"' : ''}>${d.downed ? `${vt.icon('medkit')} 急救` : `${vt.icon('syringe')} 治疗针`} (${state.stim})</button>
        <button class="insp-btn" id="dcBtnRad" ${(state.radaway || 0) <= 0 || (d.rad || 0) <= 0 ? 'disabled' : ''} style="border-color:#a3e635;color:#bef264;">${vt.icon('radiation')} 消辐宁 (${state.radaway || 0})</button>
        ${d.status === 'vault' ? `<button class="insp-btn warn" id="dcBtnAssign">${vt.icon('rotate')} 调派岗位</button>` : ''}
        ${d.status === 'vault' && !d.detained ? `<button class="insp-btn" id="dcBtnWaste">${vt.icon('compass')} 派去废土</button>` : ''}
        ${d.status === 'vault' && !d.detained && state.rooms.some(r => r.type === 'prison') ? `<button class="insp-btn danger" id="dcBtnDetain">${vt.icon('bars')} 关押禁闭</button>` : ''}
        ${d.status === 'vault' && d.detained ? `<button class="insp-btn" id="dcBtnRelease">${vt.icon('bars')} 解除禁闭</button>` : ''}
        ${d.status === 'door' ? `<button class="insp-btn" id="dcBtnAccept">${vt.icon('check')} 接收居民</button>` : ''}
      </div>
    `;

    const tabSpBtn = document.getElementById('dcTabSpecialBtn');
    const tabCbBtn = document.getElementById('dcTabCombatBtn');
    if (tabSpBtn) {
      tabSpBtn.onclick = () => {
        if (dcCardTab === 'special') return;
        sfx.click();
        dcCardTab = 'special';
        openDwellerCard(d.id);
      };
    }
    if (tabCbBtn) {
      tabCbBtn.onclick = () => {
        if (dcCardTab === 'combat') return;
        sfx.click();
        dcCardTab = 'combat';
        openDwellerCard(d.id);
      };
    }

    const spHelpBtn = document.getElementById('dcSpHelpBtn');
    if (spHelpBtn) {
      spHelpBtn.onclick = () => {
        sfx.click();
        dcSpecialHelpOpen = !dcSpecialHelpOpen;
        openDwellerCard(d.id);
      };
    }

    body.querySelectorAll('[data-seele-form]').forEach(btn => {
      btn.onclick = () => { sfx.click(); setSeeleForm(btn.getAttribute('data-seele-form')); };
    });
    document.getElementById('dcGearW').onclick = () => openGearModal(d.id, 'weapon');
    document.getElementById('dcGearO').onclick = () => openGearModal(d.id, 'outfit');
    document.getElementById('dcGearP').onclick = () => openGearModal(d.id, 'pet');
    document.getElementById('dcGearX').onclick = () => openGearModal(d.id, 'other');
    document.getElementById('dcBtnHeal').onclick = () => { healDweller(d); openDwellerCard(d.id); };
    const bRad = document.getElementById('dcBtnRad');
    if (bRad) bRad.onclick = () => { useRadAway(d); openDwellerCard(d.id); };
    const bAs = document.getElementById('dcBtnAssign');
    if (bAs) bAs.onclick = () => {
      selectedDwellerId = d.id; buildType = null;
      modal.classList.remove('show');
      document.getElementById('buildDrawer').classList.remove('show');
      closeInspector(); toast(`已选中 ${d.name}，点击任意房间调派`); updateUI();
    };
    const bWs = document.getElementById('dcBtnWaste');
    if (bWs) bWs.onclick = () => {
      modal.classList.remove('show');
      if (!wasteSquadIds.includes(d.id) && d.status === 'vault' && !d.detained && !d.downed) {
        if (wasteSquadIds.length >= 5) wasteSquadIds.shift();
        wasteSquadIds.push(d.id);
      }
      wasteTab = 'dispatch';
      openWasteModal();
    };
    const bDet = document.getElementById('dcBtnDetain');
    if (bDet) bDet.onclick = () => {
      if (detainDwellerInPrison(d, '手动禁闭隔离')) openDwellerCard(d.id);
    };
    const bRel = document.getElementById('dcBtnRelease');
    if (bRel) bRel.onclick = () => {
      releaseDwellerFromPrison(d);
      openDwellerCard(d.id);
    };
    const bAc = document.getElementById('dcBtnAccept');
    if (bAc) bAc.onclick = () => {
      acceptVisitor(d);
      modal.classList.remove('show');
    };

    modal.classList.add('show');
  }

  // ==================== GEAR MODAL ====================
  let gearTargetCategory = 'weapon';
  function openGearModal(dwellerId, category = 'weapon') {
    gearTargetDwellerId = dwellerId;
    gearTargetCategory = category;
    const d = state.dwellers.find(x => x.id === dwellerId);
    if (!d) return;
    const list = document.getElementById('gearList');
    const titleEl = document.getElementById('gearTitle');

    const tabsMeta = [
      { id: 'weapon', label: '武器', icon: 'gun', cnt: (state.invWeapons || []).length },
      { id: 'outfit', label: '服装', icon: 'shirt', cnt: (state.invOutfits || []).length },
      { id: 'pet', label: '宠物', icon: 'paw', cnt: (state.invPets || []).length },
      { id: 'other', label: '饰品', icon: 'tag', cnt: (state.invOthers || []).length },
    ];
    const tabsHtml = `<div class="gear-tabs">${tabsMeta.map(t => `<button type="button" class="gear-tab${category === t.id ? ' active' : ''}" data-gcat="${t.id}">${vt.icon(t.icon)} ${t.label} (${t.cnt})</button>`).join('')}</div>`;

    const deltaTag = (diff, label = '') => {
      if (!diff) return '';
      const cls = diff > 0 ? 'up' : 'dn';
      const sign = diff > 0 ? '+' : '';
      return ` <span class="gear-delta ${cls}">(${label}${sign}${diff})</span>`;
    };

    let curHtml = '';
    let invHtml = '';
    let invCount = 0;

    if (category === 'weapon') {
      const cur = getWeapon(d.weapon);
      titleEl.innerHTML = `${vt.icon('gun')} ${d.name} · 装备配装`;
      curHtml = `
        <div class="gear-cur-showcase">
          <div class="gear-cur-ico">${vt.gear('weapon', cur.id)}</div>
          <div class="gear-cur-name">${cur.name}</div>
          <div class="gear-cur-meta">${cur.atkType} · 攻 ${cur.dmg} · 暴 +${cur.crit}% · 暴伤 +${cur.cdmg}%</div>
          ${d.weapon !== 'fist' ? `<button type="button" class="insp-btn danger" style="width:100%" data-unw="1">卸下放回背包</button>` : `<span style="font-size:10.5px;color:var(--muted)">默认装备</span>`}
        </div>`;
      const uniqueW = [...new Set(state.invWeapons || [])];
      invCount = (state.invWeapons || []).length;
      invHtml = uniqueW.map(wid => {
        const w = getWeapon(wid);
        const cnt = state.invWeapons.filter(x => x === wid).length;
        return `<div class="gear-item-card">
          <div class="gear-item-top">
            <span class="gear-item-ico">${vt.gear('weapon', w.id)}</span>
            <span class="gear-item-name">${w.name}</span>
            <span class="gear-item-cnt">×${cnt}</span>
          </div>
          <div class="gear-item-stats">${w.atkType} · 攻 ${w.dmg}${deltaTag(w.dmg - cur.dmg)} · 暴+${w.crit}%</div>
          <button type="button" class="insp-btn" data-eqw="${wid}">装备</button>
        </div>`;
      }).join('') || `<div class="gear-empty">背包里暂时没有闲置武器<br>开启「午餐盒」或派遣小队前往「废土」可获取新武器</div>`;
    } else if (category === 'outfit') {
      const cur = getOutfit(d.outfit);
      const curB = Object.entries(cur.bonus).map(([k, v]) => `${k}+${v}`).join(' ') || '无属性加成';
      titleEl.innerHTML = `${vt.icon('shirt')} ${d.name} · 装备配装`;
      curHtml = `
        <div class="gear-cur-showcase" style="border-color:rgba(52,211,153,0.45)">
          <div class="gear-cur-ico" style="background:rgba(16,185,129,0.12);border-color:rgba(52,211,153,0.4)">${vt.gear('outfit', cur.id)}</div>
          <div class="gear-cur-name">${cur.name}</div>
          <div class="gear-cur-meta">${curB}<br>物防 +${cur.pdef || 0} · 魔防 +${cur.mdef || 0}</div>
          ${d.outfit !== 'vault' ? `<button type="button" class="insp-btn danger" style="width:100%" data-uno="1">卸下放回背包</button>` : `<span style="font-size:10.5px;color:var(--muted)">默认服装</span>`}
        </div>`;
      const uniqueO = [...new Set(state.invOutfits || [])];
      invCount = (state.invOutfits || []).length;
      invHtml = uniqueO.map(oid => {
        const o = getOutfit(oid);
        const cnt = state.invOutfits.filter(x => x === oid).length;
        const bstr = Object.entries(o.bonus).map(([k, v]) => `${k}+${v}`).join(' ') || '无加成';
        return `<div class="gear-item-card">
          <div class="gear-item-top">
            <span class="gear-item-ico">${vt.gear('outfit', o.id)}</span>
            <span class="gear-item-name">${o.name}</span>
            <span class="gear-item-cnt">×${cnt}</span>
          </div>
          <div class="gear-item-stats">${bstr} · 防 ${o.pdef || 0}/${o.mdef || 0}${deltaTag((o.pdef || 0) + (o.mdef || 0) - ((cur.pdef || 0) + (cur.mdef || 0)), '总防')}</div>
          <button type="button" class="insp-btn" data-eqo="${oid}">穿戴</button>
        </div>`;
      }).join('') || `<div class="gear-empty">背包里暂时没有闲置服装<br>开启「午餐盒」或派遣小队前往「废土」可获取新服装</div>`;
    } else if (category === 'pet') {
      const cur = getPet(d.pet);
      titleEl.innerHTML = `${vt.icon('paw')} ${d.name} · 装备配装`;
      curHtml = `
        <div class="gear-cur-showcase" style="border-color:rgba(244,114,182,0.45)">
          <div class="gear-cur-ico" style="background:rgba(244,114,182,0.12);border-color:rgba(244,114,182,0.4)">${vt.gear('pet', cur.id)}</div>
          <div class="gear-cur-name">${cur.name}</div>
          <div class="gear-cur-meta">${cur.desc || '未携带宠物'}</div>
          ${d.pet && d.pet !== 'none' ? `<button type="button" class="insp-btn danger" style="width:100%" data-unp="1">放回背包</button>` : `<span style="font-size:10.5px;color:var(--muted)">未携带</span>`}
        </div>`;
      const uniqueP = [...new Set(state.invPets || [])];
      invCount = (state.invPets || []).length;
      invHtml = uniqueP.map(pid => {
        const pt = getPet(pid);
        const cnt = state.invPets.filter(x => x === pid).length;
        return `<div class="gear-item-card">
          <div class="gear-item-top">
            <span class="gear-item-ico">${vt.gear('pet', pt.id)}</span>
            <span class="gear-item-name">${pt.name}</span>
            <span class="gear-item-cnt">×${cnt}</span>
          </div>
          <div class="gear-item-stats">${pt.desc}</div>
          <button type="button" class="insp-btn" data-eqp="${pid}">携带</button>
        </div>`;
      }).join('') || `<div class="gear-empty">背包里暂时没有闲置宠物<br>开启「午餐盒」或探索深层区域有机会获取宠物</div>`;
    } else {
      const cur = getOther(d.other);
      titleEl.innerHTML = `${vt.icon('tag')} ${d.name} · 装备配装`;
      curHtml = `
        <div class="gear-cur-showcase" style="border-color:rgba(56,189,248,0.45)">
          <div class="gear-cur-ico" style="background:rgba(56,189,248,0.12);border-color:rgba(56,189,248,0.4)">${vt.gear('other', cur.id)}</div>
          <div class="gear-cur-name">${cur.name}</div>
          <div class="gear-cur-meta">${cur.desc || '未佩戴饰品'}</div>
          ${d.other && d.other !== 'none' ? `<button type="button" class="insp-btn danger" style="width:100%" data-unx="1">卸下放回背包</button>` : `<span style="font-size:10.5px;color:var(--muted)">未佩戴</span>`}
        </div>`;
      const uniqueX = [...new Set(state.invOthers || [])];
      invCount = (state.invOthers || []).length;
      invHtml = uniqueX.map(xid => {
        const ox = getOther(xid);
        const cnt = state.invOthers.filter(x => x === xid).length;
        return `<div class="gear-item-card">
          <div class="gear-item-top">
            <span class="gear-item-ico">${vt.gear('other', ox.id)}</span>
            <span class="gear-item-name">${ox.name}</span>
            <span class="gear-item-cnt">×${cnt}</span>
          </div>
          <div class="gear-item-stats">${ox.desc}</div>
          <button type="button" class="insp-btn" data-eqx="${xid}">佩戴</button>
        </div>`;
      }).join('') || `<div class="gear-empty">背包里暂时没有闲置饰品<br>开启「午餐盒」或探索「废土」可获取饰品</div>`;
    }

    const csNow = getCombatStats(d);
    list.innerHTML = `${tabsHtml}
      <div class="gear-split">
        <div class="gear-current-pane">
          <div class="gear-dw-head">
            <b style="color:${d.legend ? '#facc15' : '#f8fafc'}">${d.legend ? '★ ' : ''}${d.name} <span style="color:var(--muted);font-weight:700">Lv.${d.level}</span></b>
            <span style="font-family:var(--font-mono);font-size:10.5px;color:#34d399">HP ${Math.round(d.hp)}/${d.maxHp}</span>
          </div>
          ${curHtml}
          <div style="margin-top:auto;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px;font-family:var(--font-mono);font-size:10px;text-align:center">
            <div style="background:#0d1526;border:1px solid rgba(148,163,184,0.18);border-radius:5px;padding:3px 2px"><div style="color:var(--muted);font-size:8.5px">攻击</div><b style="color:var(--amber)">${csNow.atk}</b></div>
            <div style="background:#0d1526;border:1px solid rgba(148,163,184,0.18);border-radius:5px;padding:3px 2px"><div style="color:var(--muted);font-size:8.5px">物防</div><b style="color:#7dd3fc">${csNow.pdef}</b></div>
            <div style="background:#0d1526;border:1px solid rgba(148,163,184,0.18);border-radius:5px;padding:3px 2px"><div style="color:var(--muted);font-size:8.5px">魔防</div><b style="color:#c4b5fd">${csNow.mdef}</b></div>
          </div>
        </div>
        <div class="gear-inv-wrap">
          <div class="gear-inv-head">
            <span>仓库可用${category === 'weapon' ? '武器' : category === 'outfit' ? '服装' : category === 'pet' ? '宠物' : '饰品'}</span>
            <span style="font-family:var(--font-mono)">共 ${invCount} 件</span>
          </div>
          <div class="gear-inv-grid">${invHtml}</div>
        </div>
      </div>`;

    list.querySelectorAll('[data-gcat]').forEach(b => b.addEventListener('click', () => {
      sfx.click();
      openGearModal(dwellerId, b.dataset.gcat);
    }));

    const unw = list.querySelector('[data-unw]');
    if (unw) unw.addEventListener('click', () => {
      state.invWeapons.push(d.weapon); d.weapon = 'fist';
      sfx.click(); toast('已卸下武器并放回背包'); openGearModal(dwellerId, 'weapon'); saveGame();
    });
    const uno = list.querySelector('[data-uno]');
    if (uno) uno.addEventListener('click', () => {
      state.invOutfits.push(d.outfit); d.outfit = 'vault';
      sfx.click(); toast('已卸下服装并放回背包'); openGearModal(dwellerId, 'outfit'); saveGame();
    });
    const unp = list.querySelector('[data-unp]');
    if (unp) unp.addEventListener('click', () => {
      state.invPets.push(d.pet); d.pet = 'none';
      d.maxHp = 100 + (d.level - 1) * 10; d.hp = Math.min(d.maxHp, d.hp);
      sfx.click(); toast('已将宠物放回背包'); openGearModal(dwellerId, 'pet'); saveGame();
    });

    list.querySelectorAll('[data-eqw]').forEach(b => b.addEventListener('click', () => {
      const wid = b.dataset.eqw;
      const idx = state.invWeapons.indexOf(wid);
      if (idx === -1) return;
      state.invWeapons.splice(idx, 1);
      if (d.weapon && d.weapon !== 'fist') state.invWeapons.push(d.weapon);
      d.weapon = wid; sfx.click(); toast(`已装备 ${getWeapon(wid).name}`);
      openGearModal(dwellerId, 'weapon'); saveGame();
    }));
    list.querySelectorAll('[data-eqo]').forEach(b => b.addEventListener('click', () => {
      const oid = b.dataset.eqo;
      const idx = state.invOutfits.indexOf(oid);
      if (idx === -1) return;
      state.invOutfits.splice(idx, 1);
      if (d.outfit && d.outfit !== 'vault') state.invOutfits.push(d.outfit);
      d.outfit = oid; sfx.click(); toast(`已穿戴 ${getOutfit(oid).name}`);
      openGearModal(dwellerId, 'outfit'); saveGame();
    }));
    list.querySelectorAll('[data-eqp]').forEach(b => b.addEventListener('click', () => {
      const pid = b.dataset.eqp;
      const idx = state.invPets.indexOf(pid);
      if (idx === -1) return;
      state.invPets.splice(idx, 1);
      if (d.pet && d.pet !== 'none') state.invPets.push(d.pet);
      d.pet = pid;
      const np = getPet(pid);
      d.maxHp = 100 + (d.level - 1) * 10 + (np.hp || 0);
      d.hp = Math.min(d.maxHp, d.hp + (np.hp || 0));
      d.happy = Math.min(100, d.happy + (np.happy || 0));
      sfx.collect(); toast(`${d.name} 已携带 ${np.name}！`);
      openGearModal(dwellerId, 'pet'); saveGame();
    }));

    const unx = list.querySelector('[data-unx]');
    if (unx) unx.addEventListener('click', () => {
      state.invOthers.push(d.other); d.other = 'none';
      sfx.click(); toast('已卸下饰品并放回背包'); openGearModal(dwellerId, 'other'); saveGame();
    });
    list.querySelectorAll('[data-eqx]').forEach(b => b.addEventListener('click', () => {
      const xid = b.dataset.eqx;
      const idx = state.invOthers.indexOf(xid);
      if (idx === -1) return;
      state.invOthers.splice(idx, 1);
      if (d.other && d.other !== 'none') state.invOthers.push(d.other);
      d.other = xid;
      const no = getOther(xid);
      d.maxHp = 100 + (d.level - 1) * 10 + (getPet(d.pet).hp || 0) + (no.hp || 0);
      d.hp = Math.min(d.maxHp, d.hp + (no.hp || 0));
      d.happy = Math.min(100, d.happy + (no.happy || 0));
      sfx.collect(); toast(`${d.name} 已佩戴 ${no.name}！`);
      openGearModal(dwellerId, 'other'); saveGame();
    }));
    document.getElementById('gearModal').classList.add('show');
  }

  // PRD9-04: Unified helicopter trigger for both 3D rig and 2D silhouette animation
  function triggerVaultHelicopter(reason = 'delivery', force = false) {
    const nowSec = performance.now() / 1000;
    const cooled = force || (heli2d.phase === 'idle' && (nowSec - heli2d.lastTriggerAt) >= HELICOPTER_CONFIG.cooldownSec);
    let ok3d = false;
    if (typeof triggerHelicopterEvent === 'function') {
      ok3d = Boolean(triggerHelicopterEvent(reason, force));
    }
    if (cooled || ok3d) {
      heli2d.phase = 'approach';
      heli2d.timer = 0;
      heli2d.reason = reason;
      heli2d.lastTriggerAt = nowSec;
      const hb = document.getElementById('heliBanner');
      if (hb) {
        const lbl = reason === 'visitor' ? '新居民抵达' : (reason === 'lunchbox' ? '补给空投' : (reason === 'caravan' ? '商队物资' : '飞行演示'));
        hb.textContent = `🚁 补给直升机正在降落 · ${lbl}`;
        hb.classList.add('show');
      }
      return true;
    }
    return false;
  }

  function stepHeli2D(rawDt) {
    if (heli2d.phase === 'idle') return;
    heli2d.timer += rawDt;
    if (heli2d.phase === 'approach' && heli2d.timer >= 3.2) {
      heli2d.phase = 'landed';
      heli2d.timer = 0;
      const door = state?.rooms?.find(r => r.type === 'door');
      if (door) {
        const c = roomCenterWorld(door);
        const msg = heli2d.reason === 'visitor' ? '+新居民抵达' : '+补给投送';
        addFloater(c.x, layout.groundY - layout.cellH - 18, msg, '#7dd3fc');
      }
    } else if (heli2d.phase === 'landed' && heli2d.timer >= 7.0) {
      heli2d.phase = 'depart';
      heli2d.timer = 0;
    } else if (heli2d.phase === 'depart' && heli2d.timer >= 3.4) {
      heli2d.phase = 'idle';
      heli2d.timer = 0;
      document.getElementById('heliBanner')?.classList.remove('show');
    }
  }

  function drawHeli2DSilhouette() {
    if (heli2d.phase === 'idle') return;
    const door = state?.rooms?.find(r => r.type === 'door');
    const padX = layout.x0 + ((door ? (door.col + (door.width || 3) + 2.4) : 5.4) * layout.cellW);
    const padY = layout.groundY - layout.cellH * 0.92 - 22;
    let hx = padX, hy = padY, tilt = 0, rotorSpan = 34;
    if (heli2d.phase === 'approach') {
      const p = clamp(heli2d.timer / 3.2, 0, 1);
      const ease = 1 - Math.pow(1 - p, 3);
      hx = padX + 260 * (1 - ease);
      hy = padY - 120 * (1 - ease);
      tilt = -0.14 * (1 - ease);
      rotorSpan = 32 + Math.sin(globalT * 42) * 8;
    } else if (heli2d.phase === 'landed') {
      hx = padX;
      hy = padY + 4;
      tilt = 0;
      rotorSpan = 32 + Math.sin(globalT * 14) * 5;
    } else if (heli2d.phase === 'depart') {
      const p = clamp(heli2d.timer / 3.4, 0, 1);
      const ease = p * p;
      hx = padX - 280 * ease;
      hy = padY - 135 * ease;
      tilt = 0.16 * ease;
      rotorSpan = 32 + Math.sin(globalT * 48) * 9;
    }
    ctx.save();
    ctx.translate(hx, hy);
    ctx.rotate(tilt);
    // Landing skids
    ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-18, 13); ctx.lineTo(18, 13); ctx.moveTo(-9, 7); ctx.lineTo(-10, 13); ctx.moveTo(9, 7); ctx.lineTo(10, 13); ctx.stroke();
    // Tail boom & fin
    ctx.fillStyle = '#1e3a8a';
    ctx.fillRect(-38, -2, 24, 5);
    ctx.fillRect(-40, -10, 5, 11);
    // Fuselage
    ctx.beginPath(); ctx.roundRect(-16, -9, 34, 17, 7); ctx.fill();
    ctx.strokeStyle = '#facc15'; ctx.lineWidth = 1.4; ctx.stroke();
    // Cockpit glass
    ctx.fillStyle = 'rgba(125,211,252,0.85)';
    ctx.beginPath(); ctx.roundRect(4, -6, 12, 9, 4); ctx.fill();
    // Nav beacon
    ctx.fillStyle = Math.sin(globalT * 10) > 0 ? '#ef4444' : '#7f1d1d';
    ctx.beginPath(); ctx.arc(-38, -11, 2.5, 0, Math.PI * 2); ctx.fill();
    // Main rotor
    ctx.fillStyle = '#e2e8f0'; ctx.fillRect(-2, -14, 4, 6);
    ctx.strokeStyle = 'rgba(226,232,240,0.88)'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(-rotorSpan, -14); ctx.lineTo(rotorSpan, -14); ctx.stroke();
    ctx.restore();
  }

  // PRD9-05: Overlay Legend & Rendering
  function updateOverlayLegendUI() {
    const leg = document.getElementById('overlayLegend');
    const txt = document.getElementById('ovLegendText');
    const actBtn = document.getElementById('btnOverlayAction');
    const chipTemp = document.getElementById('chipTemp');
    const pillPower = document.getElementById('pillPower');
    if (chipTemp) chipTemp.classList.toggle('overlay-active', overlayMode === 'temp');
    if (pillPower) pillPower.classList.toggle('overlay-active', overlayMode === 'power');
    if (!leg || !txt || !actBtn) return;
    if (overlayMode === 'none') {
      leg.classList.remove('show');
      return;
    }
    leg.classList.add('show');
    if (overlayMode === 'temp') {
      txt.innerHTML = [
        ['#0e7490', '严寒<12°C'],
        ['#38bdf8', '偏冷12-18'],
        ['#84cc16', '舒适18-26'],
        ['#f97316', '偏热26-32'],
        ['#dc2626', '过热>32°C'],
      ].map(([c, l]) => `<span class="ov-leg-swatch"><i style="background:${c}"></i>${l}</span>`).join('');
      actBtn.textContent = '定位温控室';
      actBtn.onclick = () => {
        const hvacRm = state?.rooms?.find(r => r.type === 'hvac');
        if (hvacRm) { focusRoomInView(hvacRm); selectedRoomId = hvacRm.id; renderInspector(); }
        else toast('尚未建造温控室，可在建造栏中建造', 'warn');
      };
    } else {
      txt.innerHTML = [
        ['#eab308', '发电房'],
        ['#22d3ee', '正常运行'],
        ['#f59e0b', '高耗工业'],
        ['#ef4444', '拉闸/断电'],
      ].map(([c, l]) => `<span class="ov-leg-swatch"><i style="background:${c}"></i>${l}</span>`).join('');
      actBtn.textContent = '打开电网面板';
      actBtn.onclick = () => { openPowerGridModal(); };
    }
  }

  function setOverlayMode(nextMode) {
    overlayMode = (overlayMode === nextMode) ? 'none' : nextMode;
    sfx.click();
    updateOverlayLegendUI();
  }

  function drawHeatmapOverlay() {
    if (overlayMode === 'none' || !state?.rooms) return;
    const { x0, groundY, cellW, cellH } = layout;
    const baseTemp = coreRules.ensureVaultTempState(state);

    if (overlayMode === 'power') {
      // Draw subtle vertical power bus lines from generator rooms to powered rooms
      const genRooms = state.rooms.filter(r => r.type === 'power' && !r.manualOff);
      const busCols = genRooms.length ? genRooms.map(g => x0 + (g.col + (g.width || 1) * 0.5) * cellW) : [x0 + 3.5 * cellW];
      const busX = busCols[0];
      const minY = groundY;
      let maxY = groundY;
      for (const r of state.rooms) {
        if (r.type === 'elevator') continue;
        const ry = r.row === 0 ? groundY - cellH * 0.44 : groundY + (r.row - 0.5) * cellH;
        if (ry > maxY) maxY = ry;
      }
      ctx.save();
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.36)';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(busX, minY); ctx.lineTo(busX, maxY); ctx.stroke();
      for (const r of state.rooms) {
        if (r.type === 'elevator') continue;
        const rx = x0 + (r.col + (r.width || 1) * 0.5) * cellW;
        const ry = r.row === 0 ? groundY - cellH * 0.44 : groundY + (r.row - 0.5) * cellH;
        const st = getRoomPowerStatusNow(r);
        ctx.strokeStyle = st === 'on'
          ? 'rgba(34,211,238,0.28)'
          : st === 'autoOff'
            ? 'rgba(148,163,184,0.32)'
            : 'rgba(248,113,113,0.34)';
        ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(busX, ry); ctx.lineTo(rx, ry); ctx.stroke();
      }
      ctx.restore();
    }

    for (const r of state.rooms) {
      if (r.type === 'elevator') continue;
      const x = x0 + r.col * cellW;
      const y = r.row === 0 ? groundY - cellH * 0.88 : groundY + (r.row - 1) * cellH;
      const w = (r.width || 1) * cellW;
      const h = r.row === 0 ? cellH * 0.88 : cellH;
      const pSt = getRoomPowerStatusNow(r);
      const isPow = pSt === 'on' || r.type === 'power' || r.type === 'door';

      ctx.save();
      if (overlayMode === 'temp') {
        const microT = coreRules.computeRoomMicroTemp(baseTemp, r, isPow);
        const st = coreRules.getTempOverlayStyle(microT);
        ctx.fillStyle = st.fill;
        ctx.fillRect(x + 2, y + 2, w - 4, h - 4);
        ctx.strokeStyle = st.border;
        ctx.lineWidth = 1.8;
        ctx.strokeRect(x + 2, y + 2, w - 4, h - 4);
        ctx.fillStyle = 'rgba(11,15,25,0.62)';
        ctx.fillRect(x + w * 0.5 - 30, y + h * 0.5 - 10, 60, 20);
        ctx.fillStyle = st.text;
        ctx.font = 'bold 12px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${st.icon}${microT.toFixed(1)}°C`, x + w * 0.5, y + h * 0.5 + 0.5);
      } else {
        const kind = coreRules.classifyPowerOverlayRoom(r, pSt);
        let fill = 'rgba(34,211,238,0.18)', border = 'rgba(34,211,238,0.78)', txtCol = '#cffafe', label = '';
        if (kind === 'generator') {
          fill = 'rgba(234,179,8,0.34)'; border = '#facc15'; txtCol = '#fef9c3';
          const genPh = getRoomProdPerHourLive(r);
          label = `+${genPh.toFixed(1)}/h`;
        } else if (kind === 'highLoad') {
          fill = 'rgba(245,158,11,0.28)'; border = '#fb923c'; txtCol = '#ffedd5';
          const dr = coreRules.getRoomPowerDrainPerHour(r, getDwellersInRoom(r.id).length, getRoomPowerContextNow(r));
          label = `-${dr.toFixed(1)}/h`;
        } else if (kind === 'off') {
          fill = 'rgba(127,29,29,0.42)'; border = '#f87171'; txtCol = '#fecaca';
          label = '⚡断电';
          ctx.setLineDash([5, 3]);
        } else if (kind === 'standby') {
          fill = 'rgba(100,116,139,0.20)'; border = 'rgba(148,163,184,0.68)'; txtCol = '#cbd5e1';
          label = '待机';
        } else {
          const dr = coreRules.getRoomPowerDrainPerHour(r, getDwellersInRoom(r.id).length, getRoomPowerContextNow(r));
          label = dr > 0.05 ? `-${dr.toFixed(1)}/h` : '待机';
        }
        ctx.fillStyle = fill;
        ctx.fillRect(x + 2, y + 2, w - 4, h - 4);
        ctx.strokeStyle = border;
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 2, y + 2, w - 4, h - 4);
        ctx.setLineDash([]);
        ctx.fillStyle = 'rgba(11,15,25,0.68)';
        ctx.fillRect(x + w * 0.5 - 28, y + h * 0.5 - 9, 56, 18);
        ctx.fillStyle = txtCol;
        ctx.font = 'bold 10.5px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, x + w * 0.5, y + h * 0.5 + 0.5);
      }
      ctx.restore();
    }
  }

  // PRD9-06: Lightweight extreme-temperature edge snow/ember particle renderer (dormant in 14-29°C)
  function stepAndDrawTempParticles(rawDt) {
    const curTemp = state ? coreRules.ensureVaultTempState(state) : 22;
    const mode = coreRules.getTempParticleMode(curTemp);
    if (!tempFx.canvas) {
      tempFx.canvas = document.getElementById('tempParticleCanvas');
      tempFx.ctx = tempFx.canvas ? tempFx.canvas.getContext('2d') : null;
    }
    const c = tempFx.canvas, pctx = tempFx.ctx;
    if (!c || !pctx) return;

    const targetFade = mode === 'none' ? 0 : 1;
    tempFx.fade += (targetFade - tempFx.fade) * Math.min(1, rawDt * 2.5);
    if (tempFx.fade < 0.01 && mode === 'none') {
      if (tempFx.particles.length) {
        tempFx.particles.length = 0;
        pctx.clearRect(0, 0, c.width, c.height);
      }
      tempFx.mode = 'none';
      return;
    }

    const cw = Math.max(1, c.clientWidth || window.innerWidth);
    const ch = Math.max(1, c.clientHeight || window.innerHeight);
    if (c.width !== cw || c.height !== ch) {
      c.width = cw;
      c.height = ch;
    }
    if (tempFx.mode !== mode && mode !== 'none') {
      tempFx.mode = mode;
      tempFx.particles.length = 0;
    }
    const intensity = tempFx.mode === 'snow'
      ? clamp((TEMP_OVERLAY_CONFIG.snowThresholdC - curTemp) / 8 + 0.45, 0.45, 1)
      : clamp((curTemp - TEMP_OVERLAY_CONFIG.emberThresholdC) / 8 + 0.45, 0.45, 1);
    const maxP = Math.min(TEMP_OVERLAY_CONFIG.maxParticles, Math.max(8, Math.round(TEMP_OVERLAY_CONFIG.maxParticles * intensity)));
    while (tempFx.particles.length < maxP) {
      const edgeLeft = Math.random() < 0.5;
      const px = tempFx.mode === 'snow'
        ? (Math.random() < 0.55 ? (edgeLeft ? Math.random() * cw * 0.22 : cw - Math.random() * cw * 0.22) : Math.random() * cw)
        : (edgeLeft ? Math.random() * cw * 0.30 : cw - Math.random() * cw * 0.30);
      const py = Math.random() * ch;
      tempFx.particles.push({
        x: px,
        y: py,
        vx: tempFx.mode === 'snow' ? rand(-12, 12) : rand(-16, 16),
        vy: tempFx.mode === 'snow' ? rand(22, 52) : rand(-56, -26),
        r: tempFx.mode === 'snow' ? rand(1.4, 3.0) : rand(1.2, 2.6),
        a: rand(0.35, 0.85),
      });
    }
    if (tempFx.particles.length > maxP) tempFx.particles.length = maxP;

    pctx.clearRect(0, 0, cw, ch);
    for (const p of tempFx.particles) {
      p.x += p.vx * rawDt;
      p.y += p.vy * rawDt;
      if (tempFx.mode === 'snow') {
        p.x += Math.sin(globalT * 2 + p.y * 0.03) * 10 * rawDt;
        if (p.y > ch + 6) { p.y = -6; p.x = Math.random() * cw; }
        if (p.x < -6) p.x = cw + 6;
        if (p.x > cw + 6) p.x = -6;
        pctx.fillStyle = `rgba(224,242,254,${(p.a * tempFx.fade).toFixed(2)})`;
        pctx.beginPath(); pctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); pctx.fill();
      } else {
        p.x += Math.sin(globalT * 4 + p.y * 0.05) * 14 * rawDt;
        if (p.y < -6) { p.y = ch + 6; p.x = Math.random() < 0.5 ? Math.random() * cw * 0.35 : cw - Math.random() * cw * 0.35; }
        pctx.fillStyle = `rgba(251,146,60,${(p.a * tempFx.fade).toFixed(2)})`;
        pctx.beginPath(); pctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); pctx.fill();
      }
    }
  }

  // ==================== SIM ====================
  function stepSim(dt) {
    globalT += dt;
    stepHeli2D(Math.min(0.25, Math.max(0, dt)));
    if (cameraShake > 0) cameraShake = Math.max(0, cameraShake - dt * 26);
    if (doorOpenAnim > 0) doorOpenAnim = Math.max(0, doorOpenAnim - dt * 0.45);

    // ambient desert dust
    if (dust.length < 28) {
      dust.push({ x: rand(0, layout.canvasW), y: rand(12, layout.groundY - 4), vx: rand(14, 34), s: rand(1, 2.6), a: rand(0.2, 0.55) });
    }
    for (const d of dust) {
      d.x += d.vx * dt;
      if (d.x > layout.canvasW + 10) { d.x = -10; d.y = rand(12, layout.groundY - 4); }
    }

    for (let i = floaters.length - 1; i >= 0; i--) {
      const f = floaters[i]; f.life += dt; f.y -= dt * 28;
      if (f.life >= f.maxLife) floaters.splice(i, 1);
    }
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i]; p.life += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 190 * dt;
      if (p.life >= p.maxLife) particles.splice(i, 1);
    }
    for (let i = tracers.length - 1; i >= 0; i--) {
      tracers[i].life += dt;
      if (tracers[i].life >= tracers[i].maxLife) tracers.splice(i, 1);
    }
    for (let i = mergeShockwaves.length - 1; i >= 0; i--) {
      const s = mergeShockwaves[i]; s.life += dt; s.r += (s.maxR - s.r) * dt * 8;
      if (s.life >= 0.45) mergeShockwaves.splice(i, 1);
    }

    if (!started || speed === 0) return;
    const sdt = dt * speed;
    timeAcc += sdt;

    if ((state.caravanCooldownSec || 0) > 0) {
      state.caravanCooldownSec = Math.max(0, state.caravanCooldownSec - sdt);
    }
    const fcTick = coreRules.stepForecourtCaravan(state, sdt, getMaxResources(), coreRules.getMaxMaterials(state));
    if (fcTick.arrived) {
      if (fcTick.autoPurchased.length) {
        const msg = fcTick.autoPurchased.map(b => `${b.label}+${b.amount}`).join(' · ');
        toast(`商队抵港 · 自动补给：${msg}`, 'ok');
        progressQuest('caravan', 1);
        sfx.upgrade();
      } else {
        toast('商队已停靠物资装卸区，可快捷补给', 'info');
      }
      if (document.getElementById('forecourtModal')?.classList.contains('show')) renderForecourtModal();
      updateUI();
      saveGame();
    } else if (fcTick.departed) {
      if (document.getElementById('forecourtModal')?.classList.contains('show')) renderForecourtModal();
    }

    state.dayTime += sdt;
    if (state.dayTime >= DAY_DURATION_SEC) {
      state.dayTime -= DAY_DURATION_SEC;
      state.day++;
      state.btcRate = coreRules.getBtcExchangeRate(state.day);
      state.btcRateDay = state.day;
      if (!state.pauseDrain) {
        progressQuest('survive_day', 1);
        const spoilRate = coreRules.getStorageSpoilageRate(state.rooms);
        if (spoilRate > 0) {
          const lossF = Math.round(state.food * spoilRate);
          const lossW = Math.round(state.water * spoilRate);
          state.food = Math.max(0, state.food - lossF);
          state.water = Math.max(0, state.water - lossW);
          if (lossF > 0 || lossW > 0) {
            toast(`第 ${state.day} 天到来 · 仓储损耗：粮-${lossF} 水-${lossW}（升级仓库至Lv.3可免损耗）`, 'warn');
          } else {
            toast(`第 ${state.day} 天到来`);
          }
        } else {
          toast(`第 ${state.day} 天到来`);
        }
      } else {
        toast(`第 ${state.day} 天到来`);
      }
    }

    const maxR = getMaxResources();
    const prevShed = state.powerShedLevel || 0;
    const nextShed = state.pauseDrain ? 0 : coreRules.resolvePowerLoadShedding(prevShed, state.power, maxR.power);
    state.powerShedLevel = nextShed;
    if (!state.pauseDrain && nextShed !== prevShed) {
      if (nextShed > prevShed) {
        const msg = nextShed === 1
          ? '低电预警 (<15%)：已自动切断部分辅助设施'
          : nextShed === 2
            ? '严重限电 (<5%)：已切断非核心生产与居住设施'
            : '全网断电：仅保留核心应急供电，请派人进发电厂冷启动！';
        toast(msg, 'danger');
      } else if (nextShed === 0) {
        toast('电网已恢复正常供电！', 'ok');
      }
    }

    const waterFull = state.water >= maxR.water - 0.1;
    const waterLow = !state.pauseDrain && maxR.water > 0 && (state.water / maxR.water) < DW_CONSUMPTION.waterLowThreshold;
    const waterZero = !state.pauseDrain && state.water <= 0.1;

    // Oxygen-Not-Included style real-time streaming for power & water (1 game hour = 30s)
    if (!state.pauseDrain) {
      let drainPowerH = 0;
      let drainWaterH = 0;
      for (const r of state.rooms) {
        const pCtx = getRoomPowerContextNow(r);
        const rPowered = getRoomPowerStatusNow(r) === 'on';
        if (!rPowered) continue;
        drainPowerH += coreRules.getRoomPowerDrainPerHour(r, pCtx.activeWorkers, pCtx);
        if (!waterLow) {
          drainWaterH += coreRules.getRoomWaterDrainPerHour(r, pCtx.activeWorkers, rPowered, pCtx);
        }
      }
      for (const d of state.dwellers) {
        if (d.status !== 'vault') continue;
        drainWaterH += coreRules.getDwellerWaterDrainPerHour(d, getRoomById(d.roomId));
      }
      const wRatioSim = (maxR.water > 0) ? (state.water / maxR.water) : 1;
      const wBufSim = coreRules.getHardcoreWaterBufferMult(state.day, wRatioSim, state.waterSavingMode);
      drainWaterH *= wBufSim.mult;
      state.power = clamp(state.power - (drainPowerH / HOUR_DURATION_SEC) * sdt, 0, maxR.power);
      state.water = clamp(state.water - (drainWaterH / HOUR_DURATION_SEC) * sdt, 0, maxR.water);
    }

    const hasPower = isPowerOnline();
    const hasRadio = state.rooms.some(r => r.type === 'radio' && !r.manualOff && isRoomPoweredNow(r) && getDwellersInRoom(r.id).length > 0);

    for (const r of state.rooms) {
      const cfg = ROOM_TYPES[r.type];
      if (r.rushCool > 0) { r.rushCool -= sdt; if (r.rushCool <= 0) r.rushRisk = Math.max(16, r.rushRisk - 5); }

      if (r.incident) {
        const workers = getDwellersInRoom(r.id).filter(d => !d.downed);
        const incMat = coreRules.ensureMaterials(state);
        if (noAmmoWarnCooldown > 0) noAmmoWarnCooldown -= sdt;
        const mountedDoorIds = r.type === 'door' ? coreRules.getDoorMountedWeapons(r) : [];
        const doorTurretActive = r.type === 'door' && mountedDoorIds.length > 0 && isRoomPoweredNow(r);
        const poweredEmergencyExists = state.rooms.some(x => x.type === 'emergency' && !x.manualOff && isRoomPoweredNow(x));
        const workerDps = workers.reduce((s, d) => {
          const cs = getCombatStats(d);
          const ammoKind = WEAPON_AMMO_KIND[d.weapon] ?? null;
          const noAmmoMult = (ammoKind && incMat[ammoKind] <= 0.01) ? PHASE3_CONFIG.noAmmoDamageMult : 1.0;
          const isEmergCrew = getRoomById(d.homeRoomId)?.type === 'emergency';
          const emergMult = isEmergCrew ? VAULT_TEMP_CONFIG.emergencyDpsMult : (poweredEmergencyExists ? 1.12 : 1.0);
          return s + cs.atk * noAmmoMult * getTypeCounterMult(cs.atkType, r.incident.type) * emergMult * 1.8;
        }, 0);
        const dps = workerDps > 0 ? workerDps : (doorTurretActive ? 0 : (r.type === 'door' ? 1.5 : 4));
        r.incident.hp -= dps * sdt;

        if (doorTurretActive) {
          if (!Array.isArray(r.incident.turretTimers) || r.incident.turretTimers.length !== mountedDoorIds.length) {
            r.incident.turretTimers = mountedDoorIds.map((_, idx) => 0.12 + idx * 0.22);
          }
          const rx = layout.x0 + r.col * layout.cellW;
          const ry = r.row === 0 ? layout.groundY - layout.cellH * 0.88 : layout.groundY + (r.row - 1) * layout.cellH;
          const rw = r.width * layout.cellW;
          const rh = r.row === 0 ? layout.cellH * 0.88 : layout.cellH;
          for (let slotIdx = 0; slotIdx < mountedDoorIds.length; slotIdx++) {
            const wId = mountedDoorIds[slotIdx];
            const tStats = coreRules.getDoorTurretWeaponStats(getWeapon(wId));
            r.incident.turretTimers[slotIdx] -= sdt;
            let shots = 0;
            while (r.incident.turretTimers[slotIdx] <= 0 && r.incident.hp > 0 && shots < 3) {
              shots++;
              r.incident.turretTimers[slotIdx] += 1 / Math.max(0.2, tStats.atkSpeed);
              const ammoKind = WEAPON_AMMO_KIND[wId] ?? tStats.ammoKind ?? null;
              let ammoMult = 1.0;
              if (ammoKind) {
                if (incMat[ammoKind] >= 1) {
                  incMat[ammoKind] = Math.max(0, incMat[ammoKind] - 1);
                } else {
                  ammoMult = PHASE3_CONFIG.noAmmoDamageMult;
                  if (noAmmoWarnCooldown <= 0) {
                    noAmmoWarnCooldown = 8;
                    toast(`${ammoKind === 'ammo9mm' ? '9mm' : '5.56mm'} 弹药耗尽！大门机炮伤害降至 55%`, 'warn');
                  }
                }
              }
              const counter = getTypeCounterMult(tStats.atkType, r.incident.type);
              const isCrit = Math.random() * 100 < tStats.critRate;
              const critMult = isCrit ? (tStats.critDmg / 100) : 1.0;
              const hitDmg = Math.max(1, Math.round(tStats.atk * ammoMult * counter * critMult));
              r.incident.hp -= hitDmg;
              const portX = rx + rw * (mountedDoorIds.length === 1 ? 0.5 : (slotIdx === 0 ? 0.34 : 0.66));
              const portY = ry + 16;
              const tx = rx + rw * 0.5 + rand(-14, 14);
              const ty = ry + rh * 0.62 + rand(-6, 8);
              const col = isCrit ? '#facc15' : (tStats.atkType === '量子' ? '#a855f7' : tStats.atkType === '能量' ? '#38bdf8' : '#fb923c');
              addTracer(portX, portY, tx, ty, col);
              addFloater(tx, ty - 14, isCrit ? `门防暴击 -${hitDmg}` : `门防 -${hitDmg}`, col);
              sfx.shot();
            }
          }
        }

        r.incident.shotT -= sdt;
        if (r.incident.shotT <= 0 && workers.length > 0) {
          r.incident.shotT = rand(0.28, 0.55);
          const shooter = pick(workers);
          const scs = getCombatStats(shooter);
          const ammoKind = WEAPON_AMMO_KIND[shooter.weapon] ?? null;
          let ammoMult = 1.0;
          if (ammoKind) {
            if (incMat[ammoKind] >= 1) {
              incMat[ammoKind] = Math.max(0, incMat[ammoKind] - 1);
            } else {
              ammoMult = PHASE3_CONFIG.noAmmoDamageMult;
              if (noAmmoWarnCooldown <= 0) {
                noAmmoWarnCooldown = 8;
                toast(`${ammoKind === 'ammo9mm' ? '9mm' : '5.56mm'} 弹药耗尽！伤害降至 55%，请至车间制造补弹`, 'warn');
              }
            }
          }
          const counter = getTypeCounterMult(scs.atkType, r.incident.type);
          const isCrit = Math.random() * 100 < scs.critRate;
          const c = roomCenterWorld(r);
          if (isCrit) {
            const bonusDmg = scs.atk * ammoMult * counter * (scs.critDmg / 100 - 1) * 1.2;
            r.incident.hp -= bonusDmg;
            addFloater(c.x + rand(-14, 14), c.y - 24, `暴击! -${Math.round(scs.atk * ammoMult * counter * scs.critDmg / 100)}`, '#facc15');
          } else if (ammoMult < 1) {
            addFloater(c.x + rand(-14, 14), c.y - 22, '缺弹 55%', '#f87171');
          } else if (counter >= 1.2) {
            addFloater(c.x + rand(-14, 14), c.y - 22, `克制 ×${counter.toFixed(2)}`, '#38bdf8');
          }
          addTracer(shooter.x, shooter.y - 14, c.x + rand(-18, 18), c.y + rand(-8, 10), isCrit ? '#facc15' : (scs.atkType === '量子' ? '#a855f7' : scs.atkType === '能量' ? '#38bdf8' : '#fde047'));
          if (r.incident.type === 'raider' || shooter.weapon !== 'fist') sfx.shot();
        }
        const fcDefBonus = r.type === 'door' ? coreRules.getForecourtDefenseBonus(coreRules.ensureForecourtState(state)) : null;
        if (fcDefBonus) {
          r.incident.hp -= fcDefBonus.autoInterceptDps * sdt;
        }
        const rawBase = r.incident.type === 'raider' ? (r.incident.elite ? 4.4 : 3.2) : 2.1;
        const incScale = 1 + Math.max(0, (state.day || 1) - 1) * 0.05;
        const hasArmoryAlert = state.rooms.some(x => x.type === 'armory' && x.mode === 'alert' && !x.manualOff && isRoomPoweredNow(x));
        const emergDmgMult = poweredEmergencyExists ? (1 - VAULT_TEMP_CONFIG.emergencyDmgReduction) : 1.0;
        for (const d of workers) {
          const cs = getCombatStats(d);
          const raw = rawBase * incScale * emergDmgMult * (fcDefBonus && r.incident.type === 'raider' ? (1 - fcDefBonus.raiderDmgReduction) : 1);
          const baseDef = r.incident.type === 'raider' ? cs.pdef : cs.mdef;
          const defVal = hasArmoryAlert ? baseDef * (1 + EXPANSION_CONFIG.armoryAlertDefBonus) : baseDef;
          d.hp = Math.max(0, d.hp - Math.max(0.5, raw * 100 / (100 + defVal * 4)) * sdt);
          d.happy = Math.max(15, d.happy - 1.2 * sdt);
          if (d.hp <= 0) downDweller(d, r.incident.type === 'raider' ? '掠夺者袭击' : '危机');
        }
        if (r.incident.hp <= 0) {
          const c = roomCenterWorld(r);
          const isRaider = r.incident.type === 'raider';
          const isElite = !!r.incident.elite;
          addBurst(c.x, c.y, isElite ? '#a855f7' : '#4ade80', isElite ? 26 : 18);
          const dayMult = 1 + Math.max(0, (state.day || 1) - 1) * 0.08;
          const reward = Math.round((isRaider ? (isElite ? 160 : 80) : 30) * dayMult);
          state.caps += reward;
          let extra = '';
          if (isElite) {
            if (Math.random() < 0.5) {
              const rareW = pick(WEAPONS.filter(x => x.rarity === 'rare' || x.rarity === 'legend').filter(x => x.id !== 'ellen_shears' && x.id !== 'seele_scythe' && x.id !== 'dark_seele_claw' && x.id !== 'logic_reason'));
              state.invWeapons.push(rareW.id);
              extra = ` + ${rareW.icon}${rareW.name}`;
            } else {
              const rareP = pick(PETS.filter(x => x.rarity !== 'common' && x.id !== 'none'));
              if (!state.invPets) state.invPets = [];
              state.invPets.push(rareP.id);
              extra = ` + ${rareP.icon}${rareP.name}`;
            }
          } else if (isRaider && Math.random() < 0.7) {
            const drop = pick(WEAPONS.slice(1, 5));
            state.invWeapons.push(drop.id);
            extra = ` + ${drop.name}`;
          }
          const enemyCodexId = isRaider
            ? (isElite ? 'raider_elite' : 'raider')
            : (r.incident.type === 'roach' ? 'roach' : (r.incident.type === 'fire' ? 'fire' : null));
          if (enemyCodexId && typeof unlockEnemyCodexEntry === 'function') unlockEnemyCodexEntry(enemyCodexId);
          if (typeof ensureCodex === 'function') ensureCodex();
          addFloater(c.x, c.y - 14, `${isElite ? '精英击破' : '危机解除'} +${reward}💰${extra}`, isElite ? '#c084fc' : '#4ade80');
          const dmgRes = coreRules.applyPostIncidentRoomDamage(r, r.incident.type, isElite);
          if (dmgRes.damaged) {
            addFloater(c.x, c.y + 6, `结构受损 ${Math.round(dmgRes.hp)}%`, '#f59e0b');
          }
          let escortMsg = '';
          if (r.incident.escortEvent) {
            const escRes = coreRules.resolveCaravanEscortOutcome(state, true);
            escortMsg = ` · ${escRes.bonusText}`;
            addFloater(c.x, c.y - 32, '🛡️ 护商胜利！8折+饭盒', '#facc15');
          }
          // PRD8-12: Post-incident auto pipeline (escort injured to medbay + prompt repair)
          const medRm = state.rooms.find(rm => rm.type === 'medbay' && !rm.manualOff);
          if (medRm) {
            const injured = state.dwellers.filter(d => d.status === 'vault' && d.roomId === r.id && !d.downed && (d.hp / Math.max(1, d.maxHp)) < 0.72);
            injured.slice(0, 2).forEach(inj => {
              if (!inj.medbayPatient) {
                inj.medbayPatient = true;
                startDwellerTravel(inj, medRm.id, 'manual');
                inj.say = '🏥 前往医务室包扎';
                inj.sayTimer = 2.6;
              }
            });
          }
          r.incident = null; sfx.upgrade();
          toast(`${cfg.name} 的危机已解除！+${reward} 瓶盖${extra ? '，缴获 ' + extra : ''}${dmgRes.damaged ? `（设施受损至 ${Math.round(dmgRes.hp)}%，维修班已待命）` : ''}${escortMsg}`, 'ok');
        }
        continue;
      }

      const rPowered = isRoomPoweredNow(r);
      if (isStreamRoomType(r.type)) {
        r.ready = false;
        if (rPowered) {
          const prodH = getRoomProdPerHourLive(r);
          if (prodH > 0) {
            const delta = (prodH / HOUR_DURATION_SEC) * sdt;
            if (r.type === 'power') state.power = clamp(state.power + delta, 0, maxR.power);
            else if (r.type === 'water') state.water = clamp(state.water + delta, 0, maxR.water);
            r.progress = (r.progress + getRoomRate(r) * sdt) % cfg.baseTime;
          }
        }
      } else if (r.type === 'diner') {
        r.ready = false;
        if (rPowered && state.food < maxR.food - 0.1) {
          const rate = getRoomRate(r);
          if (rate > 0) {
            r.progress += rate * sdt;
            if (r.progress >= cfg.baseTime) {
              r.progress -= cfg.baseTime;
              const mat = coreRules.ensureMaterials(state);
              let amt = 0;
              const ratio = coreRules.getDinerRawFoodRatio(r.level || 1);
              if (mat.rawFood >= 1) {
                mat.rawFood -= 1;
                amt = Math.round(ratio * (0.85 + 0.15 * (r.width || 1)));
              } else {
                // Synthetic fallback when no rawFood available (35% efficiency)
                amt = Math.max(1, Math.round(getRoomYield(r) * EXPANSION_CONFIG.dinerNoRawFoodMult));
              }
              const prevF = state.food;
              state.food = Math.min(maxR.food, state.food + amt);
              if (state.food > prevF) {
                const c = roomCenterWorld(r);
                addFloater(c.x, c.y - 16, `+${Math.round(state.food - prevF)} 食物${mat.rawFood >= 0 ? '' : ''}`, '#fb923c');
              }
            }
          }
        }
      } else if (r.type === 'farm') {
        r.ready = false;
        if (r.mode === 'sanitize') {
          if (rPowered) {
            r.progress += sdt;
            if (r.progress >= 20) {
              r.progress = 0;
              r.wilted = false;
              r.droughtSec = 0;
              r.mode = 'growing';
              toast('菜园维护消杀完成，已恢复栽培！', 'ok');
            }
          }
        } else if (!r.manualOff && !r.wilted) {
          if (waterZero) {
            r.droughtSec = (r.droughtSec || 0) + sdt;
            if (r.droughtSec >= 60 && !r.wilted) {
              r.wilted = true;
              toast('菜园缺水枯萎！请切换维护消杀模式恢复。', 'danger');
            }
          } else {
            r.droughtSec = Math.max(0, (r.droughtSec || 0) - sdt * 0.5);
          }
          if (rPowered && !r.wilted) {
            const rawH = coreRules.getFarmRawFoodPerHour(r, state.dwellers);
            if (rawH > 0) {
              const mat = coreRules.ensureMaterials(state);
              const maxM = coreRules.getMaxMaterials(state);
              const prevRaw = mat.rawFood;
              mat.rawFood = Math.min(maxM.rawFood, mat.rawFood + (rawH / HOUR_DURATION_SEC) * sdt);
              if (Math.floor(mat.rawFood) > Math.floor(prevRaw)) {
                const c = roomCenterWorld(r);
                addFloater(c.x, c.y - 16, `+1 食材`, '#4ade80');
              }
              r.progress = (r.progress + sdt) % 30;
            }
          }
        }
      } else if (r.type === 'bathhouse') {
        r.ready = false;
        if (typeof r.hygiene !== 'number') r.hygiene = 100;
        if (r.mode === 'clean' && rPowered) {
          r.hygiene = Math.min(100, r.hygiene + (100 / EXPANSION_CONFIG.bathCleanDurationSec) * sdt);
          if (r.hygiene >= 100) {
            r.mode = 'open';
            toast('公共浴室消毒完成，已重新开放！', 'ok');
          }
        } else if (r.mode === 'open' && rPowered) {
          const bathers = getDwellersInRoom(r.id).filter(d => !d.downed && !d.detained);
          const lv = Math.max(1, Math.min(3, Math.round(r.level || 1)));
          const happyRate = (EXPANSION_CONFIG.bathHappyPerHourByLevel[lv] ?? 8) / HOUR_DURATION_SEC;
          if (bathers.length > 0 && r.hygiene > 5) {
            r.hygiene = Math.max(0, r.hygiene - bathers.length * 0.25 * sdt);
            if (!state.pauseDrain && !waterZero) {
              const extraW = (bathers.length * EXPANSION_CONFIG.bathExtraWaterPerBatherPerHour / HOUR_DURATION_SEC) * sdt;
              state.water = Math.max(0, state.water - extraW);
            }
            for (const d of bathers) {
              d.happy = Math.min(100, d.happy + happyRate * sdt);
              d.restedTimer = Math.min(ROUTINE_BUFF_DURATION_SEC, (d.restedTimer || 0) + 4 * sdt);
              d.cleanTimer = EXPANSION_CONFIG.bathCleanBonusTimerSec;
              if ((r.width || 1) >= 3 && lv >= 3) {
                d.hp = Math.min(d.maxHp, d.hp + 0.8 * sdt);
                d.rad = Math.max(0, (d.rad || 0) - 0.15 * sdt);
              }
            }
          }
        }
      } else if (r.type === 'prison') {
        r.ready = false;
        const prisoners = state.dwellers.filter(d => d.detained && d.roomId === r.id);
        const guards = getDwellersInRoom(r.id).filter(d => !d.detained && !d.downed);
        if (!rPowered && prisoners.length > 0) {
          r.unpoweredSec = (r.unpoweredSec || 0) + sdt;
        } else {
          r.unpoweredSec = Math.max(0, (r.unpoweredSec || 0) - sdt * 0.5);
        }
        if (prisoners.length > 0 && ((r.unpoweredSec || 0) >= EXPANSION_CONFIG.prisonEscapeUnpoweredSec || (r.mode === 'lockdown' && guards.length === 0 && Math.random() < sdt * 0.002))) {
          r.unpoweredSec = 0;
          if (!r.incident) {
            triggerIncident(r, 'raider');
            toast('监狱断电/无人看守触发骚动警报！', 'danger');
          }
        }
      } else if (cfg.produces && !r.ready && rPowered) {
        const rate = getRoomRate(r);
        if (rate > 0) {
          r.progress += rate * sdt;
          if (r.progress >= cfg.baseTime) { r.progress = cfg.baseTime; r.ready = true; r.readyElapsed = 0; }
        }
      } else if (cfg.produces && !isAutoBankRoomType(r.type) && r.ready && !r.incident) {
        if (coreRules.stepManualRoomAutoCollect(r, sdt)) collectRoom(r, { auto: true });
      }

      // Gym stat training (S / E)
      if (r.type === 'gym' && rPowered) {
        for (const d of getDwellersInRoom(r.id).filter(x => !x.detained && !x.downed)) {
          d.trainProg += sdt;
          if (d.trainProg >= 22) {
            d.trainProg = 0;
            const stat = Math.random() < 0.6 ? 'S' : 'E';
            if ((d.special[stat] || 1) < 10) {
              d.special[stat] = (d.special[stat] || 1) + 1;
              d.say = `${stat} 提升到 ${d.special[stat]}!`;
              d.sayTimer = 2.8;
              addFloater(d.x, d.y - 30, `${d.name} ${stat}+1`, '#f472b6');
              sfx.collect();
            }
          }
        }
      }

      // Armory tactical training (P / A)
      if (r.type === 'armory' && rPowered && r.mode !== 'alert') {
        const focus = r.armoryFocus || 'balanced';
        const mat = coreRules.ensureMaterials(state);
        for (const d of getDwellersInRoom(r.id).filter(x => !x.detained && !x.downed)) {
          const stat = focus === 'P' ? 'P' : focus === 'A' ? 'A' : (Math.random() < 0.5 ? 'P' : 'A');
          let speed = 1.0;
          if (r.liveFire && (r.width || 1) >= 3 && stat === 'P' && mat.ammo9mm > 0) {
            mat.ammo9mm = Math.max(0, mat.ammo9mm - (EXPANSION_CONFIG.armoryLiveFireAmmoPerHour / HOUR_DURATION_SEC) * sdt);
            speed = EXPANSION_CONFIG.armoryLiveFirePMult;
          }
          d.trainProg = (d.trainProg || 0) + sdt * speed;
          const needSec = coreRules.getArmoryTrainHoursForLevel(d.special[stat] || 1) * HOUR_DURATION_SEC;
          if (d.trainProg >= Math.max(18, needSec * 0.35)) {
            d.trainProg = 0;
            if ((d.special[stat] || 1) < 10) {
              d.special[stat] = (d.special[stat] || 1) + 1;
              d.say = `${stat} 提升到 ${d.special[stat]}!`;
              d.sayTimer = 2.8;
              addFloater(d.x, d.y - 30, `${d.name} ${stat}+1`, '#fbbf24');
              sfx.collect();
            }
          }
        }
      }

      // Recycling station: passive waste accumulation + automated conversion + jam chance
      if (r.type === 'recycling' && !r.manualOff) {
        const mat = coreRules.ensureMaterials(state);
        const maxM = coreRules.getMaxMaterials(state);
        // Passive waste influx from shelter daily operations
        mat.wasteScrap = Math.min(maxM.wasteScrap, (mat.wasteScrap || 0) + (0.9 / HOUR_DURATION_SEC) * sdt);
        if (rPowered) {
          const activeWorkers = getDwellersInRoom(r.id).filter(x => !x.detained && !x.downed);
          if (r.mode !== 'jam' && activeWorkers.length > 0 && mat.wasteScrap > 0.05) {
            const rec = coreRules.getRecyclingRates(r, state.dwellers);
            const proc = Math.min(mat.wasteScrap, (rec.wastePerHour / HOUR_DURATION_SEC) * sdt);
            mat.wasteScrap = Math.max(0, mat.wasteScrap - proc);
            mat.scrapMetal = Math.min(maxM.scrapMetal, mat.scrapMetal + proc * PHASE3_CONFIG.recyclingMetalPerWaste);
            mat.recycledPlastic = Math.min(maxM.recycledPlastic, mat.recycledPlastic + proc * PHASE3_CONFIG.recyclingPlasticPerWaste);
            const avgS = activeWorkers.reduce((s, d) => s + effStat(d, 'S'), 0) / activeWorkers.length;
            const jamChance = (PHASE3_CONFIG.recyclingJamChancePerHour / Math.max(1, avgS * 0.45)) * (sdt / HOUR_DURATION_SEC);
            if (Math.random() < jamChance) {
              r.mode = 'jam';
              toast('回收站发生卡料停机！请打开房间点击疏通。', 'warn');
            }
          }
        }
      }

      // Workshop: ammo & weapon fabrication with optional overdrive
      if (r.type === 'workshop' && rPowered) {
        const activeWorkers = getDwellersInRoom(r.id).filter(x => !x.detained && !x.downed);
        const recipe = WORKSHOP_RECIPES.find(x => x.id === (r.craftRecipeId || 'ammo9mm'));
        const levelOk = Boolean(recipe && (r.level || 1) >= recipe.minLevel && (!recipe.minCells || (r.width || 1) >= recipe.minCells));
        if (recipe && levelOk && activeWorkers.length > 0) {
          if (!r.craftActive && canAffordWorkshopRecipe(recipe)) {
            deductWorkshopRecipe(recipe);
            r.craftActive = true;
            r.craftProgress = 0;
            if (selectedRoomId === r.id) renderInspector();
          }
          if (r.craftActive) {
            const iSum = activeWorkers.reduce((s, d) => s + effStat(d, 'I'), 0);
            const statSpeed = 1 + Math.min(1.5, iSum * 0.06);
            const odMult = r.mode === 'overdrive' ? PHASE3_CONFIG.workshopOverdriveSpeedMult : 1.0;
            const widthMult = 1 + ((r.width || 1) - 1) * 0.35;
            r.craftProgress = (r.craftProgress || 0) + (sdt * statSpeed * odMult * widthMult);
            const needSec = recipe.hours * HOUR_DURATION_SEC;
            if (r.craftProgress >= needSec) {
              r.craftProgress = 0;
              r.craftActive = false;
              const mat = coreRules.ensureMaterials(state);
              const maxM = coreRules.getMaxMaterials(state);
              const c = roomCenterWorld(r);
              if (recipe.output.kind === 'ammo9mm') {
                mat.ammo9mm = Math.min(maxM.ammo9mm, mat.ammo9mm + recipe.output.amount);
                addFloater(c.x, c.y - 24, `+${recipe.output.amount} 9mm`, '#fbbf24');
              } else if (recipe.output.kind === 'ammo556') {
                mat.ammo556 = Math.min(maxM.ammo556, mat.ammo556 + recipe.output.amount);
                addFloater(c.x, c.y - 24, `+${recipe.output.amount} 5.56mm`, '#f59e0b');
              } else if (recipe.output.kind === 'weapon') {
                state.invWeapons.push(recipe.output.weaponId);
                backfillCodex(state);
                addFloater(c.x, c.y - 24, `+${recipe.name}`, '#38bdf8');
              }
              sfx.collect();
              if (canAffordWorkshopRecipe(recipe)) {
                deductWorkshopRecipe(recipe);
                r.craftActive = true;
              }
              if (selectedRoomId === r.id) renderInspector();
            }
            if (r.mode === 'overdrive' && !r.incident && Math.random() < sdt * 0.0018) {
              triggerIncident(r, 'fire');
            }
          }
        }
      }

      // Data Center: computeUnit generation + water-cooling overload check
      if (r.type === 'datacenter' && rPowered) {
        const activeWorkers = getDwellersInRoom(r.id).filter(x => !x.detained && !x.downed);
        const lowWater = state.water < getMaxResources().water * 0.08;
        if (lowWater && activeWorkers.length > 0) {
          r.mode = 'overload';
        } else if (r.mode === 'overload' && !lowWater && !r.manualOverload) {
          r.mode = 'normal';
        }
        const rate = coreRules.getDataCenterComputePerHour(r, state.dwellers);
        if (rate > 0) {
          const mat = coreRules.ensureMaterials(state);
          const maxM = coreRules.getMaxMaterials(state);
          mat.computeUnit = Math.min(maxM.computeUnit, mat.computeUnit + (rate / HOUR_DURATION_SEC) * sdt);
        }
      }

      // BTC Mining Farm: P3 heavy power consumer + overheat + compute boost
      if (r.type === 'mining' && rPowered) {
        const activeWorkers = getDwellersInRoom(r.id).filter(x => !x.detained && !x.downed);
        const hasImmersion = (r.width || 1) >= 3 && (r.level || 1) >= 2;
        const lowWater = state.water < getMaxResources().water * 0.08;
        const basaltHot = (r.row || 1) >= 8 && !hasImmersion;
        if (activeWorkers.length > 0 && (lowWater || basaltHot)) {
          r.mode = 'overheat';
          if (!r.incident && Math.random() < sdt * 0.0012) triggerIncident(r, 'fire');
        } else if (r.mode === 'overheat' && !lowWater && !basaltHot) {
          r.mode = r.computeBoost ? 'boost' : 'full';
        }
        const mat = coreRules.ensureMaterials(state);
        let boostActive = false;
        if (r.computeBoost && activeWorkers.length > 0 && mat.computeUnit > 0.01) {
          const drain = (PHASE3_CONFIG.miningComputeBoostCostPerHour / HOUR_DURATION_SEC) * sdt;
          if (mat.computeUnit >= drain) {
            mat.computeUnit -= drain;
            boostActive = true;
          }
        }
        if (r.mode !== 'overheat') r.mode = boostActive ? 'boost' : 'full';
        const btcRate = coreRules.getMiningBtcPerHour(r, state.dwellers, {
          boost: boostActive,
          overheat: r.mode === 'overheat',
        });
        if (btcRate > 0) {
          state.btc = (state.btc || 0) + (btcRate / HOUR_DURATION_SEC) * sdt;
        }
      }
    }

    // PRD7-08: Vault Temperature & HVAC Regulation
    const poweredRoomIdSet = new Set(state.rooms.filter(rm => isRoomPoweredNow(rm)).map(rm => rm.id));
    const simClk = dayTimeToClock(state.dayTime || 0, DAY_DURATION_SEC);
    coreRules.stepVaultTemperature(state, sdt, {
      phase: simClk.phase,
      rooms: state.rooms,
      dwellers: state.dwellers,
      poweredRoomIds: poweredRoomIdSet,
    });

    // PRD7-08: Emergency Center auto-dispatch & patrol
    const activeIncRooms = state.rooms.filter(rm => rm.incident);
    for (const er of state.rooms) {
      if (er.type === 'emergency') {
        er.mode = activeIncRooms.length > 0 ? 'crisis' : 'patrol';
      }
    }
    for (const d of state.dwellers) {
      if (d.status !== 'vault' || d.downed || d.detained || d.medbayPatient) continue;
      const homeRm = getRoomById(d.homeRoomId);
      if (homeRm?.type !== 'emergency') continue;
      const curRm = getRoomById(d.roomId);
      if (activeIncRooms.length > 0) {
        // PRD8-02: Abort patrol immediately and sprint with alert bubble
        if (!curRm?.incident && d.travelState?.reason !== 'emergency' && d.travelState?.reason !== 'manual') {
          startDwellerTravel(d, activeIncRooms[0].id, 'emergency');
          d.say = '❗ 紧急驰援！';
          d.sayTimer = 2.8;
        }
      } else if (d.scheduleActivity === 'work' && !d.travelState) {
        d._patrolTimer = (d._patrolTimer || 0) + sdt;
        if (d._patrolTimer >= 14) {
          d._patrolTimer = 0;
          const nextPatrolId = coreRules.pickNextEmergencyPatrolRoomId(state.rooms, d.roomId, Math.floor(globalT) + d.id);
          if (nextPatrolId != null && nextPatrolId !== d.roomId) {
            startDwellerTravel(d, nextPatrolId, 'patrol');
          }
        }
      }
    }

    // PRD7-08 / PRD8-02 / PRD8-12 / PRD8-14: Repair Center auto-dispatch (damaged first, then aged)
    const damagedRooms = state.rooms.filter(rm => rm.damaged && !rm.incident);
    const agedRooms = state.rooms.filter(rm => rm.aged && !rm.damaged && !rm.incident);
    const repairRooms = state.rooms.filter(rm => rm.type === 'repair');
    const hasPoweredRepair = repairRooms.some(rr => isRoomPoweredNow(rr));
    const maxRepairLv = repairRooms.length ? Math.max(...repairRooms.map(rm => rm.level || 1)) : 1;
    for (const rr of repairRooms) {
      rr.mode = (damagedRooms.length > 0 || agedRooms.length > 0) ? 'dispatch' : 'routine';
    }
    for (const dr of damagedRooms) {
      const onSiteRepWorkers = getDwellersInRoom(dr.id).filter(
        d => !d.downed && !d.detained && getRoomById(d.homeRoomId)?.type === 'repair',
      );
      if (onSiteRepWorkers.length > 0) {
        const prevHp = dr.hp ?? 100;
        const rep = coreRules.stepRoomRepair(dr, onSiteRepWorkers, sdt, maxRepairLv);
        const c = roomCenterWorld(dr);
        dr._sparkTimer = (dr._sparkTimer || 0) + sdt;
        if (dr._sparkTimer >= 0.9) {
          dr._sparkTimer = 0;
          addBurst(c.x + rand(-14, 14), c.y + rand(-6, 8), '#fbbf24', 6);
          const gain = Math.max(1, Math.round((dr.hp ?? 100) - prevHp));
          if (!rep.repaired) addFloater(c.x, c.y - 14, `🔧 +${gain}%`, '#fde047');
        }
        if (rep.repaired) {
          addBurst(c.x, c.y, '#4ade80', 18);
          addFloater(c.x, c.y - 16, '✨ 恢复满效运转 100%', '#4ade80');
          onSiteRepWorkers.forEach(w => { w.say = '抢修完成！'; w.sayTimer = 2.2; });
          sfx.collect();
          toast(`${ROOM_TYPES[dr.type]?.name || '房间'} 已修复完毕，恢复 100% 效率！`, 'ok');
          if (selectedRoomId === dr.id) renderInspector();
        }
      }
    }
    for (const ar of agedRooms) {
      const onSiteRepWorkers = getDwellersInRoom(ar.id).filter(
        d => !d.downed && !d.detained && getRoomById(d.homeRoomId)?.type === 'repair',
      );
      if (onSiteRepWorkers.length > 0) {
        const prevProg = ar.agedProg || 0;
        const res = coreRules.stepRoomAgingMaintenance(ar, onSiteRepWorkers, sdt, maxRepairLv);
        const c = roomCenterWorld(ar);
        ar._sparkTimer = (ar._sparkTimer || 0) + sdt;
        if (ar._sparkTimer >= 0.95) {
          ar._sparkTimer = 0;
          addBurst(c.x + rand(-12, 12), c.y + rand(-4, 6), '#fef08a', 5);
          const gain = Math.max(1, Math.round((res.prog || 0) - prevProg));
          if (!res.completed) addFloater(c.x, c.y - 14, `⚙ 维护 +${gain}%`, '#fef08a');
        }
        if (res.completed) {
          addBurst(c.x, c.y, '#4ade80', 14);
          addFloater(c.x, c.y - 16, '✨ 设备维护完成', '#4ade80');
          onSiteRepWorkers.forEach(w => { w.say = '保养完毕！'; w.sayTimer = 2.0; });
          sfx.collect();
          toast(`${ROOM_TYPES[ar.type]?.name || '房间'} 设备维护完成，恢复 100% 效率！`, 'ok');
          if (selectedRoomId === ar.id) renderInspector();
        }
      }
    }
    if ((damagedRooms.length > 0 || agedRooms.length > 0) && hasPoweredRepair) {
      const nextTargetId = coreRules.pickNextMaintenanceRoomId(state.rooms);
      if (nextTargetId != null) {
        for (const d of state.dwellers) {
          if (d.status !== 'vault' || d.downed || d.detained || d.medbayPatient) continue;
          if (getRoomById(d.homeRoomId)?.type !== 'repair') continue;
          const curRm = getRoomById(d.roomId);
          if (curRm?.incident || d.travelState?.reason === 'manual') continue;
          if (!curRm?.damaged && !curRm?.aged && d.travelState?.reason !== 'repair' && d.scheduleActivity === 'work') {
            startDwellerTravel(d, nextTargetId, 'repair');
            d.say = damagedRooms.length > 0 ? '🔧 赶往抢修！' : '⚙ 去维护老化设备';
            d.sayTimer = 2.4;
          }
        }
      }
    }

    // PRD8-13 & PRD8-14: Motion-sensor lighting (visual only), aging & trash spawning, Recycling cleanup dispatch
    const recyclingRooms = state.rooms.filter(rm => rm.type === 'recycling');
    const hasPoweredRecycling = recyclingRooms.some(rr => isRoomPoweredNow(rr));
    const trashRooms = state.rooms.filter(rm => (rm.trashCount || 0) > 0 && !rm.incident);
    const activeAgedCount = state.rooms.filter(rm => rm.aged).length;
    const activeTrashRoomCount = trashRooms.length;
    let spawnedAgedNow = 0;
    let spawnedTrashNow = 0;

    const rawMotionDt = Math.min(0.25, Math.max(0, dt));
    for (const rm of state.rooms) {
      if ((rm.manualMaintCd || 0) > 0) rm.manualMaintCd = Math.max(0, rm.manualMaintCd - sdt);
      if ((rm.manualCleanCd || 0) > 0) rm.manualCleanCd = Math.max(0, rm.manualCleanCd - sdt);

      // PRD9-01: Foot-Y accurate floor bounds + relaxed ±6px pass-through + real-time 5s countdown
      const occupiedNow = state.dwellers.some(dw => coreRules.isDwellerInRoomFloorBounds(dw, rm, layout));
      const isExempt = Boolean(
        rm.incident ||
        (fpsState && fpsState.open && fpsState.roomId === rm.id) ||
        selectedRoomId === rm.id,
      );
      const isLightPowered = isRoomPoweredNow(rm) || rm.type === 'power' || rm.type === 'door' || rm.type === 'elevator';
      coreRules.stepRoomMotionLight(rm, occupiedNow, isExempt, rawMotionDt, isLightPowered);

      // Periodic equipment aging trigger (distinct from post-incident damaged)
      if (
        !rm.aged && !rm.damaged && !rm.incident &&
        rm.type !== 'elevator' && rm.type !== 'door' &&
        isRoomPoweredNow(rm) &&
        occupiedNow &&
        (activeAgedCount + spawnedAgedNow) < OPS_MAINT_CONFIG.maxConcurrentAged
      ) {
        const rateMult = hasPoweredRepair ? 1.0 : OPS_MAINT_CONFIG.agedSpawnChanceNoCenterMult;
        if (Math.random() < OPS_MAINT_CONFIG.agedSpawnChancePerRoomSec * rateMult * sdt) {
          rm.aged = true;
          rm.agedProg = 0;
          spawnedAgedNow++;
          if (selectedRoomId === rm.id) renderInspector();
        }
      }

      // Periodic household trash spawn in occupied rooms
      if (
        occupiedNow && !rm.incident &&
        rm.type !== 'elevator' && rm.type !== 'door' &&
        (rm.trashCount || 0) < OPS_MAINT_CONFIG.maxTrashPerRoom &&
        ((rm.trashCount || 0) > 0 || (activeTrashRoomCount + spawnedTrashNow) < OPS_MAINT_CONFIG.maxTrashRooms)
      ) {
        const rateMult = hasPoweredRecycling ? 1.0 : OPS_MAINT_CONFIG.trashSpawnChanceNoCenterMult;
        if (Math.random() < OPS_MAINT_CONFIG.trashSpawnChancePerOccupiedSec * rateMult * sdt) {
          const prev = rm.trashCount || 0;
          rm.trashCount = prev + 1;
          if (prev === 0) spawnedTrashNow++;
          if (selectedRoomId === rm.id) renderInspector();
        }
      }
    }

    for (const tr of trashRooms) {
      const onSiteCleaners = getDwellersInRoom(tr.id).filter(
        d => !d.downed && !d.detained && getRoomById(d.homeRoomId)?.type === 'recycling',
      );
      if (onSiteCleaners.length > 0) {
        const needSec = Math.max(0.8, (tr.trashCount || 1) * OPS_MAINT_CONFIG.cleanupSecPerUnit / Math.max(1, onSiteCleaners.length * 0.85));
        tr._cleanProg = (tr._cleanProg || 0) + sdt;
        if (tr._cleanProg >= needSec) {
          tr._cleanProg = 0;
          const res = coreRules.clearRoomTrashByCrew(state, tr);
          if (res.clearedUnits > 0) {
            const c = roomCenterWorld(tr);
            addBurst(c.x, c.y + 8, '#38bdf8', 10);
            addFloater(c.x, c.y - 12, `♻ +${res.scrapGained.toFixed(1)} 废料`, '#7dd3fc');
            onSiteCleaners.forEach(w => { w.say = '清理完成！'; w.sayTimer = 2.0; });
            sfx.collect();
            if (selectedRoomId === tr.id) renderInspector();
          }
        }
      }
    }
    if (trashRooms.length > 0 && hasPoweredRecycling) {
      const nextTrashId = coreRules.pickNextCleanupRoomId(state.rooms);
      if (nextTrashId != null) {
        for (const d of state.dwellers) {
          if (d.status !== 'vault' || d.downed || d.detained || d.medbayPatient) continue;
          if (getRoomById(d.homeRoomId)?.type !== 'recycling') continue;
          const curRm = getRoomById(d.roomId);
          if (curRm?.incident || d.travelState?.reason === 'manual') continue;
          if ((curRm?.trashCount || 0) <= 0 && d.travelState?.reason !== 'cleanup' && d.scheduleActivity === 'work') {
            startDwellerTravel(d, nextTrashId, 'cleanup');
            d.say = '♻ 去清理生活垃圾';
            d.sayTimer = 2.2;
          }
        }
      }
    }

    const consumeDwellerMeal = (d, dinerRoom) => {
      if (!d || d.status !== 'vault' || d.downed) return;
      if (state.pauseDrain) {
        d.fedTimer = ROUTINE_BUFF_DURATION_SEC;
        d.missedMeals = 0;
        d.starvedHalf = false;
        d.mealPending = false;
        d.mealGraceTimer = 0;
        return;
      }
      const dinerLv = coreRules.getMaxDinerLevel(state.rooms);
      const homeRm = getRoomById(d.homeRoomId ?? d.roomId);
      const needFood = coreRules.getDwellerMealFood(d, homeRm, dinerLv);
      const needWater = coreRules.getDwellerMealWater(dinerLv);
      const c = dinerRoom ? roomCenterWorld(dinerRoom) : { x: d.x, y: d.y };
      if (state.food >= needFood) {
        state.food = Math.max(0, state.food - needFood);
        state.water = Math.max(0, state.water - Math.min(state.water, needWater));
        d.fedTimer = ROUTINE_BUFF_DURATION_SEC;
        d.missedMeals = 0;
        d.starvedHalf = false;
        d.happy = Math.min(100, d.happy + 2.5);
        addFloater(c.x, c.y - 26, `-${Math.round(needFood)}粮`, '#fb923c');
      } else if (state.food >= needFood * 0.5) {
        state.food = Math.max(0, state.food - needFood * 0.5);
        state.water = Math.max(0, state.water - Math.min(state.water, needWater * 0.5));
        d.fedTimer = 0;
        d.starvedHalf = true;
        d.happy = Math.max(0, d.happy - 6);
        d.say = '只有半份饭…';
        d.sayTimer = 3.0;
        addFloater(c.x, c.y - 26, `半份 -${Math.round(needFood * 0.5)}粮`, '#facc15');
      } else {
        d.missedMeals = (d.missedMeals || 0) + 1;
        d.fedTimer = 0;
        d.say = '厨房没粮了！';
        d.sayTimer = 3.0;
      }
      d.mealPending = false;
      d.mealGraceTimer = 0;
    };

    // Dwellers & ONI-style daily schedule dispatcher
    const clockNow = dayTimeToClock(state.dayTime, DAY_DURATION_SEC);
    const schedules = ensureSchedules(state.schedules);
    const powerCrisis = (state.powerShedLevel || 0) >= 2;
    for (const d of state.dwellers) {
      if (d.sayTimer > 0) {
        if (d._sayText !== d.say || (d._prevSayTimer != null && d.sayTimer > d._prevSayTimer + 0.05)) {
          d._sayText = d.say;
          d._sayElapsed = 0;
        } else {
          d._sayElapsed = (d._sayElapsed || 0) + dt;
        }
        d.sayTimer -= dt;
        d._prevSayTimer = d.sayTimer;
        if (d.sayTimer <= 0) {
          d._sayText = '';
          d._sayElapsed = 0;
          d._prevSayTimer = 0;
        }
      }
      if ((d.recentWasteReturnTimer || 0) > 0) d.recentWasteReturnTimer = Math.max(0, d.recentWasteReturnTimer - sdt);
      if (d.status === 'vault') {
        if (d.downed) {
          d.sleeping = false;
          d.mealPending = false;
          d.mealGraceTimer = 0;
          const rCur = getRoomById(d.roomId);
          if ((!rCur || !rCur.incident) && (state.pauseDrain || (state.food > 5 && state.water > 5))) {
            d.downedTimer = (d.downedTimer || 0) + sdt;
            if (d.downedTimer >= DOWNED_AUTO_STABILIZE_SEC) {
              d.downed = false;
              d.downedTimer = 0;
              d.hp = Math.round(d.maxHp * 0.35);
              toast(`${d.name} 已自主苏醒（生命 35%）`, 'ok');
            }
          }
        } else {
          // Starvation penalty (tiered by missedMeals)
          const missed = d.missedMeals || 0;
          if (!state.pauseDrain && missed >= 2) {
            const baseHpH = missed >= 3 ? DW_CONSUMPTION.starveHpPerHourTier3 : DW_CONSUMPTION.starveHpPerHourTier2;
            const enduMult = effStat(d, 'E') >= 8 ? 0.75 : 1.0;
            d.hp = Math.max(0, d.hp - (baseHpH * enduMult / HOUR_DURATION_SEC) * sdt);
            if (d.hp <= 0) downDweller(d, '饥饿');
          }
          // Water depletion radiation penalty
          if (waterZero) {
            d.rad = Math.min(75, (d.rad || 0) + (DW_CONSUMPTION.waterZeroRadPerHour / HOUR_DURATION_SEC) * sdt);
          } else if (d.rad > 0 && !waterLow) {
            d.rad = Math.max(0, d.rad - 0.5 * sdt);
          }

          const tempStatusNow = coreRules.getVaultTempStatus(coreRules.ensureVaultTempState(state));
          const foodCrisis = !state.pauseDrain && (missed >= 2 || state.food <= 0.1);
          const crisisCount = (powerCrisis ? 1 : 0) + (foodCrisis ? 1 : 0) + (waterZero ? 1 : 0);
          const happyCap = waterZero ? 42 : (powerCrisis ? 65 : 100);
          const buffHappyBonus = ((d.fedTimer || 0) > 0 ? 4 : 0) + ((d.restedTimer || 0) > 0 ? 4 : 0);
          const trashHappyPenalty = coreRules.getRoomTrashHappinessPenalty(getRoomById(d.roomId));
          const rawTargetH = ((state.pauseDrain || crisisCount === 0) ? (hasRadio ? 95 : 88) : (waterZero ? 36 : 52)) - tempStatusNow.happyPenalty - trashHappyPenalty;
          const targetH = Math.min(happyCap, Math.max(15, rawTargetH + buffHappyBonus));
          const hSpeed = (crisisCount >= 2 && targetH < d.happy) ? 0.12 : 0.06;
          d.happy += (targetH - d.happy) * Math.min(1, sdt * hSpeed);
          if (d.happy > happyCap) d.happy = happyCap;

          if ((d.fedTimer || 0) > 0) d.fedTimer = Math.max(0, d.fedTimer - sdt);
          if ((d.restedTimer || 0) > 0) d.restedTimer = Math.max(0, d.restedTimer - sdt);

          if ((d.cleanTimer || 0) > 0) d.cleanTimer = Math.max(0, d.cleanTimer - sdt);

          // Prison detention strictly bypasses the 24-hour schedule engine
          if (d.detained) {
            d.sleeping = false;
            d.isMoving = false;
            d.travelState = null;
            d.mealPending = false;
            d.happy = Math.max(0, d.happy + (EXPANSION_CONFIG.prisonDetainHappyPerHour / HOUR_DURATION_SEC) * sdt);
            d.scheduleActivity = 'work';
            continue;
          }

          // Evaluate schedule block for current hour (only overrides when not manually traveling or defending an incident)
          if (d.homeRoomId == null && d.roomId != null) d.homeRoomId = d.roomId;
          const dwSched = getDwellerSchedule(schedules, d.scheduleId);
          const curAct = getActivityAtHour(schedules, d.scheduleId, clockNow.hour);
          const prevAct = d.scheduleActivity;
          d.scheduleActivity = curAct;
          const curRoomObj = getRoomById(d.roomId);
          const inIncidentRoom = Boolean(curRoomObj && curRoomObj.incident);

          // Open a meal window whenever entering an 'eat' block
          if (curAct === 'eat' && prevAct !== 'eat') {
            d.mealPending = true;
            d.mealGraceTimer = MEAL_GRACE_SEC;
            d.mealWindowKey = `${state.day}:${clockNow.hour}`;
          }
          // Tick grace window once 'eat' ends (1 game hour extra to arrive at diner)
          if (d.mealPending && curAct !== 'eat') {
            d.mealGraceTimer = (d.mealGraceTimer || 0) - sdt;
            if (d.mealGraceTimer <= 0) {
              d.mealPending = false;
              d.mealGraceTimer = 0;
              if (!state.pauseDrain) {
                d.missedMeals = (d.missedMeals || 0) + 1;
                d.fedTimer = 0;
                d.say = '错过开饭了…';
                d.sayTimer = 2.8;
              }
            }
          }

          if ((d.stimpakCooldown || 0) > 0) d.stimpakCooldown = Math.max(0, d.stimpakCooldown - sdt);

          // Powered medbay provides 2x natural HP regeneration (even between 75%-90% HP)
          const inPoweredMedbay = Boolean(curRoomObj && curRoomObj.type === 'medbay' && isRoomPoweredNow(curRoomObj));
          if (!waterZero && d.hp < d.maxHp && !d.sleeping) {
            const regenMult = inPoweredMedbay ? MEDBAY_REGEN_MULT : 1.0;
            d.hp = Math.min(d.maxHp, d.hp + BASE_HP_REGEN_PER_SEC * regenMult * sdt);
          }

          // Auto-medbay workflow (HP < 75% auto-routes to open medbay patient bed & auto-uses stimpaks)
          if (d.medbayPatient) {
            if (d.hp >= d.maxHp * AUTO_MEDBAY_HP_RATIO) {
              const backId = d.medbayReturnRoomId ?? d.homeRoomId;
              d.medbayPatient = false;
              d.medbayWaiting = false;
              d.medbayReturnRoomId = null;
              if (backId != null && d.roomId !== backId && getRoomById(backId)) {
                startDwellerTravel(d, backId, 'schedule');
              }
            } else if (!d.travelState && curRoomObj && curRoomObj.type === 'medbay') {
              if (state.stim > 0 && (d.stimpakCooldown || 0) <= 0 && !coreRules.isStimpakBlocked(d)) {
                healDweller(d, { auto: true });
              }
            } else if (!d.travelState && (!curRoomObj || curRoomObj.type !== 'medbay')) {
              const retryMed = state.rooms.find(r => r.type === 'medbay' && canDwellerOccupyRoom(d, r, 'patient'));
              if (retryMed) {
                d.medbayWaiting = false;
                startDwellerTravel(d, retryMed.id, 'medbay');
              } else {
                d.medbayPatient = false;
                d.medbayWaiting = state.rooms.some(r => r.type === 'medbay');
              }
            }
          } else if (!inIncidentRoom && !(d.travelState && d.travelState.reason === 'manual') && coreRules.needsAutoMedbay(d)) {
            const openMed = state.rooms.find(r => r.type === 'medbay' && canDwellerOccupyRoom(d, r, 'patient'));
            if (openMed) {
              d.medbayPatient = true;
              d.medbayWaiting = false;
              if (d.medbayReturnRoomId == null) d.medbayReturnRoomId = d.homeRoomId ?? d.roomId;
              startDwellerTravel(d, openMed.id, 'medbay');
              d.say = '去医务室包扎一下';
              d.sayTimer = 2.6;
            } else if (state.rooms.some(r => r.type === 'medbay')) {
              d.medbayWaiting = true;
            }
          } else {
            d.medbayWaiting = false;
          }

          const effectiveAct = d.mealPending ? 'eat' : curAct;
          const homeTypeNow = getRoomById(d.homeRoomId)?.type;
          const activeOpsTrip = Boolean(d.travelState && (
            d.travelState.reason === 'emergency' ||
            d.travelState.reason === 'repair' ||
            d.travelState.reason === 'cleanup' ||
            (d.travelState.reason === 'patrol' && curAct === 'work')
          ));
          const onActiveOpsJob =
            (homeTypeNow === 'emergency' && state.rooms.some(x => x.incident)) ||
            (homeTypeNow === 'repair' && (curRoomObj?.damaged || curRoomObj?.aged) && curAct === 'work') ||
            (homeTypeNow === 'recycling' && (curRoomObj?.trashCount || 0) > 0 && curAct === 'work') ||
            (homeTypeNow === 'emergency' && curAct === 'work' && curRoomObj && curRoomObj.id !== d.homeRoomId);
          if (!d.medbayPatient && !inIncidentRoom && !activeOpsTrip && !onActiveOpsJob && !(d.travelState && d.travelState.reason === 'manual')) {
            const wantRoomId = resolveTargetRoomForActivity(
              effectiveAct,
              state.rooms,
              d.homeRoomId ?? d.roomId,
              d.roomId,
              dwSched,
              (rm, role) => canDwellerOccupyRoom(d, rm, role),
            );
            const alreadyTravelingThere = Boolean(d.travelState && d.travelState.targetRoomId === wantRoomId);
            if (wantRoomId != null && d.roomId !== wantRoomId && !alreadyTravelingThere) {
              startDwellerTravel(d, wantRoomId, 'schedule');
              if (prevAct !== curAct && !d.sayTimer) {
                d.say = curAct === 'eat' ? '开饭啦！' : (curAct === 'sleep' ? '困了，去睡啦' : (curAct === 'rest' ? '休息一会儿～' : '上班打卡！'));
                d.sayTimer = 2.6;
              }
            }
            if (!d.travelState && (wantRoomId == null || d.roomId === wantRoomId)) {
              if (d.mealPending && curRoomObj && curRoomObj.type === 'diner') {
                consumeDwellerMeal(d, curRoomObj);
              }
              if (curAct === 'sleep' && !d.mealPending) {
                d.sleeping = true;
                d.restedTimer = ROUTINE_BUFF_DURATION_SEC;
                if (!waterZero) {
                  d.hp = Math.min(d.maxHp, d.hp + 1.8 * (inPoweredMedbay ? MEDBAY_REGEN_MULT : 1.0) * sdt);
                }
                d.happy = Math.min(happyCap, d.happy + 0.7 * sdt);
              } else if (effectiveAct === 'eat') {
                d.sleeping = false;
                d.happy = Math.min(happyCap, d.happy + 0.9 * sdt);
              } else if (curAct === 'rest') {
                d.sleeping = false;
                d.happy = Math.min(happyCap, d.happy + 0.5 * sdt);
              } else {
                d.sleeping = false;
              }
            }
          }
        }

        const prevMoveX = d.x;
        const baseWalkPx = Math.max(48, layout.cellW * 0.62);
        const sprintMult = (d.travelState?.reason === 'emergency' || d.travelState?.reason === 'repair') ? 1.45 : 1.0;
        const walkSpeedPx = baseWalkPx * sprintMult;
        const fpsHoldingElev = Boolean(fpsState && fpsState.open && (fpsState.ridingElev || getRoomById(fpsState.roomId)?.type === 'elevator'));

        if (d.travelState && !d.downed) {
          const ts = d.travelState;
          const targetRm = getRoomById(ts.targetRoomId);
          if (!targetRm) {
            d.travelState = null;
            d.travelTargetRoomId = null;
            d.pendingRoomId = null;
            d.worldRow = null;
          } else {
            const finishArrival = () => {
              const reason = ts.reason || 'manual';
              d.roomId = targetRm.id;
              if (reason === 'manual') d.pendingRoomId = null;
              d.travelState = null;
              d.travelTargetRoomId = null;
              d.roaming = false;
              d.roamTargetX = null;
              d.worldRow = null;
              d.sleeping = (reason === 'schedule' && d.scheduleActivity === 'sleep' && !d.mealPending);
              if (d.mealPending && targetRm.type === 'diner') {
                consumeDwellerMeal(d, targetRm);
              }
              d.say = d.sleeping
                ? '晚安'
                : (reason === 'schedule' && d.scheduleActivity === 'eat'
                    ? pick(['晚饭真香！', '能量补满～', '开动！'])
                    : pick(SPEECH_LINES[targetRm.type] || ['已就位！']));
              d.sayTimer = 2.4;
              if (selectedRoomId === targetRm.id || selectedRoomId === d.roomId) renderInspector();
              updateUI();
              saveGame();
            };

            if (!Number.isFinite(d.x)) {
              const c = roomCenterWorld(targetRm);
              d.x = c.x; d.targetX = c.x; d.y = c.y;
            }

            if (ts.phase === 'toTarget') {
              const destX = layout.x0 + (targetRm.col + targetRm.width * 0.5) * layout.cellW;
              const destY = targetRm.row === 0 ? layout.groundY - 6 : layout.groundY + targetRm.row * layout.cellH - 6;
              d.worldRow = targetRm.row;
              d.targetX = destX;
              const dx = destX - d.x;
              if (Math.abs(dx) <= Math.max(6, walkSpeedPx * sdt)) {
                d.x = destX;
                d.y = destY;
                finishArrival();
              } else {
                const step = Math.sign(dx) * walkSpeedPx * sdt;
                d.x += step;
                d.dir = Math.sign(dx);
                d.y += (destY - d.y) * Math.min(1, sdt * 6.0);
              }
            } else if (ts.phase === 'toElev') {
              const elevX = layout.x0 + (ts.elevatorCol + 0.5) * layout.cellW;
              const elevY = ts.fromRow === 0 ? layout.groundY - 6 : layout.groundY + ts.fromRow * layout.cellH - 6;
              d.worldRow = ts.fromRow;
              d.targetX = elevX;
              const dx = elevX - d.x;
              // Stop right outside the elevator cab center if cab isn't here yet
              const cabHere = Math.abs(state.elevatorY - ts.fromRow) < 0.14;
              const stopDist = cabHere ? Math.max(6, walkSpeedPx * sdt) : Math.max(layout.cellW * 0.28, 22);
              if (Math.abs(dx) <= stopDist) {
                d.x = cabHere ? elevX : (elevX - Math.sign(dx || 1) * stopDist);
                d.y = elevY;
                ts.phase = 'waitElev';
                if (!fpsHoldingElev && !elev3d.modalOpen) state.elevatorTargetRow = ts.fromRow;
              } else {
                d.x += Math.sign(dx) * walkSpeedPx * sdt;
                d.dir = Math.sign(dx);
                d.y += (elevY - d.y) * Math.min(1, sdt * 6.0);
              }
            } else if (ts.phase === 'waitElev') {
              d.worldRow = ts.fromRow;
              const elevX = layout.x0 + (ts.elevatorCol + 0.5) * layout.cellW;
              if (!fpsHoldingElev && !elev3d.modalOpen && state.elevatorTargetRow !== ts.fromRow) {
                state.elevatorTargetRow = ts.fromRow;
              }
              if (Math.abs(state.elevatorY - ts.fromRow) < 0.14) {
                d.targetX = elevX;
                const dx = elevX - d.x;
                if (Math.abs(dx) <= Math.max(2, walkSpeedPx * sdt)) {
                  d.x = elevX;
                  ts.phase = 'inElev';
                  if (!fpsHoldingElev && !elev3d.modalOpen) state.elevatorTargetRow = ts.toRow;
                } else {
                  d.x += Math.sign(dx) * walkSpeedPx * sdt;
                  d.dir = Math.sign(dx);
                }
              } else {
                d.targetX = d.x;
              }
            } else if (ts.phase === 'inElev') {
              const elevX = layout.x0 + (ts.elevatorCol + 0.5) * layout.cellW;
              d.x = elevX;
              d.targetX = elevX;
              d.worldRow = state.elevatorY;
              d.y = state.elevatorY === 0 ? layout.groundY - 6 : layout.groundY + state.elevatorY * layout.cellH - 6;
              if (!fpsHoldingElev && !elev3d.modalOpen && state.elevatorTargetRow !== ts.toRow) {
                state.elevatorTargetRow = ts.toRow;
              }
              if (Math.abs(state.elevatorY - ts.toRow) < 0.12) {
                d.worldRow = ts.toRow;
                ts.phase = 'toTarget';
                // Release manual elevator target if no other traveler or FPS player is using it
                const otherElevUser = state.dwellers.some(o => o !== d && o.travelState && (o.travelState.phase === 'waitElev' || o.travelState.phase === 'inElev'));
                if (!otherElevUser && !fpsHoldingElev && !elev3d.modalOpen && state.elevatorTargetRow === ts.toRow) {
                  state.elevatorTargetRow = null;
                }
              }
            }
          }
        } else {
          const r = getRoomById(d.roomId);
          if (r) {
            const rx = layout.x0 + r.col * layout.cellW + 18;
            const rw = Math.max(10, r.width * layout.cellW - 36);
            const ty = r.row === 0 ? layout.groundY - 6 : layout.groundY + r.row * layout.cellH - 6;
            const canFreeRoam = isNonTaskRoomType(r.type) && !r.incident && !d.sleeping && d.scheduleActivity !== 'eat';
            const drivenBy3DWander = !d.roaming && !d.sleeping && isYuukaGLBReady?.() && (d.uniqueLook === 'yuuka' || d.name === '优香');

            if ((!canFreeRoam || d.sleeping) && d.roaming) {
              d.roaming = false;
              d.roamTargetX = null;
              d.worldRow = null;
            }

            if (!d.downed && !drivenBy3DWander) {
              d.moodTick -= sdt;
              if (d.moodTick <= 0) {
                d.moodTick = rand(4.5, 9.5);
                if (canFreeRoam && Math.random() < 0.45) {
                  const span = findSameRowWalkableSpan(state.rooms, r.row, r.col);
                  const roamCandidates = span.rooms.filter(cr => cr.type !== 'elevator');
                  if (roamCandidates.length > 1) {
                    const pickRm = pick(roamCandidates);
                    if (pickRm.id !== r.id) {
                      const prx = layout.x0 + pickRm.col * layout.cellW + 22;
                      const prw = Math.max(10, pickRm.width * layout.cellW - 44);
                      d.roaming = true;
                      d.roamTargetX = prx + Math.random() * prw;
                      d.worldRow = r.row;
                      d.targetX = d.roamTargetX;
                    } else {
                      d.roaming = true;
                      d.roamTargetX = rx + Math.random() * rw;
                      d.worldRow = r.row;
                      d.targetX = d.roamTargetX;
                    }
                  } else {
                    d.roaming = false;
                    d.roamTargetX = null;
                    d.worldRow = null;
                    d.targetX = rx + Math.random() * rw;
                  }
                } else {
                  d.roaming = false;
                  d.roamTargetX = null;
                  d.worldRow = null;
                  d.targetX = rx + Math.random() * rw;
                }
                if (Math.random() < 0.14 && !d.sayTimer) {
                  d.say = pick(r.incident ? SPEECH_LINES.incident : (SPEECH_LINES[r.type] || ['真不错']));
                  d.sayTimer = 2.8;
                }
              }
            } else if (!d.downed && drivenBy3DWander) {
              d.moodTick -= sdt;
              if (d.moodTick <= 0) {
                d.moodTick = rand(5.5, 10.5);
                if (canFreeRoam && Math.random() < 0.35) {
                  const span = findSameRowWalkableSpan(state.rooms, r.row, r.col);
                  const otherRooms = span.rooms.filter(cr => cr.type !== 'elevator' && cr.id !== r.id);
                  if (otherRooms.length > 0) {
                    const pickRm = pick(otherRooms);
                    const prx = layout.x0 + pickRm.col * layout.cellW + 22;
                    const prw = Math.max(10, pickRm.width * layout.cellW - 44);
                    d.roaming = true;
                    d.roamTargetX = prx + Math.random() * prw;
                    d.worldRow = r.row;
                    d.targetX = d.roamTargetX;
                  }
                }
                if (Math.random() < 0.18 && !d.sayTimer) {
                  d.say = pick(r.incident ? SPEECH_LINES.incident : (SPEECH_LINES[r.type] || ['计算完毕！']));
                  d.sayTimer = 2.8;
                }
              }
            }
            if (!d.x) { d.x = d.targetX || rx + rw * 0.5; d.targetX = d.x; d.y = ty; }
            if (!d.downed && d.roaming && typeof d.roamTargetX === 'number') {
              const dx = d.roamTargetX - d.x;
              d.targetX = d.roamTargetX;
              if (Math.abs(dx) <= Math.max(2, walkSpeedPx * 0.65 * sdt)) {
                d.x = d.roamTargetX;
                // Keep roaming flag cleared only when back inside home room so Yuuka returns to local wander
                if (d.x >= rx - 10 && d.x <= rx + rw + 10) {
                  d.roaming = false;
                  d.roamTargetX = null;
                  d.worldRow = null;
                }
              } else {
                d.x += Math.sign(dx) * walkSpeedPx * 0.65 * sdt;
                d.dir = Math.sign(dx);
              }
            } else if (!d.downed && !drivenBy3DWander) {
              if (d.sleeping) {
                d.targetX = d.x;
              } else {
                const moved = coreRules.stepLinearHorizontalMotion(
                  d.x,
                  typeof d.targetX === 'number' ? d.targetX : d.x,
                  walkSpeedPx * 0.55,
                  sdt,
                  d.dir || 1,
                );
                d.x = moved.x;
                d.dir = moved.dir;
              }
            }
            d.y += (ty - d.y) * Math.min(1, sdt * 2.0);
          }
        }
        const inElevNow = Boolean(d.travelState && d.travelState.phase === 'inElev');
        const stepDist = (Number.isFinite(prevMoveX) && Number.isFinite(d.x) && !inElevNow && !d.downed && !d.sleeping)
          ? Math.abs(d.x - prevMoveX)
          : 0;
        d.isMoving = stepDist > 0.05;
        if (d.isMoving) {
          const strideFreq = layout.cellW > 0 ? (18 / Math.max(60, layout.cellW)) : 0.18;
          d.walkPhase = (d.walkPhase || 0) + stepDist * strideFreq;
        }
      } else if (d.status === 'wasteland' && d.waste) {
        const fcVeh = coreRules.getForecourtVehicleBonus(coreRules.ensureForecourtState(state));
        if (d.waste.returning) {
          d.waste.returnTime -= sdt * fcVeh.returnSpeedMult;
          if (d.waste.returnTime <= 0) {
            const c = d.waste.caps || 0, st = d.waste.stim || 0, ra = d.waste.radaway || 0;
            state.caps += c;
            state.stim = Math.min(maxR.stim, state.stim + st);
            state.radaway = Math.min(maxR.radaway, (state.radaway || 0) + ra);
            d.status = 'vault';
            const home = state.rooms.find(r => r.type === 'quarters') || state.rooms.find(r => r.type === 'power');
            d.roomId = home ? home.id : null;
            d.recentWasteReturnTimer = DAY_DURATION_SEC;
            const gearN = (d.waste.gear || []).length;
            const zoneName = d.waste.squadZone || '避难所外围';
            const distKm = (d.waste.dist || 0).toFixed(1);
            d.waste = null; doorOpenAnim = 1;
            sfx.upgrade();
            toast(`${d.name} 自【${zoneName}】归来 (${distKm}km)：+${c}瓶盖${st ? ` +${st}针` : ''}${ra ? ` +${ra}消辐` : ''}${gearN ? ` +${gearN}装备` : ''}`, 'warn');
            if (document.getElementById('wasteModal').classList.contains('show')) renderWasteModal();
          }
        } else {
          d.waste.time += sdt;
          d.waste.dist = (d.waste.dist || 0) + sdt * (0.04 + effStat(d, 'A') * 0.004) * fcVeh.speedMult;
          checkUnlockOutposts(d.waste.dist, true);
          d.waste.eventTimer -= sdt;
          if (d.waste.eventTimer <= 0) {
            d.waste.eventTimer = rand(15, 25);
            const ev = pick(WASTE_EVENTS);
            const zone = getWastelandZone(d.waste.squadZoneId);
            const formB = (d.waste.squadMelee != null || d.waste.squadRanged != null)
              ? computeFormationBonus(d.waste.squadMelee || 0, d.waste.squadRanged || 0)
              : computeFormationBonus(0, 0);
            const c = Math.round((randInt(ev.caps[0], ev.caps[1]) + Math.round((d.waste.dist || 0) * 4)) * zone.capsMult * formB.capsMult * fcVeh.capsBonusMult);
            const cs = getCombatStats(d);
            const wMat = coreRules.ensureMaterials(state);
            const wMaxM = coreRules.getMaxMaterials(state);
            const rawD = randInt(ev.dmg[0], ev.dmg[1]);
            const ammoKind = WEAPON_AMMO_KIND[d.weapon] ?? null;
            let dmgMult = zone.dmgMult * formB.dmgMult;
            if (rawD > 0 && ammoKind) {
              if (wMat[ammoKind] >= 1) {
                wMat[ammoKind] = Math.max(0, wMat[ammoKind] - 1);
              } else {
                dmgMult *= 1.35; // takes more damage without ammo in wasteland
              }
            }
            const defAvg = (cs.pdef + cs.mdef) * 0.5;
            const dmg = Math.max(0, Math.round(rawD * dmgMult * 100 / (100 + defAvg * 3.5)));
            const radGain = Math.max(2, Math.round(rand(4, 11) * zone.radMult * formB.radMult * Math.max(0.35, 1.15 - effStat(d, 'E') * 0.08)));
            d.waste.caps += c;
            d.waste.gear = d.waste.gear || [];
            if (ev.stim) d.waste.stim = (d.waste.stim || 0) + ev.stim;
            let gotRad = 0;
            if (Math.random() < 0.28) { gotRad = 1; d.waste.radaway = (d.waste.radaway || 0) + 1; }
            if (Math.random() < 0.35 + zone.scrapBonus) {
              wMat.scrapMetal = Math.min(wMaxM.scrapMetal, wMat.scrapMetal + 1);
              d.waste.scrapMetal = (d.waste.scrapMetal || 0) + 1;
            }
            if (Math.random() < 0.30 + zone.scrapBonus) {
              wMat.recycledPlastic = Math.min(wMaxM.recycledPlastic, wMat.recycledPlastic + 1);
              d.waste.recycledPlastic = (d.waste.recycledPlastic || 0) + 1;
            }
            let supplyTxt = '';
            if (ev.food) {
              const fAmt = randInt(ev.food[0], ev.food[1]);
              state.food = Math.min(maxR.food, state.food + fAmt);
              supplyTxt += ` +${fAmt}食物`;
            }
            if (ev.water) {
              const wAmt = randInt(ev.water[0], ev.water[1]);
              state.water = Math.min(maxR.water, state.water + wAmt);
              supplyTxt += ` +${wAmt}水源`;
            }
            if (ev.power) {
              const pAmt = randInt(ev.power[0], ev.power[1]);
              state.power = Math.min(maxR.power, state.power + pAmt);
              supplyTxt += ` +${pAmt}电力`;
            }
            let dropTxt = '';
            if (ev.gearChance && Math.random() < ev.gearChance * zone.gearChanceMult) {
              const rRoll = Math.random();
              if (((d.waste.dist || 0) >= 1.5 || zone.id === 'ruins') && rRoll < 0.22) {
                const pt = pick(PETS.filter(x => x.id !== 'none'));
                if (!state.invPets) state.invPets = [];
                state.invPets.push(pt.id);
                recordWasteLootItem(d, 'pet', pt);
                dropTxt = ` +${pt.name}`;
              } else if (rRoll < 0.50) {
                const w = pick(WEAPONS.filter(x => x.id !== 'fist' && x.id !== 'ellen_shears' && x.id !== 'seele_scythe' && x.id !== 'dark_seele_claw' && x.id !== 'logic_reason'));
                state.invWeapons.push(w.id);
                recordWasteLootItem(d, 'weapon', w);
                dropTxt = ` +${w.name}`;
              } else if (rRoll < 0.80) {
                const o = pick(OUTFITS.slice(1));
                state.invOutfits.push(o.id);
                recordWasteLootItem(d, 'outfit', o);
                dropTxt = ` +${o.name}`;
              } else {
                const ot = pick(OTHERS.filter(x => x.id !== 'none'));
                if (!state.invOthers) state.invOthers = [];
                state.invOthers.push(ot.id);
                recordWasteLootItem(d, 'other', ot);
                dropTxt = ` +${ot.name}`;
              }
            }
            d.hp = Math.max(10, d.hp - dmg);
            d.rad = clamp((d.rad || 0) + radGain, 0, 75);
            let autoTxt = '';
            if (d.hp < d.maxHp * 0.4 && (d.waste.carryStim || 0) > 0 && !coreRules.isStimpakBlocked(d)) {
              const healAmt = coreRules.getStimpakHealAmount(d.maxHp);
              d.waste.carryStim--;
              d.hp = Math.min(d.maxHp, d.hp + healAmt);
              autoTxt += ` · 自动治疗+${healAmt}HP`;
            }
            if (d.rad >= 35 && (d.waste.carryRad || 0) > 0) {
              d.waste.carryRad--; d.rad = 0; autoTxt += ' · 自动清除辐射';
            }
            const evKind = (ev.txt.includes('尸鬼') || ev.txt.includes('掠夺者'))
              ? 'combat'
              : (ev.txt.includes('辐射风暴') ? 'hazard' : (dropTxt || ev.stim || gotRad ? 'loot' : 'info'));
            const evLine = `[${d.waste.dist.toFixed(1)}km] ${ev.txt} (+${c}瓶盖${supplyTxt}${ev.stim ? ` +${ev.stim}治疗针` : ''}${gotRad ? ' +1消辐宁' : ''}${dropTxt}${dmg ? ` -${dmg}HP` : ''} +${radGain}辐射${autoTxt})`;
            pushWasteTimeline(d, evKind, evLine);
            const isChoiceHost = !d.waste.squadId || Boolean(d.waste.isSquadLeader);
            if (isChoiceHost && !d.waste.pendingChoice && Math.random() < 0.38) {
              const ch = rollWastelandChoice();
              d.waste.pendingChoice = ch;
              toast(`外勤遇险【${ch.title}】！请打开「探索」做出抉择`, 'warn');
              pushWasteTimeline(d, 'choice', `[抉择] 遭遇【${ch.title}】，等待指令…`);
            }
            if (ev.txt && ev.txt.includes('尸鬼') && typeof unlockEnemyCodexEntry === 'function') unlockEnemyCodexEntry('ghoul');
            if (typeof ensureCodex === 'function') ensureCodex();
            if (document.getElementById('wasteModal').classList.contains('show')) renderWasteModal();
          }
        }
      }
    }

    // Elevator movement (honors manual floor selection from 3D inspector!)
    const maxElevRow = Math.max(1, ...state.rooms.filter(r => r.type === 'elevator').map(r => r.row));
    const targetE = 1 + (Math.sin(globalT * 0.45) * 0.5 + 0.5) * (maxElevRow - 0.5);
    const desiredE = (state.elevatorTargetRow != null) ? state.elevatorTargetRow : targetE;
    state.elevatorY += (desiredE - state.elevatorY) * Math.min(1, sdt * 1.85);

    // Random incidents (including raiders!)
    incidentTimer -= sdt;
    if (incidentTimer <= 0) {
      incidentTimer = rand(52, 92);
      const candidates = state.rooms.filter(r => r.type !== 'elevator' && !r.incident);
      if (candidates.length) triggerIncident(pick(candidates));
    }

    // Radio gacha cooldown tick (auto random visitors permanently disabled per PRD v2)
    if (state.radioGacha && (state.radioGacha.cooldownSec || 0) > 0) {
      state.radioGacha.cooldownSec = Math.max(0, state.radioGacha.cooldownSec - sdt);
    }

    if (Math.floor(timeAcc * 4) !== Math.floor((timeAcc - sdt) * 4)) updateUI();
    saveTimer += dt;
    if (saveTimer >= 12) { saveTimer = 0; saveGame(); }
  }



  const vault3d = createVault3DEngine(THREE, {
    COLS,
    ROWS,
    ROOM_TYPES,
    getState: () => state,
    getRoomById,
    getOutfit,
    getLayout: () => layout,
    getSelectedDwellerId: () => selectedDwellerId,
    getGlobalT: () => globalT,
    getDoorOpenAnim: () => doorOpenAnim,
    onSyncModalControls: () => syncElev3DModalControls(),
    onRefreshModalButtons: () => refreshElev3DModalButtons(),
    isFpsOpen: () => Boolean(fpsState && fpsState.open),
    isRoomPowered: (r) => isRoomPoweredNow(r),
    getRoomPowerStatus: (r) => getRoomPowerStatusNow(r),
    getFpsActor: () => {
      if (!fpsState || !fpsState.open) return null;
      const rm = getRoomById(fpsState.roomId);
      const row = fpsState.ridingElev ? Math.round(state.elevatorY) : (rm ? rm.row : 0);
      return { open: true, x: fpsState.x, z: fpsState.z, row };
    },
    toast,
    sfx,
    initialQualityTier,
    initialCharacterStyle,
    onGLBCharacterReady: (charId) => {
      clearPortraitCache();
      if (charId === 'yuuka' && document.getElementById('codexModal')?.classList.contains('show')) {
        renderCodexModal();
      }
      if (charId === 'yuuka' && document.getElementById('dwellerCardModal')?.classList.contains('show')) {
        const y = state.dwellers.find(x => x.uniqueLook === 'yuuka' || x.name === '优香');
        if (y && selectedDwellerId === y.id) openDwellerCard(y.id);
      }
    },
  });
  const {
    elev3d,
    elev3dReady,
    initElev3D,
    applySkyLighting,
    applyQualityTier,
    setCharacterStyle,
    getCharacterStyle,
    captureDwellerPortrait,
    clearPortraitCache,
    disposeObject3D,
    roomCellBounds3D,
    getRoomDepth3D,
    hasAdjacentRoom,
    getDoorOpenProgress,
    getDwellerVisualHeight,
    getDwellerHeightScale,
    syncVault3DRooms,
    syncVault3DDwellers,
    stepElev3DRig,
    updateInteriorLightPool,
    stepShadowRefresh,
    requestShadowUpdate,
    setRoomsScaleX,
    triggerGLBFilePicker,
    loadCustomGLBFromFile,
    loadYuukaGLB,
    isYuukaGLBReady,
    loadZombieGLB,
    isZombieGLBReady,
    triggerHelicopterEvent,
    getHelicopterState,
    VAULT_FLOOR_THICK,
    VAULT_CEIL_THICK,
    VAULT_WALL_THICK,
  } = vault3d;

  // ==================== RENDER ====================
  const bgCanvas = document.getElementById('bgCanvas');
  const bgCtx = bgCanvas ? bgCanvas.getContext('2d') : null;
  const canvas = document.getElementById('gameCanvas');
  let ctx = canvas.getContext('2d');
  const fgCtx = ctx;
  let _inlineHostEl = null;
  let _fpsHostEl = null;
  let _fpsCoordsEl = null;
  let _elev3dViewportEl = null;
  let _lastFpsCoords = '';
  let _lastInlineShakeTransform = '';
  const _inlineVisBounds = { minX: -30, maxX: 30, minY: -40, maxY: 20 };
  const _fpsLampDesc = { x: 0, y: 0, z: 0, color: 0xfffbeb, intensity: 0.34, distance: 8.5, decay: 1.5 };

  let _appViewportW = 800;
  let _appViewportH = 600;
  const _isIOSDevice = typeof navigator !== 'undefined' && /iphone|ipad|ipod/i.test(navigator.userAgent || '');
  const isStandalonePWA = () => {
    try {
      return (
        window.matchMedia?.('(display-mode: standalone)')?.matches === true ||
        window.navigator?.standalone === true
      );
    } catch {
      return false;
    }
  };

  function syncViewportVars() {
    const app = document.getElementById('app');
    if (!app) return;
    const vv = window.visualViewport;
    let vw = Math.max(
      window.innerWidth || 0,
      document.documentElement.clientWidth || 0,
      vv ? Math.round(vv.width) : 0,
    ) || 800;
    let vh = Math.max(
      window.innerHeight || 0,
      document.documentElement.clientHeight || 0,
      vv ? Math.round(vv.height) : 0,
    ) || 600;

    // On iOS standalone PWA in portrait, WebKit can under-report clientHeight/innerHeight by the
    // home-indicator safe area (~34-60px), leaving a blank strip at the bottom of the rotated app.
    if (_isIOSDevice && isStandalonePWA() && vh > vw && window.screen) {
      const scrW = Math.min(window.screen.width || 0, window.screen.height || 0);
      const scrH = Math.max(window.screen.width || 0, window.screen.height || 0);
      if (scrW > 0 && scrH > scrW) {
        if (vh < scrH) vh = scrH;
        if (vw < scrW) vw = scrW;
      }
    }

    _appViewportW = vw;
    _appViewportH = vh;
    app.style.setProperty('--app-vw', `${vw}px`);
    app.style.setProperty('--app-vh', `${vh}px`);
  }

  function resize() {
    syncViewportVars();
    const stage = document.getElementById('stage');
    const w = stage.clientWidth || 800, h = stage.clientHeight || 520;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    fgCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (bgCanvas && bgCtx) {
      bgCanvas.width = Math.round(w * dpr); bgCanvas.height = Math.round(h * dpr);
      bgCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    ctx = fgCtx;
    layout.canvasW = w; layout.canvasH = h;
    const padX = Math.max(42, w * 0.036);
    const maxW = w - padX * 2;
    const groundY = clamp(h * 0.27, 128, 190);
    const availH = h - groundY - 24;
    const cellW = clamp(maxW / COLS, 84, 160);
    const cellH = clamp(Math.min(availH / VISIBLE_ROWS, cellW * 0.72), 68, 118);
    layout.cellW = cellW; layout.cellH = cellH; layout.groundY = groundY;
    layout.x0 = (w - cellW * COLS) * 0.5; layout.y0 = groundY;
  }

  const screenToCell = (px, py) => ({ col: Math.floor((px - layout.x0) / layout.cellW), row: Math.floor((py - layout.groundY) / layout.cellH) + 1 });

  function getCurrentSkyState() {
    const dayTime = state ? (state.dayTime || 0) : 0;
    if (skyWeather && typeof skyWeather.computeSkyWeatherState === 'function') {
      return skyWeather.computeSkyWeatherState(dayTime, DAY_DURATION_SEC);
    }
    return null;
  }

  function drawDistantSkyBackdrop(w, h) {
    // True sky at INFINITY: drawn in screen space (only tiny 8% parallax on clouds!)
    // so the sun, moon & clouds NEVER move faster than the 3D mountains in front of them!
    const skyState = getCurrentSkyState();
    const dp = skyState ? skyState.dayProgress : ((state.dayTime || 0) / DAY_DURATION_SEC);
    const isDay = skyState ? skyState.isDay : (dp < 0.72);
    // Track where groundY appears on screen vertically with a +40px bleed below horizon to avoid seams on zoom/shake
    const screenGroundY = (layout.groundY - h * 0.5 - cam.y) * cam.zoom + h * 0.5;
    const skyBot = Math.max(screenGroundY + 40, h * 0.35);

    const sky = ctx.createLinearGradient(0, 0, 0, skyBot);
    if (skyState) {
      sky.addColorStop(0.00, skyState.skyTop);
      sky.addColorStop(0.56, skyState.skyMid);
      sky.addColorStop(1.00, skyState.skyHorizon);
    } else if (isDay) {
      sky.addColorStop(0.00, '#071522');
      sky.addColorStop(0.32, '#0f2f3f');
      sky.addColorStop(0.62, '#2d5754');
      sky.addColorStop(0.84, '#8b7a44');
      sky.addColorStop(0.95, '#d69c4c');
      sky.addColorStop(1.00, '#f0c574');
    } else {
      sky.addColorStop(0.00, '#02060d');
      sky.addColorStop(0.45, '#071421');
      sky.addColorStop(0.78, '#13282a');
      sky.addColorStop(1.00, '#3a3929');
    }
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, Math.max(h, skyBot));

    // Twinkling stars (0% pan — infinitely far away!)
    const starAlphaBase = skyState ? Math.max(0.18, skyState.starAlpha) : (isDay ? 0.22 : 0.92);
    for (let i = 0; i < 64; i++) {
      const rx = ((i * 197.3) % 1000) / 1000;
      const ry = ((i * 353.7) % 1000) / 1000;
      const sxp = rx * w;
      const syp = ry * Math.max(60, skyBot - 55) * (isDay ? 0.65 : 0.95);
      const tw = 0.45 + 0.55 * Math.sin(globalT * (1.2 + (i % 5) * 0.4) + i * 2.1);
      ctx.fillStyle = `rgba(255,250,230,${starAlphaBase * tw})`;
      ctx.fillRect(sxp, syp, (i % 7 === 0) ? 2.1 : 1.3, (i % 7 === 0) ? 2.1 : 1.3);
    }

    // Sun / moon anchored high in sky (tiny 4% horizontal pan so it feels truly distant!)
    const sunParX = clamp(-cam.x * 0.04, -36, 36);
    const sx = w * (skyState ? skyState.sunXNorm : (0.18 + dp * 0.64)) + sunParX;
    const sy = clamp(skyBot * (skyState ? skyState.sunYNorm : 0.34), 38, Math.max(58, skyBot - 78));
    if (isDay) {
      ctx.save();
      ctx.translate(sx, sy);
      ctx.globalAlpha = 0.07;
      ctx.fillStyle = '#fde68a';
      for (let i = 0; i < 6; i++) {
        ctx.save();
        ctx.rotate((i / 6) * Math.PI * 2 + globalT * 0.03);
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-16, -260); ctx.lineTo(16, -260); ctx.closePath(); ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }
    const halo = ctx.createRadialGradient(sx, sy, 6, sx, sy, 150);
    halo.addColorStop(0, isDay ? 'rgba(255,250,215,0.96)' : 'rgba(220,240,255,0.9)');
    halo.addColorStop(0.2, isDay ? 'rgba(255,215,120,0.48)' : 'rgba(160,205,235,0.25)');
    halo.addColorStop(0.55, isDay ? 'rgba(240,175,90,0.12)' : 'rgba(100,150,190,0.05)');
    halo.addColorStop(1, 'rgba(255,190,80,0)');
    ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(sx, sy, 150, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = isDay ? '#fffbe6' : '#e2f1ff';
    ctx.beginPath(); ctx.arc(sx, sy, isDay ? 17 : 13, 0, Math.PI * 2); ctx.fill();
    if (!isDay) {
      ctx.fillStyle = '#0a1d2a';
      ctx.beginPath(); ctx.arc(sx + 5, sy - 3, 10.5, 0, Math.PI * 2); ctx.fill();
    }

    // Slow distant drifting clouds (8% parallax — slower than the 3D mountains!)
    const cloudParX = -cam.x * 0.08;
    for (let i = 0; i < 8; i++) {
      const span = w * 1.4;
      const spd = 4 + (i % 4) * 2.0;
      const cx = (((i * span / 8 + globalT * spd + cloudParX) % span) + span) % span - w * 0.2;
      const cy = clamp(24 + (i % 3) * 28, 18, Math.max(40, skyBot - 55));
      const cw = 54 + (i % 3) * 22;
      const ch = 13 + (i % 2) * 6;
      ctx.fillStyle = isDay ? 'rgba(255,238,200,0.18)' : 'rgba(140,175,180,0.08)';
      ctx.beginPath();
      ctx.ellipse(cx, cy, cw, ch, 0, 0, Math.PI * 2);
      ctx.ellipse(cx - cw * 0.36, cy + 3, cw * 0.55, ch * 0.7, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + cw * 0.34, cy - 3, cw * 0.6, ch * 0.82, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2.5D Far Atmospheric Horizon Silhouette (5% parallax) + Midground Dunes (12% parallax) + Haze Band
    const farRidgeY = Math.max(46, screenGroundY - 8);
    ctx.fillStyle = isDay ? 'rgba(42, 46, 44, 0.34)' : 'rgba(14, 22, 26, 0.48)';
    ctx.beginPath();
    ctx.moveTo(0, skyBot);
    const farShift = (-cam.x * 0.05) % 240;
    for (let x = -240; x <= w + 240; x += 120) {
      const idx = Math.round((x - farShift) / 120);
      const peakH = 18 + Math.abs(Math.sin(idx * 1.73)) * 28;
      ctx.lineTo(x + farShift, farRidgeY - peakH);
    }
    ctx.lineTo(w, skyBot);
    ctx.closePath();
    ctx.fill();

    // Midground soft rolling desert dunes (12% parallax)
    const midDuneY = Math.max(44, screenGroundY - 2);
    ctx.fillStyle = skyState ? skyState.duneColor : (isDay ? 'rgba(84, 66, 44, 0.48)' : 'rgba(22, 31, 34, 0.68)');
    ctx.beginPath();
    ctx.moveTo(0, skyBot);
    const midShift = (-cam.x * 0.12) % 320;
    for (let x = -320; x <= w + 320; x += 80) {
      const idx = Math.round((x - midShift) / 80);
      const duneH = 7 + Math.sin(idx * 0.9 + 1.1) * 6 + Math.cos(idx * 0.45) * 4;
      ctx.lineTo(x + midShift, midDuneY - Math.max(2, duneH));
    }
    ctx.lineTo(w, skyBot);
    ctx.closePath();
    ctx.fill();

    const hazeGrad = ctx.createLinearGradient(0, Math.max(0, screenGroundY - 80), 0, skyBot);
    hazeGrad.addColorStop(0, 'rgba(0,0,0,0)');
    hazeGrad.addColorStop(1, skyState ? skyState.horizonHazeColor : (isDay ? 'rgba(250,205,120,0.22)' : 'rgba(110,160,168,0.12)'));
    ctx.fillStyle = hazeGrad;
    ctx.fillRect(0, Math.max(0, screenGroundY - 80), w, skyBot - Math.max(0, screenGroundY - 80));

    const dustAlpha = skyState ? skyState.dustAlpha : (isDay ? 0.22 : 0.1);
    const dustParX = -cam.x * 0.24;
    for (let i = 0; i < 14; i++) {
      const span = w + 120;
      const dx = (((i * 97 + globalT * (18 + (i % 4) * 7) + dustParX) % span) + span) % span - 60;
      const dy = Math.max(18, screenGroundY - 4 - ((i * 23) % 54) + Math.sin(globalT * 1.8 + i) * 3);
      const r = 1.1 + (i % 3) * 0.6;
      ctx.fillStyle = isDay ? `rgba(253, 224, 158, ${dustAlpha})` : `rgba(186, 230, 253, ${dustAlpha * 0.8})`;
      ctx.beginPath();
      ctx.arc(dx, dy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawSkyAndGround(w, h) {
    const dp = state.dayTime / DAY_DURATION_SEC;
    const isDay = dp < 0.72;
    const skyTop = -h * 1.9;
    const skyBot = layout.groundY;
    const getRockPattern = () => {
      if (!drawSkyAndGround._rockPat) {
        const rc = document.createElement('canvas');
        rc.width = 160; rc.height = 160;
        const rx = rc.getContext('2d');
        rx.fillStyle = '#1b1d1f';
        rx.fillRect(0, 0, 160, 160);
        const shards = [
          [0, 0, 62, 42, '#2d3135'], [62, 0, 56, 36, '#232629'], [118, 0, 42, 48, '#32363a'],
          [0, 42, 48, 52, '#25292d'], [48, 36, 70, 46, '#363b40'], [118, 48, 42, 40, '#202326'],
          [0, 94, 76, 36, '#31353a'], [76, 82, 54, 48, '#272a2e'], [130, 88, 30, 42, '#353a3f'],
          [0, 130, 54, 30, '#222528'], [54, 130, 66, 30, '#2e3237'], [120, 130, 40, 30, '#25282c']
        ];
        for (const [sx, sy, sw, sh, col] of shards) {
          rx.fillStyle = col;
          rx.fillRect(sx + 1, sy + 1, sw - 2, sh - 2);
          rx.fillStyle = 'rgba(220,228,235,0.06)';
          rx.fillRect(sx + 2, sy + 2, sw - 4, 3);
          rx.fillStyle = 'rgba(0,0,0,0.28)';
          rx.fillRect(sx + 2, sy + sh - 4, sw - 4, 3);
        }
        rx.strokeStyle = 'rgba(10,12,14,0.55)';
        rx.lineWidth = 1.6;
        rx.beginPath();
        rx.moveTo(14, 0); rx.lineTo(38, 42); rx.lineTo(28, 94); rx.lineTo(54, 160);
        rx.moveTo(118, 0); rx.lineTo(96, 56); rx.lineTo(130, 118); rx.lineTo(112, 160);
        rx.stroke();
        rx.fillStyle = 'rgba(160,172,184,0.12)';
        for (let i = 0; i < 36; i++) rx.fillRect((i * 47) % 156, (i * 83) % 156, 2, 2);
        drawSkyAndGround._rockPat = ctx.createPattern(rc, 'repeat');
      }
      return drawSkyAndGround._rockPat;
    };

    // When WebGL 3D is active, the distant sky is already drawn in screen space with true parallax!
    if (typeof elev3dReady === 'function' && elev3dReady()) {
      drawUndergroundStrataGrid(w, h, getRockPattern(), false);
      return;
    }

    // Seamless full-expanse wasteland sky gradient covering all pan/zoom heights
    const sky = ctx.createLinearGradient(0, skyTop, 0, skyBot);
    if (isDay) {
      sky.addColorStop(0.00, '#071522');
      sky.addColorStop(0.32, '#0f2f3f');
      sky.addColorStop(0.62, '#2d5754');
      sky.addColorStop(0.84, '#8b7a44');
      sky.addColorStop(0.95, '#d69c4c');
      sky.addColorStop(1.00, '#f0c574');
    } else {
      sky.addColorStop(0.00, '#02060d');
      sky.addColorStop(0.45, '#071421');
      sky.addColorStop(0.78, '#13282a');
      sky.addColorStop(1.00, '#3a3929');
    }
    ctx.fillStyle = sky;
    ctx.fillRect(-w * 2.5, skyTop - h, w * 6, (skyBot - skyTop) + h + 2);

    // Twinkling stars across the upper zenith (always visible high up, full field at night)
    const starAlphaBase = isDay ? 0.28 : 0.9;
    for (let i = 0; i < 64; i++) {
      const rx = ((i * 197.3) % 1000) / 1000;
      const ry = ((i * 353.7) % 1000) / 1000;
      const sxp = -w * 0.8 + rx * w * 2.6;
      const syp = skyTop * 0.75 + ry * (skyBot - skyTop * 0.75) * (isDay ? 0.62 : 0.92);
      const tw = 0.45 + 0.55 * Math.sin(globalT * (1.2 + (i % 5) * 0.4) + i * 2.1);
      ctx.fillStyle = `rgba(255,250,230,${starAlphaBase * tw})`;
      const sz = (i % 7 === 0) ? 2.1 : 1.3;
      ctx.fillRect(sxp, syp, sz, sz);
    }

    // Subtle atmospheric horizon glow band behind the mountains
    const hGlow = ctx.createLinearGradient(0, skyBot - 140, 0, skyBot);
    hGlow.addColorStop(0, 'rgba(250,204,120,0)');
    hGlow.addColorStop(1, isDay ? 'rgba(250,205,120,0.28)' : 'rgba(120,165,160,0.12)');
    ctx.fillStyle = hGlow;
    ctx.fillRect(-w * 2.5, skyBot - 140, w * 6, 140);

    // Sun / moon with crisp core + atmospheric halo + subtle god rays
    const sx = w * (0.14 + dp * 0.72), sy = layout.groundY * (0.24 + Math.abs(dp - 0.35) * 0.42);
    if (isDay) {
      ctx.save();
      ctx.translate(sx, sy);
      ctx.globalAlpha = 0.08;
      ctx.fillStyle = '#fde68a';
      for (let i = 0; i < 6; i++) {
        ctx.save();
        ctx.rotate((i / 6) * Math.PI * 2 + globalT * 0.04);
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-18, -320); ctx.lineTo(18, -320); ctx.closePath(); ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }
    const halo = ctx.createRadialGradient(sx, sy, 6, sx, sy, 170);
    halo.addColorStop(0, isDay ? 'rgba(255,250,215,0.98)' : 'rgba(220,240,255,0.92)');
    halo.addColorStop(0.18, isDay ? 'rgba(255,215,120,0.52)' : 'rgba(160,205,235,0.28)');
    halo.addColorStop(0.55, isDay ? 'rgba(240,175,90,0.14)' : 'rgba(100,150,190,0.06)');
    halo.addColorStop(1, 'rgba(255,190,80,0)');
    ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(sx, sy, 170, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = isDay ? '#fffbe6' : '#e2f1ff';
    ctx.beginPath(); ctx.arc(sx, sy, isDay ? 19 : 14, 0, Math.PI * 2); ctx.fill();
    if (!isDay) {
      ctx.fillStyle = '#0a1d2a';
      ctx.beginPath(); ctx.arc(sx + 5.5, sy - 3.5, 11.5, 0, Math.PI * 2); ctx.fill();
    }

    // Layered multi-altitude volumetric drifting clouds filling upper AND lower sky
    for (let i = 0; i < 12; i++) {
      const span = w * 3.2;
      const spd = 4 + (i % 4) * 2.2;
      const cx = -w * 0.9 + ((i * span / 12 + globalT * spd) % span);
      const cy = i < 6 ? (layout.groundY - 48 - (i % 3) * 32) : (-h * 0.16 - ((i - 6) % 3) * 68);
      const cw = 62 + (i % 3) * 28;
      const ch = 15 + (i % 2) * 8;
      ctx.fillStyle = isDay ? 'rgba(255,238,200,0.20)' : 'rgba(140,175,180,0.09)';
      ctx.beginPath();
      ctx.ellipse(cx, cy, cw, ch, 0, 0, Math.PI * 2);
      ctx.ellipse(cx - cw * 0.38, cy + 4, cw * 0.56, ch * 0.72, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + cw * 0.36, cy - 3, cw * 0.62, ch * 0.85, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + cw * 0.06, cy - 9, cw * 0.44, ch * 0.78, 0, 0, Math.PI * 2);
      ctx.fill();
      if (isDay) {
        ctx.fillStyle = 'rgba(255,205,130,0.14)';
        ctx.beginPath(); ctx.ellipse(cx, cy + ch * 0.55, cw * 0.88, ch * 0.35, 0, 0, Math.PI * 2); ctx.fill();
      }
    }

    // Subtle distant soaring birds by day
    if (isDay) {
      ctx.strokeStyle = 'rgba(30,38,34,0.55)'; ctx.lineWidth = 1.4;
      for (let i = 0; i < 4; i++) {
        const bx = ((i * w * 0.33 + globalT * (14 + i * 2.5)) % (w * 2.2)) - w * 0.6;
        const by = layout.groundY - 125 - (i % 3) * 38 + Math.sin(globalT * 2.5 + i) * 5;
        const flap = Math.sin(globalT * 7 + i * 2) * 3;
        ctx.beginPath();
        ctx.moveTo(bx - 6, by + flap); ctx.quadraticCurveTo(bx - 2, by - 3, bx, by);
        ctx.quadraticCurveTo(bx + 2, by - 3, bx + 6, by + flap);
        ctx.stroke();
      }
    }

    // Draw 2D mesas/road/billboard only as fallback when WebGL 3D is unavailable
    if (typeof elev3dReady !== 'function' || !elev3dReady()) {
    ctx.fillStyle = isDay ? '#5e4c34' : '#19211f';
    ctx.beginPath(); ctx.moveTo(-w * 2.5, layout.groundY);
    for (let x = -w * 2.5; x <= w * 3.5; x += 220) {
      const idx = Math.round((x + w * 2.5) / 220);
      const mh = 42 + ((idx * 37) % 38);
      ctx.lineTo(x + 28, layout.groundY - mh);
      ctx.lineTo(x + 128, layout.groundY - mh);
      ctx.lineTo(x + 170, layout.groundY - mh * 0.45);
      ctx.lineTo(x + 220, layout.groundY - 18);
    }
    ctx.lineTo(w * 3.5, layout.groundY);
    ctx.closePath(); ctx.fill();

    // Extended surface road shifted inward behind the forecourt + yellow dashed lane markings
    const roadGrad = ctx.createLinearGradient(0, layout.groundY - 26, 0, layout.groundY - 12);
    roadGrad.addColorStop(0, '#5a4e3a'); roadGrad.addColorStop(1, '#36332e');
    ctx.fillStyle = roadGrad; ctx.fillRect(-w * 2.5, layout.groundY - 26, w * 6, 14);
    ctx.fillStyle = '#eab308';
    for (let x = -w * 2; x < w * 3; x += 56) ctx.fillRect(x, layout.groundY - 20, 24, 2.5);

    // Open concrete forecourt apron right outside Vault Door (reserved defense / loading / parking bays)
    const doorSpan = getDoorWorldSpan2D(state?.rooms, layout);
    const plazaStartX = Math.max(layout.x0, doorSpan.xMax);
    const plazaW = Math.max(layout.cellW * 5, layout.x0 + COLS * layout.cellW - plazaStartX);
    ctx.fillStyle = '#474a4d';
    ctx.fillRect(plazaStartX, layout.groundY - 12, plazaW, 12);
    ctx.fillStyle = '#eab308';
    ctx.fillRect(plazaStartX + 6, layout.groundY - 10, layout.cellW * 1.4, 2);
    ctx.fillStyle = 'rgba(250,204,21,0.5)';
    ctx.fillRect(plazaStartX + layout.cellW * 2.0, layout.groundY - 10, layout.cellW * 1.6, 2);
    ctx.fillStyle = 'rgba(226,232,240,0.45)';
    ctx.fillRect(plazaStartX + layout.cellW * 4.0, layout.groundY - 10, layout.cellW * 1.6, 2);

    // Classic VAULT-TEC wasteland billboard on right side of surface behind highway
    const signX = layout.x0 + layout.cellW * 5.8, signY = layout.groundY - 64;
    ctx.fillStyle = '#292524';
    ctx.fillRect(signX - 18, signY + 14, 4, 38);
    ctx.fillRect(signX + 18, signY + 14, 4, 38);
    ctx.fillStyle = '#14261c'; ctx.fillRect(signX - 30, signY - 6, 60, 22);
    ctx.strokeStyle = '#facc15'; ctx.lineWidth = 1.6; ctx.strokeRect(signX - 30, signY - 6, 60, 22);
    ctx.fillStyle = '#facc15'; ctx.font = 'bold 8.5px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('VAULT-TEC', signX, signY + 8);

    }

    drawUndergroundStrataGrid(w, h, getRockPattern(), true);
  }

  function drawUndergroundStrataGrid(w, h, rockPat, includeBuildSlots) {
    const leftEdge = layout.x0;
    const rightEdge = layout.x0 + COLS * layout.cellW;
    const rockTop = layout.groundY + 6;
    const pitBottom = layout.groundY + ROWS * layout.cellH;
    const worldLeft = -w * 3;
    const worldRight = w * 4;
    const deepBottom = pitBottom + Math.max(h * 1.6, layout.cellH * 10);

    // Base soil fill covering full 12-floor buildable pit
    const earth = ctx.createLinearGradient(0, layout.groundY, 0, pitBottom);
    earth.addColorStop(0.00, '#3a2b1e');
    earth.addColorStop(0.24, '#2c2017');
    earth.addColorStop(0.50, '#221c18');
    earth.addColorStop(0.75, '#18181b');
    earth.addColorStop(1.00, '#121316');
    ctx.fillStyle = earth;
    ctx.fillRect(worldLeft, layout.groundY, worldRight - worldLeft, deepBottom - layout.groundY);

    // Depth-graded unexcavated soil grid (B1..B12, col 0..9)
    for (let row = 1; row <= ROWS; row++) {
      const strata = getStrataForRow(row);
      const y = layout.groundY + (row - 1) * layout.cellH;
      // Subtle horizontal geological band seam
      if (row === 4 || row === 8) {
        ctx.fillStyle = row === 4 ? 'rgba(130,115,98,0.22)' : 'rgba(98,116,134,0.24)';
        ctx.fillRect(leftEdge, y - 1, COLS * layout.cellW, 3);
      }
      for (let col = 0; col < COLS; col++) {
        if (getRoomAt(row, col)) continue;
        const x = leftEdge + col * layout.cellW;
        const cg = ctx.createLinearGradient(0, y, 0, y + layout.cellH);
        cg.addColorStop(0, strata.bgTop);
        cg.addColorStop(1, strata.bgBot);
        ctx.fillStyle = cg;
        ctx.fillRect(x + 1, y + 1, layout.cellW - 2, layout.cellH - 2);
        // Subtle recessed pocket + rock facets (deterministic by row/col)
        ctx.fillStyle = 'rgba(0,0,0,0.24)';
        ctx.fillRect(x + 2, y + 2, layout.cellW - 4, layout.cellH - 4);
        ctx.fillStyle = strata.facet;
        const seed = (row * 31 + col * 17) % 10;
        ctx.fillRect(x + 8 + seed * 1.4, y + 12 + (seed % 4) * 3, layout.cellW * 0.28, 6);
        ctx.fillRect(x + layout.cellW * (0.48 + (seed % 3) * 0.04), y + layout.cellH - 20, layout.cellW * 0.26, 8);
        // Mineral grain specks (denser in deeper shale & basalt)
        ctx.fillStyle = strata.speck;
        ctx.fillRect(x + 16 + seed * 3, y + layout.cellH * 0.52, 2, 2);
        if (row >= 4) ctx.fillRect(x + layout.cellW * 0.72 - seed * 2, y + 22, 2, 2);
        if (row >= 8) ctx.fillRect(x + layout.cellW * 0.32 + seed * 2, y + layout.cellH * 0.72, 3, 2);
        ctx.strokeStyle = strata.border;
        ctx.lineWidth = 1;
        ctx.strokeRect(x + 2, y + 2, layout.cellW - 4, layout.cellH - 4);
      }
    }

    // Solid granite bedrock framing LEFT, RIGHT, and BOTTOM below B12
    const rockH = Math.max(0, deepBottom - rockTop);
    const leftW = Math.max(0, leftEdge - worldLeft);
    const rightW = Math.max(0, worldRight - rightEdge);
    if (rockPat) {
      ctx.fillStyle = rockPat;
      ctx.fillRect(worldLeft, rockTop, leftW, rockH);
      ctx.fillRect(rightEdge, rockTop, rightW, rockH);
      ctx.fillRect(leftEdge, pitBottom, COLS * layout.cellW, Math.max(0, deepBottom - pitBottom));
    }

    // Chiseled granite bevels & inner shadows around the 10x12 buildable pit
    const shL = ctx.createLinearGradient(leftEdge - 14, 0, leftEdge + 10, 0);
    shL.addColorStop(0, 'rgba(0,0,0,0.48)'); shL.addColorStop(0.55, 'rgba(92,102,112,0.55)'); shL.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = shL; ctx.fillRect(leftEdge - 14, rockTop, 24, Math.max(0, pitBottom - rockTop));
    const shR = ctx.createLinearGradient(rightEdge + 14, 0, rightEdge - 10, 0);
    shR.addColorStop(0, 'rgba(0,0,0,0.48)'); shR.addColorStop(0.55, 'rgba(92,102,112,0.55)'); shR.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = shR; ctx.fillRect(rightEdge - 10, rockTop, 24, Math.max(0, pitBottom - rockTop));
    const shB = ctx.createLinearGradient(0, pitBottom - 10, 0, pitBottom + 16);
    shB.addColorStop(0, 'rgba(0,0,0,0)'); shB.addColorStop(0.45, 'rgba(92,102,112,0.55)'); shB.addColorStop(1, 'rgba(0,0,0,0.56)');
    ctx.fillStyle = shB; ctx.fillRect(leftEdge - 3, pitBottom - 10, COLS * layout.cellW + 6, 26);

    ctx.fillStyle = '#525b64';
    ctx.fillRect(leftEdge - 3, rockTop, 3, Math.max(0, pitBottom - rockTop) + 3);
    ctx.fillRect(rightEdge, rockTop, 3, Math.max(0, pitBottom - rockTop) + 3);
    ctx.fillRect(leftEdge - 3, pitBottom, COLS * layout.cellW + 6, 3);

    // Subtle floor depth ruler markers (B1..B12) along granite walls
    ctx.font = 'bold 10px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textBaseline = 'middle';
    for (let row = 1; row <= ROWS; row++) {
      const cy = layout.groundY + (row - 0.5) * layout.cellH;
      const strata = getStrataForRow(row);
      const tag = `B${row}`;
      ctx.fillStyle = 'rgba(11,16,14,0.68)';
      ctx.fillRect(leftEdge - 34, cy - 9, 26, 18);
      ctx.fillRect(rightEdge + 8, cy - 9, 26, 18);
      ctx.fillStyle = row >= 8 ? '#93c5fd' : (row >= 4 ? '#cbd5e1' : '#d6b48c');
      ctx.textAlign = 'center';
      ctx.fillText(tag, leftEdge - 21, cy + 0.5);
      ctx.fillText(tag, rightEdge + 21, cy + 0.5);
      if (row === 1 || row === 4 || row === 8) {
        ctx.fillStyle = 'rgba(203,213,225,0.52)';
        ctx.font = 'bold 9px sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(strata.label, rightEdge + 40, cy + 0.5);
        ctx.font = 'bold 10px ui-monospace, SFMono-Regular, Menlo, monospace';
      }
    }
    ctx.textBaseline = 'alphabetic';

    // Horizontal steel foundation band under surface
    ctx.fillStyle = '#222b26';
    ctx.fillRect(worldLeft, layout.groundY, worldRight - worldLeft, 6);
    ctx.fillStyle = '#4a5c51';
    ctx.fillRect(worldLeft, layout.groundY, worldRight - worldLeft, 2);

    if (includeBuildSlots) drawBuildModeHighlights();
  }

  function drawBuildModeHighlights() {
    if (!buildType) return;
    const costText = `+${getBuildCost(buildType)}💰`;
    const pulse = 0.22 + Math.sin(globalT * 5.5) * 0.12;
    ctx.save();
    for (let row = 1; row <= ROWS; row++) {
      for (let col = 0; col < COLS; col++) {
        if (!canBuildAt(row, col, buildType)) continue;
        const x = layout.x0 + col * layout.cellW;
        const y = layout.groundY + (row - 1) * layout.cellH;
        const isH = hoverCell && hoverCell.row === row && hoverCell.col === col;
        ctx.fillStyle = isH ? 'rgba(250,204,21,0.38)' : `rgba(74,222,128,${pulse})`;
        ctx.fillRect(x + 3, y + 3, layout.cellW - 6, layout.cellH - 6);
        ctx.strokeStyle = isH ? '#facc15' : '#4ade80';
        ctx.lineWidth = isH ? 3 : 2.2;
        ctx.strokeRect(x + 3, y + 3, layout.cellW - 6, layout.cellH - 6);
        ctx.fillStyle = isH ? '#fef08a' : '#86efac';
        ctx.font = 'bold 13px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(costText, x + layout.cellW * 0.5, y + layout.cellH * 0.54);
      }
    }
    ctx.restore();
  }

  function drawRoom(room) {
    const { x0, groundY, cellW, cellH } = layout;
    const x = x0 + room.col * cellW;
    const y = room.row === 0 ? groundY - cellH * 0.88 : groundY + (room.row - 1) * cellH;
    const w = room.width * cellW;
    const h = room.row === 0 ? cellH * 0.88 : cellH;
    const hasPower = isPowerOnline() || room.type === 'power' || room.type === 'door' || room.type === 'elevator';
    const isSel = selectedRoomId === room.id;

    ctx.save();
    // Outer steel bulkhead frame
    ctx.fillStyle = '#1b221e';
    ctx.fillRect(x + 1, y + 1, w - 2, h - 2);

    const wallBg = {
      door:'#2a353d', elevator:'#12181c', power:'#2f2a15', water:'#122936',
      diner:'#332217', quarters:'#271c33', medbay:'#132f28', science:'#1c2836', gym:'#2f1829',
      radio:'#112c30', storage:'#2d2317'
    };
    ctx.fillStyle = hasPower ? (wallBg[room.type] || '#1e2822') : '#121514';
    ctx.fillRect(x + 3, y + 3, w - 6, h - 10);

    // Subtle caution stripe near floor on industrial rooms
    ctx.fillStyle = '#2d3748';
    ctx.fillRect(x + 2, y + h - 9, w - 4, 8);
    ctx.fillStyle = '#64748b';
    ctx.fillRect(x + 2, y + h - 9, w - 4, 2);

    // Volumetric warm ceiling light (attenuated by motion-sensor lightLevel)
    const _2dLightLvl = (typeof room.lightLevel === 'number' && Number.isFinite(room.lightLevel)) ? clamp(room.lightLevel, 0, 1) : 1;
    if (hasPower && room.type !== 'elevator' && _2dLightLvl > 0.04) {
      const cone = ctx.createLinearGradient(0, y + 4, 0, y + h - 10);
      cone.addColorStop(0, `rgba(255,245,190,${(0.16 * _2dLightLvl).toFixed(3)})`);
      cone.addColorStop(1, 'rgba(255,245,190,0)');
      ctx.fillStyle = cone;
      ctx.fillRect(x + 6, y + 4, w - 12, h - 14);
    }

    // Room-specific rich artwork
    if (room.type === 'door') {
      const bg = ctx.createLinearGradient(x, y, x, y + h);
      bg.addColorStop(0, '#1e293b'); bg.addColorStop(1, '#0f172a');
      ctx.fillStyle = bg; ctx.fillRect(x + 3, y + 3, w - 6, h - 10);
      ctx.fillStyle = '#334155';
      for (let rx = x + 6; rx < x + w - 8; rx += 14) ctx.fillRect(rx, y + 4, 4, h - 13);
      const beaconOn = !!room.incident;
      ctx.fillStyle = beaconOn ? (Math.sin(globalT * 14) > 0 ? '#ef4444' : '#7f1d1d') : '#4ade80';
      ctx.beginPath(); ctx.arc(x + w - 12, y + 10, 3.2, 0, Math.PI * 2); ctx.fill();
      const cx = x + w * 0.48, cy = y + h * 0.54, r = Math.min(w, h) * 0.34;
      const offset = doorOpenAnim * 22;
      ctx.fillStyle = '#070a0d'; ctx.beginPath(); ctx.arc(cx, cy, r + 4, 0, Math.PI * 2); ctx.fill();
      ctx.save(); ctx.translate(cx + offset, cy); ctx.rotate(doorOpenAnim * 1.4);
      ctx.fillStyle = '#64748b';
      for (let i = 0; i < 8; i++) {
        ctx.save(); ctx.rotate((Math.PI * 2 / 8) * i);
        ctx.fillRect(-4, -r - 5, 8, 8);
        ctx.restore();
      }
      ctx.fillStyle = '#475569'; ctx.beginPath(); ctx.arc(0, 0, r + 2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#eab308'; ctx.beginPath(); ctx.arc(0, 0, r - 1, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#1e293b'; ctx.beginPath(); ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#facc15'; ctx.font = `900 ${Math.round(r * 0.68)}px sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('42', 0, 1);
      ctx.textBaseline = 'alphabetic'; ctx.restore();
      const dMaxSlots = coreRules.getDoorMaxWeaponSlots(room);
      const dMounted = coreRules.getDoorMountedWeapons(room);
      const dFiring = !!room.incident && dMounted.length > 0 && isRoomPoweredNow(room);
      for (let ti = 0; ti < dMaxSlots; ti++) {
        const tx = x + w * (dMaxSlots === 1 ? 0.5 : (ti === 0 ? 0.34 : 0.66));
        const ty = y + 8;
        const mwId = dMounted[ti] || null;
        const mwStats = mwId ? coreRules.getDoorTurretWeaponStats(getWeapon(mwId)) : null;
        const tCol = !mwStats ? '#475569' : (mwStats.atkType === '量子' ? '#a855f7' : (mwStats.atkType === '能量' ? '#38bdf8' : '#f59e0b'));
        ctx.fillStyle = '#0f172a'; ctx.fillRect(tx - 8, ty - 2, 16, 7);
        ctx.fillStyle = tCol; ctx.fillRect(tx - 5, ty + 3, 10, 6);
        if (dFiring && mwStats && Math.sin(globalT * 26 + ti * 2) > 0) {
          ctx.fillStyle = '#fde047';
          ctx.beginPath(); ctx.arc(tx, ty + 12, 3.5, 0, Math.PI * 2); ctx.fill();
        }
      }
    } else if (room.type === 'elevator') {
      if (elev3dReady()) {
        // Subtle recessed seam so the real WebGL 3D shaft composites cleanly inside
        ctx.fillStyle = '#070b0e';
        ctx.fillRect(x + 1, y + 1, w - 2, h - 2);
        ctx.restore();
        return;
      }
      // Dynamic 3D one-point perspective shaft reacting to camera pan!
      const vpx = layout.canvasW * 0.5 + cam.x;
      const vpy = layout.canvasH * 0.45 + cam.y;
      const depth = 0.24; // recession toward vanishing point
      const lerp = (a, b, t) => a + (b - a) * t;

      // Front 4 corners of elevator cutout
      const fx1 = x + 2, fy1 = y + 1, fx2 = x + w - 2, fy2 = y + h - 8;
      // Recessed back wall 4 corners projected toward vanishing point
      const bx1 = lerp(fx1, vpx, depth), by1 = lerp(fy1, vpy, depth);
      const bx2 = lerp(fx2, vpx, depth), by2 = lerp(fy2, vpy, depth);
      const cabNear = Math.abs(state.elevatorY - room.row) < 0.45;

      // Back recessed concrete wall (darkest plane)
      const backG = ctx.createLinearGradient(bx1, by1, bx2, by2);
      backG.addColorStop(0, '#070b0f');
      backG.addColorStop(0.5, '#111920');
      backG.addColorStop(1, '#070b0f');
      ctx.fillStyle = backG;
      ctx.beginPath();
      ctx.moveTo(bx1, by1); ctx.lineTo(bx2, by1);
      ctx.lineTo(bx2, by2); ctx.lineTo(bx1, by2);
      ctx.closePath(); ctx.fill();

      // 3D Diagonal X-bracing trusses on recessed back wall
      ctx.strokeStyle = 'rgba(100,116,139,0.28)'; ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(bx1 + 3, by1 + 2); ctx.lineTo(bx2 - 3, by2 - 2);
      ctx.moveTo(bx2 - 3, by1 + 2); ctx.lineTo(bx1 + 3, by2 - 2);
      ctx.stroke();

      // Left 3D angled inner wall
      const lWallG = ctx.createLinearGradient(fx1, fy1, bx1, by1);
      lWallG.addColorStop(0, '#2c3945'); lWallG.addColorStop(1, '#0d141a');
      ctx.fillStyle = lWallG;
      ctx.beginPath();
      ctx.moveTo(fx1, fy1); ctx.lineTo(bx1, by1);
      ctx.lineTo(bx1, by2); ctx.lineTo(fx1, fy2);
      ctx.closePath(); ctx.fill();

      // Right 3D angled inner wall
      const rWallG = ctx.createLinearGradient(fx2, fy1, bx2, by1);
      rWallG.addColorStop(0, '#1f2933'); rWallG.addColorStop(1, '#0a1015');
      ctx.fillStyle = rWallG;
      ctx.beginPath();
      ctx.moveTo(fx2, fy1); ctx.lineTo(bx2, by1);
      ctx.lineTo(bx2, by2); ctx.lineTo(fx2, fy2);
      ctx.closePath(); ctx.fill();

      // 3D angled ceiling plane
      ctx.fillStyle = '#18222c';
      ctx.beginPath();
      ctx.moveTo(fx1, fy1); ctx.lineTo(fx2, fy1);
      ctx.lineTo(bx2, by1); ctx.lineTo(bx1, by1);
      ctx.closePath(); ctx.fill();

      // 3D angled floor plane with subtle ambient occlusion
      const flG = ctx.createLinearGradient(0, by2, 0, fy2);
      flG.addColorStop(0, '#0f161c'); flG.addColorStop(1, '#334155');
      ctx.fillStyle = flG;
      ctx.beginPath();
      ctx.moveTo(bx1, by2); ctx.lineTo(bx2, by2);
      ctx.lineTo(fx2, fy2); ctx.lineTo(fx1, fy2);
      ctx.closePath(); ctx.fill();

      // Steel depth guide rails mounted mid-depth on left & right walls
      const railL1 = lerp(fx1, bx1, 0.55), railL2 = lerp(fx1, bx1, 0.65);
      const railR1 = lerp(fx2, bx2, 0.55), railR2 = lerp(fx2, bx2, 0.65);
      ctx.fillStyle = '#64748b';
      ctx.beginPath();
      ctx.moveTo(railL1, lerp(fy1, by1, 0.55)); ctx.lineTo(railL2, lerp(fy1, by1, 0.65));
      ctx.lineTo(railL2, lerp(fy2, by2, 0.65)); ctx.lineTo(railL1, lerp(fy2, by2, 0.55));
      ctx.closePath(); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(railR1, lerp(fy1, by1, 0.55)); ctx.lineTo(railR2, lerp(fy1, by1, 0.65));
      ctx.lineTo(railR2, lerp(fy2, by2, 0.65)); ctx.lineTo(railR1, lerp(fy2, by2, 0.55));
      ctx.closePath(); ctx.fill();

      // Perspective inner seam edges for crisp 3D box definition
      ctx.strokeStyle = 'rgba(148,163,184,0.22)'; ctx.lineWidth = 1;
      ctx.strokeRect(bx1, by1, bx2 - bx1, by2 - by1);

      // Floor doorway sill & hazard stripes on foreground edge
      const sillY = y + h - 8;
      ctx.fillStyle = '#1e293b'; ctx.fillRect(x + 2, sillY, w - 4, 7);
      ctx.save(); ctx.beginPath(); ctx.rect(x + 4, sillY, w - 8, 3); ctx.clip();
      ctx.fillStyle = '#eab308';
      for (let sx = x - 6; sx < x + w + 6; sx += 10) {
        ctx.beginPath(); ctx.moveTo(sx, sillY+3); ctx.lineTo(sx+4, sillY); ctx.lineTo(sx+8, sillY); ctx.lineTo(sx+4, sillY+3); ctx.closePath(); ctx.fill();
      }
      ctx.restore();

      // Foreground wall call button panel & glowing LED
      ctx.fillStyle = '#1e293b'; ctx.fillRect(fx2 - 11, fy1 + h * 0.45, 7, 15);
      ctx.fillStyle = cabNear ? '#4ade80' : '#f59e0b';
      ctx.beginPath(); ctx.arc(fx2 - 7.5, fy1 + h * 0.45 + 4.5, 2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#64748b';
      ctx.beginPath(); ctx.arc(fx2 - 7.5, fy1 + h * 0.45 + 10.5, 1.8, 0, Math.PI * 2); ctx.fill();

      // Illuminated Vault-Tec floor number plaque (G, B1, B2...)
      ctx.fillStyle = '#0f172a'; ctx.fillRect(x + w * 0.5 - 14, y + 3, 28, 13);
      ctx.strokeStyle = cabNear ? '#4ade80' : '#64748b'; ctx.lineWidth = 1;
      ctx.strokeRect(x + w * 0.5 - 14, y + 3, 28, 13);
      ctx.fillStyle = cabNear ? '#4ade80' : '#facc15';
      ctx.font = 'bold 9.5px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(room.row === 0 ? 'G' : `B${room.row}`, x + w * 0.5, y + 13);
    } else if (room.type === 'power') {
      ctx.fillStyle = '#453c1b'; ctx.fillRect(x + 4, y + 12, w - 8, 4);
      ctx.fillStyle = '#64748b'; ctx.fillRect(x + 4, y + 18, w - 8, 2);
      for (let i = 0; i < room.width; i++) {
        const bx = x + i * cellW, cx = bx + cellW * 0.5, cy = y + h * 0.54;
        ctx.fillStyle = '#334155'; ctx.fillRect(cx - 26, y + 10, 6, h - 22);
        const genG = ctx.createLinearGradient(cx - 22, cy - 16, cx + 22, cy - 16);
        genG.addColorStop(0, '#334155'); genG.addColorStop(0.5, '#64748b'); genG.addColorStop(1, '#1e293b');
        ctx.fillStyle = genG; ctx.fillRect(cx - 22, cy - 13, 44, 30);
        ctx.fillStyle = '#b45309';
        ctx.fillRect(cx - 25, cy - 9, 4, 22);
        ctx.fillRect(cx + 21, cy - 9, 4, 22);
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(cx - 24, cy - 15, 48, 3);
        ctx.fillStyle = hasPower ? '#fde047' : '#44403c';
        ctx.globalAlpha = hasPower ? (0.72 + Math.sin(globalT * 8 + i) * 0.28) : 0.35;
        ctx.beginPath(); ctx.arc(cx, cy + 2, 11, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = 1;
        ctx.save(); ctx.translate(cx, cy + 2); ctx.rotate(globalT * (hasPower ? 4.4 : 0));
        ctx.strokeStyle = '#1e293b'; ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.moveTo(-9,0); ctx.lineTo(9,0); ctx.moveTo(0,-9); ctx.lineTo(0,9); ctx.stroke();
        ctx.restore();
        ctx.fillStyle = '#0f172a'; ctx.fillRect(bx + cellW - 18, cy - 6, 12, 18);
        ctx.fillStyle = hasPower ? '#4ade80' : '#ef4444'; ctx.fillRect(bx + cellW - 15, cy - 3, 6, 3);
        ctx.fillStyle = hasPower ? '#facc15' : '#475569'; ctx.fillRect(bx + cellW - 15, cy + 2, 6, 3);
        ctx.fillStyle = '#38bdf8'; ctx.fillRect(bx + cellW - 15, cy + 7, 6, 3);
      }
      ctx.save(); ctx.beginPath(); ctx.rect(x + 4, y + h - 9, w - 8, 3); ctx.clip();
      ctx.fillStyle = '#eab308';
      for (let sx = x - 6; sx < x + w + 6; sx += 12) {
        ctx.beginPath(); ctx.moveTo(sx, y+h-6); ctx.lineTo(sx+4, y+h-9); ctx.lineTo(sx+9, y+h-9); ctx.lineTo(sx+5, y+h-6); ctx.closePath(); ctx.fill();
      }
      ctx.restore();
    } else if (room.type === 'water') {
      ctx.fillStyle = '#0369a1'; ctx.fillRect(x + 4, y + 14, w - 8, 4);
      ctx.fillStyle = '#38bdf8'; ctx.fillRect(x + 4, y + 14, w - 8, 1.5);
      for (let i = 0; i < room.width; i++) {
        const cx = x + (i + 0.5) * cellW;
        const tw = Math.min(46, cellW * 0.48);
        const tx = cx - tw * 0.5, ty = y + 20, th = h - 31;
        ctx.fillStyle = '#475569'; ctx.fillRect(tx - 3, ty - 3, tw + 6, 4); ctx.fillRect(tx - 3, ty + th - 2, tw + 6, 4);
        ctx.fillStyle = '#082f49'; ctx.fillRect(tx, ty, tw, th);
        const lvl = 0.52 + Math.sin(globalT * 2.1 + i) * 0.08;
        const wh = th * lvl;
        const wg = ctx.createLinearGradient(0, ty + th - wh, 0, ty + th);
        wg.addColorStop(0, hasPower ? '#38bdf8' : '#334155');
        wg.addColorStop(1, hasPower ? '#0284c7' : '#1e293b');
        ctx.fillStyle = wg; ctx.fillRect(tx + 2, ty + th - wh, tw - 4, wh);
        if (hasPower) {
          ctx.fillStyle = 'rgba(224,242,254,0.7)';
          ctx.fillRect(tx + 2, ty + th - wh, tw - 4, 2);
          for (let b = 0; b < 3; b++) {
            const by = ty + th - 4 - ((globalT * (22 + b * 8) + i * 19 + b * 11) % Math.max(8, wh - 6));
            ctx.beginPath(); ctx.arc(cx + Math.sin(globalT * 4 + b * 2) * (tw * 0.25), by, 2, 0, Math.PI * 2); ctx.fill();
          }
        }
        ctx.fillStyle = 'rgba(255,255,255,0.16)'; ctx.fillRect(tx + 5, ty + 2, 3, th - 4);
        ctx.fillStyle = '#e2e8f0'; ctx.beginPath(); ctx.arc(cx + tw * 0.5 + 10, ty + 10, 5.5, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#334155'; ctx.lineWidth = 1.2; ctx.stroke();
        ctx.save(); ctx.translate(cx + tw * 0.5 + 10, ty + 10); ctx.rotate(hasPower ? Math.sin(globalT * 3 + i) * 0.7 : -1);
        ctx.strokeStyle = '#dc2626'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(0,0); ctx.lineTo(0,-4); ctx.stroke(); ctx.restore();
      }
    } else if (room.type === 'diner') {
      for (let i = 0; i < room.width; i++) {
        const bx = x + i * cellW + 8, bw = cellW - 16;
        ctx.fillStyle = '#1f2937'; ctx.fillRect(bx + 8, y + 19, bw * 0.55, 16);
        ctx.strokeStyle = '#f59e0b'; ctx.lineWidth = 1; ctx.strokeRect(bx + 8, y + 19, bw * 0.55, 16);
        ctx.fillStyle = '#fde68a'; ctx.fillRect(bx + 12, y + 23, bw * 0.36, 2);
        ctx.fillStyle = '#fb923c'; ctx.fillRect(bx + 12, y + 28, bw * 0.28, 2);
        const lx = bx + bw * 0.5;
        ctx.fillStyle = '#475569'; ctx.fillRect(lx - 1, y + 2, 2, 8);
        ctx.fillStyle = hasPower ? '#fef08a' : '#78716c';
        ctx.beginPath(); ctx.arc(lx, y + 11, 5, Math.PI, Math.PI * 2); ctx.fill();
        if (hasPower) {
          ctx.fillStyle = 'rgba(254,240,138,0.12)';
          ctx.beginPath(); ctx.moveTo(lx-4, y+11); ctx.lineTo(lx-28, y+h-10); ctx.lineTo(lx+28, y+h-10); ctx.lineTo(lx+4, y+11); ctx.closePath(); ctx.fill();
        }
        ctx.fillStyle = '#b91c1c'; ctx.fillRect(bx, y + h - 26, bw, 17);
        ctx.fillStyle = '#e2e8f0'; ctx.fillRect(bx, y + h - 22, bw, 2);
        ctx.fillStyle = '#fef3c7'; ctx.fillRect(bx - 2, y + h - 29, bw + 4, 4);
        ctx.fillStyle = '#94a3b8'; ctx.fillRect(bx + bw - 22, y + h - 37, 13, 8);
        if (hasPower) {
          ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 1.2;
          const sy = y + h - 40 - ((globalT * 10) % 8);
          ctx.beginPath(); ctx.moveTo(bx + bw - 16, sy); ctx.lineTo(bx + bw - 14, sy - 5); ctx.stroke();
        }
      }
      for (let fx = x + 4; fx < x + w - 8; fx += 8) {
        ctx.fillStyle = (Math.floor((fx - x) / 8) % 2 === 0) ? '#e2e8f0' : '#1e293b';
        ctx.fillRect(fx, y + h - 9, 8, 3);
      }
    } else if (room.type === 'quarters') {
      for (let i = 0; i < room.width; i++) {
        const bx = x + i * cellW + 10;
        ctx.fillStyle = '#1e3a8a'; ctx.fillRect(bx + 44, y + 18, 18, 22);
        ctx.strokeStyle = '#eab308'; ctx.lineWidth = 1.2; ctx.strokeRect(bx + 44, y + 18, 18, 22);
        ctx.fillStyle = '#facc15'; ctx.beginPath(); ctx.arc(bx + 53, y + 29, 4.5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#475569';
        ctx.fillRect(bx, y + h - 42, 3, 33);
        ctx.fillRect(bx + 36, y + h - 42, 3, 33);
        ctx.fillStyle = '#7c3aed'; ctx.fillRect(bx + 2, y + h - 20, 35, 7);
        ctx.fillStyle = '#ede9fe'; ctx.fillRect(bx + 3, y + h - 23, 9, 4);
        ctx.fillStyle = '#6d28d9'; ctx.fillRect(bx + 2, y + h - 37, 35, 7);
        ctx.fillStyle = '#ede9fe'; ctx.fillRect(bx + 3, y + h - 40, 9, 4);
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(bx + 26, y + h - 37, 1.8, 28); ctx.fillRect(bx + 32, y + h - 37, 1.8, 28);
        ctx.fillStyle = '#b45309'; ctx.fillRect(bx + 68, y + h - 34, 2.5, 25);
        ctx.fillStyle = hasPower ? '#fef08a' : '#57534e';
        ctx.beginPath(); ctx.moveTo(bx+63, y+h-33); ctx.lineTo(bx+75, y+h-33); ctx.lineTo(bx+72, y+h-41); ctx.lineTo(bx+66, y+h-41); ctx.closePath(); ctx.fill();
      }
    } else if (room.type === 'medbay') {
      for (let i = 0; i < room.width; i++) {
        const bx = x + i * cellW, cx = bx + cellW * 0.5;
        ctx.fillStyle = 'rgba(209,250,229,0.08)'; ctx.fillRect(bx + 6, y + 18, cellW - 12, h - 28);
        ctx.fillStyle = '#064e3b'; ctx.fillRect(cx - 22, y + 19, 44, 22);
        ctx.strokeStyle = '#34d399'; ctx.lineWidth = 1.2; ctx.strokeRect(cx - 22, y + 19, 44, 22);
        if (hasPower) {
          ctx.strokeStyle = '#4ade80'; ctx.lineWidth = 1.6; ctx.beginPath();
          const phase = (globalT * 26) % 38;
          for (let px = 0; px < 38; px += 2) {
            const d = Math.abs(px - phase);
            const py = y + 30 + (d < 3 ? -6 : d < 6 ? 5 : 0);
            if (px === 0) ctx.moveTo(cx - 19 + px, py); else ctx.lineTo(cx - 19 + px, py);
          }
          ctx.stroke();
        }
        ctx.fillStyle = '#e2e8f0'; ctx.fillRect(cx - 18, y + h - 20, 36, 6);
        ctx.fillStyle = '#475569'; ctx.fillRect(cx - 16, y + h - 14, 3, 6); ctx.fillRect(cx + 13, y + h - 14, 3, 6);
        ctx.fillStyle = '#10b981'; ctx.fillRect(cx - 3, y + h - 27, 6, 6);
      }
    } else if (room.type === 'science') {
      for (let i = 0; i < room.width; i++) {
        const bx = x + i * cellW, cx = bx + cellW * 0.5;
        ctx.fillStyle = 'rgba(148,175,205,0.12)'; ctx.fillRect(bx + 6, y + 18, cellW - 12, h - 28);
        ctx.fillStyle = '#334155'; ctx.fillRect(cx - 22, y + h - 22, 44, 12);
        ctx.fillStyle = '#84cc16'; ctx.fillRect(cx - 14, y + h - 32, 8, 12);
        ctx.fillStyle = '#4ade80'; ctx.fillRect(cx - 2, y + h - 36, 8, 16);
        ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx + 12, y + h - 22); ctx.lineTo(cx + 18, y + h - 40); ctx.stroke();
      }
    } else if (room.type === 'gym') {
      for (let i = 0; i < room.width; i++) {
        const bx = x + i * cellW, cx = bx + cellW * 0.5;
        ctx.fillStyle = 'rgba(148,163,184,0.14)'; ctx.fillRect(bx + 10, y + 18, cellW - 20, 26);
        ctx.strokeStyle = '#64748b'; ctx.lineWidth = 1; ctx.strokeRect(bx + 10, y + 18, cellW - 20, 26);
        const swing = Math.sin(globalT * 2.8 + i) * 3;
        ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(bx + 22, y + 12); ctx.lineTo(bx + 22 + swing, y + 24); ctx.stroke();
        ctx.fillStyle = '#be123c';
        ctx.fillRect(bx + 16 + swing, y + 24, 12, 26);
        ctx.fillStyle = '#f43f5e'; ctx.fillRect(bx + 18 + swing, y + 26, 3, 20);
        ctx.fillStyle = '#cbd5e1'; ctx.fillRect(cx + 2, y + h - 22, 32, 3);
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(cx, y + h - 28, 5, 15); ctx.fillRect(cx + 30, y + h - 28, 5, 15);
        ctx.fillStyle = '#ec4899';
        ctx.fillRect(cx + 5, y + h - 26, 2.5, 11); ctx.fillRect(cx + 27.5, y + h - 26, 2.5, 11);
      }
    } else if (room.type === 'radio') {
      for (let i = 0; i < room.width; i++) {
        const cx = x + (i + 0.5) * cellW;
        ctx.fillStyle = '#0e7490'; ctx.fillRect(cx - 28, y + h - 28, 56, 19);
        ctx.fillStyle = '#164e63'; ctx.fillRect(cx - 26, y + 18, 52, 24);
        for (const ox of [-13, 13]) {
          ctx.fillStyle = '#0f172a'; ctx.beginPath(); ctx.arc(cx + ox, y + 30, 8, 0, Math.PI * 2); ctx.fill();
          ctx.save(); ctx.translate(cx + ox, y + 30); ctx.rotate(globalT * (hasPower ? 2.5 : 0));
          ctx.strokeStyle = '#67e8f9'; ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.moveTo(-6,0); ctx.lineTo(6,0); ctx.moveTo(0,-6); ctx.lineTo(0,6); ctx.stroke();
          ctx.restore();
        }
        if (hasPower) {
          const pulse = (globalT * 24 + i * 9) % 24;
          ctx.strokeStyle = '#22d3ee'; ctx.lineWidth = 1.8;
          ctx.globalAlpha = 1 - pulse / 24;
          ctx.beginPath(); ctx.arc(cx, y + 14, 5 + pulse, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
          ctx.globalAlpha = 1;
        }
      }
    } else if (room.type === 'storage') {
      for (let i = 0; i < room.width; i++) {
        const bx = x + i * cellW + 8, sw = cellW - 16;
        ctx.fillStyle = '#475569';
        ctx.fillRect(bx, y + 18, 3, h - 27); ctx.fillRect(bx + sw - 3, y + 18, 3, h - 27);
        ctx.fillRect(bx, y + 32, sw, 2.5); ctx.fillRect(bx, y + 48, sw, 2.5);
        ctx.fillStyle = '#b45309'; ctx.fillRect(bx + 6, y + 21, 18, 11);
        ctx.fillStyle = '#d97706'; ctx.fillRect(bx + 28, y + 23, 15, 9);
        ctx.fillStyle = '#92400e'; ctx.fillRect(bx + 10, y + 36, 20, 12);
        ctx.fillStyle = '#0369a1'; ctx.fillRect(bx + 34, y + 38, 14, 10);
        ctx.fillStyle = '#dc2626'; ctx.fillRect(bx + 8, y + 51, 10, h - 60);
        ctx.fillStyle = '#b45309'; ctx.fillRect(bx + 22, y + 52, 22, h - 61);
        ctx.strokeStyle = '#78350f'; ctx.lineWidth = 1; ctx.strokeRect(bx + 22, y + 52, 22, h - 61);
      }
    } else if (room.type === 'emergency') {
      for (let i = 0; i < room.width; i++) {
        const bx = x + i * cellW, cx = bx + cellW * 0.5;
        ctx.fillStyle = '#1f161b'; ctx.fillRect(bx + 6, y + 20, cellW - 12, h - 30);
        ctx.fillStyle = '#7f1d1d'; ctx.fillRect(bx + 10, y + 24, cellW - 20, 4);
        ctx.fillStyle = '#0f172a'; ctx.fillRect(cx - 22, y + 31, 44, 22);
        ctx.strokeStyle = room.mode === 'crisis' ? '#ef4444' : '#38bdf8';
        ctx.lineWidth = 1.2; ctx.strokeRect(cx - 22, y + 31, 44, 22);
        ctx.fillStyle = '#1e293b'; ctx.fillRect(cx - 24, y + h - 24, 48, 15);
        if (hasPower) {
          const beaconOn = room.mode === 'crisis' ? Math.sin(globalT * 12) > 0 : Math.sin(globalT * 3 + i) > 0.3;
          ctx.fillStyle = beaconOn ? '#ef4444' : '#7f1d1d';
          ctx.beginPath(); ctx.arc(cx, y + 14, 4.5, 0, Math.PI * 2); ctx.fill();
        }
      }
    } else if (room.type === 'repair') {
      for (let i = 0; i < room.width; i++) {
        const bx = x + i * cellW, cx = bx + cellW * 0.5;
        ctx.fillStyle = '#1c1917'; ctx.fillRect(bx + 6, y + 20, cellW - 12, h - 30);
        ctx.fillStyle = '#b45309'; ctx.fillRect(bx + 8, y + 20, cellW - 16, 4);
        ctx.fillStyle = '#991b1b'; ctx.fillRect(bx + 10, y + 30, 16, h - 42);
        ctx.fillStyle = '#f59e0b'; ctx.fillRect(bx + 12, y + 34, 12, 3);
        ctx.fillStyle = '#475569'; ctx.fillRect(cx - 6, y + h - 24, 34, 15);
        ctx.fillStyle = '#fbbf24'; ctx.fillRect(cx - 4, y + h - 27, 28, 3);
        if (hasPower && room.mode === 'dispatch') {
          ctx.fillStyle = '#fde047';
          ctx.beginPath(); ctx.arc(cx + 10, y + h - 29, 2.5 + Math.sin(globalT * 14) * 1, 0, Math.PI * 2); ctx.fill();
        }
      }
    } else if (room.type === 'hvac') {
      const ovCol = room.mode === 'heating' ? '#fb923c' : (room.mode === 'cooling' ? '#38bdf8' : '#4ade80');
      for (let i = 0; i < room.width; i++) {
        const bx = x + i * cellW, cx = bx + cellW * 0.5;
        ctx.fillStyle = '#0f172a'; ctx.fillRect(bx + 6, y + 20, cellW - 12, h - 30);
        ctx.fillStyle = '#334155'; ctx.fillRect(bx + 8, y + 20, cellW - 16, 7);
        ctx.fillStyle = '#ef4444'; ctx.fillRect(bx + 10, y + 32, 3, h - 44);
        ctx.fillStyle = '#0ea5e9'; ctx.fillRect(bx + 16, y + 32, 3, h - 44);
        ctx.fillStyle = '#1e293b'; ctx.beginPath(); ctx.arc(cx + 6, y + h * 0.56, 14, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = hasPower ? ovCol : '#475569'; ctx.lineWidth = 1.6; ctx.stroke();
        ctx.save(); ctx.translate(cx + 6, y + h * 0.56); ctx.rotate(globalT * (hasPower ? (room.mode === 'standby' ? 2 : 5.5) : 0));
        ctx.strokeStyle = hasPower ? ovCol : '#64748b'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(-10, 0); ctx.lineTo(10, 0); ctx.moveTo(0, -10); ctx.lineTo(0, 10); ctx.stroke();
        ctx.restore();
      }
    }

    // Label
    if (room.type !== 'elevator') {
      ctx.fillStyle = 'rgba(0,0,0,0.58)';
      ctx.fillRect(x + 4, y + 4, Math.min(w - 8, 92), 15);
      ctx.fillStyle = '#e6f6ea'; ctx.font = 'bold 10px sans-serif'; ctx.textAlign = 'left';
      ctx.fillText(`${ROOM_TYPES[room.type].name}${room.level > 1 ? ' ★'.repeat(room.level - 1) : ''}`, x + 7, y + 15);
    }

    // Progress bar
    const cfg = ROOM_TYPES[room.type];
    if (cfg.produces && !room.ready && !room.incident && getDwellersInRoom(room.id).length > 0) {
      const pct = clamp(room.progress / cfg.baseTime, 0, 1);
      ctx.fillStyle = 'rgba(0,0,0,0.7)'; ctx.fillRect(x + 6, y + h - 7, w - 12, 4);
      ctx.fillStyle = cfg.color; ctx.fillRect(x + 6, y + h - 7, (w - 12) * pct, 4);
    }

    // Incident overlay
    if (room.incident) {
      const flash = 0.25 + Math.sin(globalT * 14) * 0.18;
      ctx.fillStyle = `rgba(239,68,68,${flash})`;
      ctx.fillRect(x + 2, y + 2, w - 4, h - 4);
      const cx = x + w * 0.5, cy = y + h * 0.54;
      if (room.incident.type === 'fire') {
        ctx.font = `${Math.round(Math.min(cellH, 42) * 0.6)}px sans-serif`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('🔥', cx + Math.sin(globalT * 18) * 3, cy);
        ctx.textBaseline = 'alphabetic';
      } else {
        const zVariant = room.incident.zombieVariant || (room.incident.elite ? 'alpha' : (room.incident.type === 'roach' ? 'runner' : 'walker'));
        const zCfg = ZOMBIE_VARIANTS[zVariant] || ZOMBIE_VARIANTS.walker;
        const zCount = (zVariant === 'alpha' || zVariant === 'runner') ? 2 : (zVariant === 'brute' ? 1 : 1);
        const zScale = zCfg.scale;
        for (let zi = 0; zi < zCount; zi++) {
          const zPhase = room.id * 1.7 + zi * 2.5;
          const zSpeed = 3.2 * zCfg.speedMult;
          const zx = cx + Math.sin(globalT * zSpeed + zPhase) * Math.min(w * 0.28, 22);
          const dir = Math.cos(globalT * zSpeed + zPhase) >= 0 ? 1 : -1;
          const zy = y + h - 8;
          ctx.save();
          ctx.translate(zx, zy);
          ctx.scale(dir * zScale, zScale);
          if (zVariant === 'alpha') {
            ctx.fillStyle = 'rgba(168,85,247,0.42)';
            ctx.beginPath(); ctx.ellipse(0, 0, 12, 4, 0, 0, Math.PI * 2); ctx.fill();
          }
          const stride = Math.sin(globalT * 9 * zCfg.speedMult + zPhase) * 3;
          ctx.fillStyle = '#3b3c8a';
          ctx.fillRect(-4 + stride * 0.4, -12, 4, 9);
          ctx.fillRect(0 - stride * 0.4, -12, 4, 9);
          ctx.fillStyle = '#1e293b';
          ctx.fillRect(-4 + stride * 0.4, -3, 4, 3);
          ctx.fillRect(0 - stride * 0.4, -3, 4, 3);
          ctx.fillStyle = zCfg.shirtHex;
          ctx.fillRect(-5, -24, 10, 12);
          ctx.fillRect(2, -23, 5, 4);
          ctx.fillStyle = zCfg.skinHex;
          ctx.fillRect(7, -23, 8, 4);
          ctx.fillStyle = zCfg.skinHex;
          ctx.fillRect(-5, -34, 10, 10);
          ctx.fillStyle = 'rgba(0,0,0,0.22)';
          ctx.fillRect(-5, -34, 10, 2);
          if (zVariant === 'brute') {
            ctx.fillStyle = '#eab308';
            ctx.fillRect(-6, -37, 12, 4);
            ctx.fillStyle = '#fef08a';
            ctx.fillRect(3, -36, 3, 2);
          }
          ctx.fillStyle = zVariant === 'alpha' ? '#ff2244' : '#162112';
          ctx.fillRect(0, -30, 3, 2);
          ctx.fillStyle = '#233b1a';
          ctx.fillRect(-1, -26, 4, 1.5);
          ctx.restore();
        }
      }
      const pct = clamp(room.incident.hp / room.incident.maxHp, 0, 1);
      ctx.fillStyle = '#450a0a'; ctx.fillRect(x + 12, y + 22, w - 24, 5);
      ctx.fillStyle = '#ef4444'; ctx.fillRect(x + 12, y + 22, (w - 24) * pct, 5);
    } else if (room.damaged) {
      const dmgPct = clamp((room.hp ?? 100) / Math.max(1, room.maxHp || 100), 0, 1);
      ctx.strokeStyle = 'rgba(245,158,11,0.55)'; ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x + 12, y + 26); ctx.lineTo(x + 26, y + 40); ctx.lineTo(x + 20, y + 52);
      ctx.moveTo(x + w - 16, y + h - 32); ctx.lineTo(x + w - 28, y + h - 18);
      ctx.stroke();
      ctx.fillStyle = 'rgba(15,23,42,0.85)'; ctx.fillRect(x + 8, y + h - 13, w - 16, 6);
      ctx.fillStyle = '#f59e0b'; ctx.fillRect(x + 8, y + h - 13, (w - 16) * dmgPct, 6);
      ctx.fillStyle = 'rgba(120,53,15,0.9)'; ctx.fillRect(x + 6, y + 21, 56, 13);
      ctx.fillStyle = '#fde68a'; ctx.font = 'bold 8.5px sans-serif'; ctx.textAlign = 'left';
      ctx.fillText(`受损 ${Math.round(dmgPct * 100)}%`, x + 9, y + 30.5);
    } else if (room.aged) {
      ctx.fillStyle = 'rgba(113,63,18,0.88)'; ctx.fillRect(x + 6, y + 21, 44, 13);
      ctx.strokeStyle = 'rgba(254,240,138,0.8)'; ctx.lineWidth = 1; ctx.strokeRect(x + 6, y + 21, 44, 13);
      ctx.fillStyle = '#fef08a'; ctx.font = 'bold 8.5px sans-serif'; ctx.textAlign = 'left';
      ctx.fillText('⚙ 老化', x + 10, y + 30.5);
    }
    // Soft standby sensor-off dim overlay (distinct from blackout warnings)
    if (hasPower && !room.incident && room.type !== 'elevator' && _2dLightLvl < 0.96) {
      const dimAlpha = (1 - _2dLightLvl) * MOTION_LIGHT_CONFIG.standbyDimOpacity2D;
      ctx.fillStyle = `rgba(9,17,30,${dimAlpha.toFixed(3)})`;
      ctx.fillRect(x + 3, y + 3, w - 6, h - 10);
      // Subtle standby LED indicator dot
      ctx.fillStyle = 'rgba(56,189,248,0.58)';
      ctx.beginPath(); ctx.arc(x + 10, y + 10, 2, 0, Math.PI * 2); ctx.fill();
    }
    // Tiny household trash bags/boxes on room floor (1..3)
    const _2dTrash = Math.max(0, Math.min(3, Math.floor(room.trashCount || 0)));
    if (_2dTrash > 0) {
      const tPositions = [x + 14, x + 26, x + w - 22];
      for (let ti = 0; ti < _2dTrash; ti++) {
        const tx = tPositions[ti];
        const ty = y + h - 16;
        if (ti === 1) {
          ctx.fillStyle = '#b48a5a'; ctx.fillRect(tx, ty + 1, 9, 7);
          ctx.strokeStyle = '#78350f'; ctx.lineWidth = 0.8; ctx.strokeRect(tx, ty + 1, 9, 7);
        } else {
          ctx.fillStyle = '#334155'; ctx.fillRect(tx, ty, 8, 8);
          ctx.fillStyle = '#64748b'; ctx.fillRect(tx + 2, ty - 1, 4, 2);
        }
      }
    }

    // Live status overlay: only actionable power alerts (manualOff / shed) and collect-ready bubbles
    const pStatus = getRoomPowerStatusNow(room);
    if (isStreamRoomType(room.type) && !room.incident) {
      const ph = getRoomProdPerHourLive(room);
      let tag = '';
      let tagCol = cfg.color;
      if (pStatus === 'manualOff') { tag = '已拉闸'; tagCol = '#f87171'; }
      else if (pStatus === 'shed') { tag = '限电断'; tagCol = '#f87171'; }
      else if (pStatus === 'on' && ph > 0.05) { tag = `+${ph.toFixed(1)}/h`; tagCol = cfg.color; }
      if (tag) {
        ctx.fillStyle = 'rgba(15,23,42,0.82)';
        ctx.fillRect(x + w - 58, y + 4, 54, 14);
        ctx.strokeStyle = tagCol; ctx.lineWidth = 1; ctx.strokeRect(x + w - 58, y + 4, 54, 14);
        ctx.fillStyle = tagCol; ctx.font = 'bold 9px monospace'; ctx.textAlign = 'center';
        ctx.fillText(tag, x + w - 31, y + 14);
      }
    } else if (room.type === 'door') {
      if (room.incident && pStatus === 'on') {
        const dCtx = getRoomPowerContextNow(room);
        const dDrain = coreRules.getRoomPowerDrainPerHour(room, 0, dCtx);
        ctx.fillStyle = 'rgba(15,23,42,0.82)';
        ctx.fillRect(x + w - 56, y + 4, 52, 13);
        ctx.strokeStyle = '#f87171'; ctx.lineWidth = 1; ctx.strokeRect(x + w - 56, y + 4, 52, 13);
        ctx.fillStyle = '#f87171'; ctx.font = 'bold 8.5px monospace'; ctx.textAlign = 'center';
        ctx.fillText(`⚡↓${dDrain.toFixed(1)}/h`, x + w - 30, y + 13.5);
      }
    } else if (!isAutoBankRoomType(room.type) && room.ready && !room.incident) {
      const bob = Math.sin(globalT * 6.5) * 4;
      const cx = x + w * 0.5, cy = y + h * 0.42 + bob;
      ctx.fillStyle = cfg.color; ctx.beginPath(); ctx.arc(cx, cy, 17, 0, Math.PI * 2); ctx.fill();
      ctx.lineWidth = 2.5; ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.stroke();
      const autoPct = clamp((room.readyElapsed || 0) / coreRules.MANUAL_AUTO_COLLECT_SEC, 0, 1);
      if (autoPct > 0.01) {
        ctx.beginPath();
        ctx.arc(cx, cy, 17, -Math.PI * 0.5, -Math.PI * 0.5 + autoPct * Math.PI * 2);
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#fde047';
        ctx.stroke();
      }
      ctx.font = '16px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(cfg.icon, cx, cy + 1);
      ctx.textBaseline = 'alphabetic';
    } else if (!room.incident && room.type !== 'door' && room.type !== 'elevator' && room.type !== 'power') {
      if (pStatus === 'manualOff' || pStatus === 'shed') {
        const tag = pStatus === 'manualOff' ? '已拉闸' : '限电断';
        ctx.fillStyle = 'rgba(15,23,42,0.78)';
        ctx.fillRect(x + w - 54, y + 4, 50, 13);
        ctx.strokeStyle = '#f87171'; ctx.lineWidth = 1; ctx.strokeRect(x + w - 54, y + 4, 50, 13);
        ctx.fillStyle = '#f87171'; ctx.font = 'bold 8.5px monospace'; ctx.textAlign = 'center';
        ctx.fillText(tag, x + w - 29, y + 13.5);
      } else if (room.type === 'farm') {
        const rawH = coreRules.getFarmRawFoodPerHour(room, state.dwellers);
        if (rawH > 0.05) {
          ctx.fillStyle = 'rgba(15,23,42,0.78)';
          ctx.fillRect(x + w - 58, y + 4, 54, 13);
          ctx.strokeStyle = '#4ade80'; ctx.lineWidth = 1; ctx.strokeRect(x + w - 58, y + 4, 54, 13);
          ctx.fillStyle = '#4ade80'; ctx.font = 'bold 8.5px monospace'; ctx.textAlign = 'center';
          ctx.fillText(`+${rawH.toFixed(1)}食材`, x + w - 31, y + 13.5);
        }
      }
    }
    if ((pStatus === 'manualOff' || pStatus === 'autoOff' || pStatus === 'shed') && room.type !== 'elevator' && room.type !== 'door' && room.type !== 'power') {
      ctx.fillStyle = pStatus === 'autoOff' ? 'rgba(15,23,42,0.34)' : 'rgba(15,23,42,0.52)';
      ctx.fillRect(x + 2, y + 2, w - 4, h - 4);
    }

    ctx.lineWidth = isSel ? 3 : 1.5;
    ctx.strokeStyle = isSel ? '#facc15' : (room.incident ? '#ef4444' : '#4a7c4d');
    ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
    ctx.restore();
  }


  // ==================== FIRST-PERSON 3D CAMERA CHARACTER ====================
  const fpsState = {
    open: false,
    roomId: null,
    cam: null,
    lamp: null,
    lampOn: true,
    crouch: false,
    x: 0,
    z: 0.4,
    yaw: 0,
    pitch: -0.05,
    bobT: 0,
    ridingElev: false,
    elevTargetRow: null,
    elevBarKey: '',
    bounds: { xMin: -2, xMax: 2, zMin: -2, zMax: 1.0, yFloor: 0.16, yCeil: 2.86 },
    keys: { f: false, b: false, l: false, r: false },
    joy: { x: 0, y: 0 },
    inited: false,
    prevHost: null
  };

  function getFPSRoomBounds(room) {
    const W = elev3d.UNIT_W * (room.width || 1);
    const d = elev3d.UNIT_D;
    const deepD = getRoomDepth3D(room, d);
    const zFront = d * 0.5;
    const zBack = zFront - deepD;
    const b = roomCellBounds3D(room.row);
    const cx = ((room.col || 0) + (room.width || 1) * 0.5 - COLS * 0.5) * elev3d.UNIT_W;
    return {
      cx,
      W,
      deepD,
      hClear: (b.yTop - VAULT_CEIL_THICK) - (b.yBot + VAULT_FLOOR_THICK),
      xMin: cx - W * 0.5 + (hasAdjacentRoom(room, 'left') ? VAULT_WALL_THICK * 0.5 : VAULT_WALL_THICK) + 0.18,
      xMax: cx + W * 0.5 - (hasAdjacentRoom(room, 'right') ? VAULT_WALL_THICK * 0.5 : VAULT_WALL_THICK) - 0.18,
      zMin: zBack + VAULT_WALL_THICK + 0.30,
      zMax: zFront - 0.22,
      yFloor: b.yBot + VAULT_FLOOR_THICK,
      yCeil: b.yTop - VAULT_CEIL_THICK
    };
  }

  function updateFPSTitleAndRoom(rm, overrideTitle = null) {
    if (!rm) return;
    if (fpsState.roomId !== rm.id) {
      fpsState.roomId = rm.id;
      fpsState.bounds = getFPSRoomBounds(rm);
      document.querySelectorAll('#fpsRoomStrip .fps-room-btn').forEach(btn => {
        btn.classList.toggle('active', Number(btn.dataset.roomId) === rm.id);
      });
    }
    const titleEl = document.getElementById('fpsRoomTitle');
    if (titleEl) {
      if (overrideTitle) {
        titleEl.textContent = overrideTitle;
      } else {
        const def = ROOM_TYPES[rm.type] || { name: rm.type };
        titleEl.textContent = `${def.name} · ${fpsState.bounds.W.toFixed(1)}×${fpsState.bounds.hClear.toFixed(1)}×${fpsState.bounds.deepD.toFixed(1)}m`;
      }
    }
  }

  function refreshFPSRoomStrip() {
    const strip = document.getElementById('fpsRoomStrip');
    if (!strip) return;
    strip.innerHTML = '';
    const rooms = [...state.rooms].sort((a, b) => a.row - b.row || a.col - b.col);
    rooms.forEach(rm => {
      const def = ROOM_TYPES[rm.type] || { name: rm.type, icon: '🏠' };
      const btn = document.createElement('button');
      btn.className = 'fps-room-btn' + (rm.id === fpsState.roomId ? ' active' : '');
      btn.dataset.roomId = String(rm.id);
      btn.innerHTML = `${vt.room(rm.type)} ${def.name}`;
      btn.onclick = () => { sfx.click(); teleportFPSToRoom(rm.id); };
      strip.appendChild(btn);
    });
  }

  function updateFPSElevBar(curRoom) {
    const bar = document.getElementById('fpsElevBar');
    if (!bar) return;
    const rig = elev3d.elevRig;
    if (!rig || !curRoom || !fpsState.open) {
      bar.classList.remove('show');
      fpsState.elevBarKey = '';
      return;
    }
    const shaftX = typeof rig.shaftX === 'number'
      ? rig.shaftX
      : ((rig.shaftCol ?? 3) + 0.5 - COLS * 0.5) * elev3d.UNIT_W;
    const nearShaft = fpsState.ridingElev || (curRoom.type === 'elevator') ||
      (state.rooms.some(r => r.type === 'elevator' && r.row === curRoom.row) && Math.abs(fpsState.x - shaftX) <= 3.6);
    if (!nearShaft) {
      bar.classList.remove('show');
      fpsState.elevBarKey = '';
      return;
    }
    const cabAtRow = Math.abs(state.elevatorY - curRoom.row) < 0.14;
    const inCab = fpsState.ridingElev || (curRoom.type === 'elevator' && Math.abs(fpsState.x - shaftX) <= 0.88 && fpsState.z <= 0.52);
    const activeRow = fpsState.ridingElev ? fpsState.elevTargetRow : curRoom.row;
    const key = `${curRoom.row}|${cabAtRow ? 1 : 0}|${inCab ? 1 : 0}|${fpsState.ridingElev ? 1 : 0}|${activeRow}|${rig.minRow}-${rig.maxRow}`;
    bar.classList.add('show');
    if (fpsState.elevBarKey === key) return;
    fpsState.elevBarKey = key;

    bar.innerHTML = '';
    const lbl = document.createElement('span');
    lbl.className = 'fps-elev-label';
    lbl.innerHTML = fpsState.ridingElev
      ? `${vt.icon('elevator')} 前往 ${activeRow === 0 ? 'G' : `B${activeRow}`}...`
      : (inCab ? `${vt.icon('elevator')} 选择楼层` : (cabAtRow ? `${vt.icon('elevator')} 轿厢已到达` : `${vt.icon('elevator')} 电梯井`));
    bar.appendChild(lbl);

    if (!cabAtRow && !fpsState.ridingElev) {
      const callBtn = document.createElement('button');
      callBtn.className = 'fps-elev-btn call';
      callBtn.textContent = '呼叫电梯';
      callBtn.onclick = () => {
        sfx.click();
        state.elevatorTargetRow = curRoom.row;
        toast(`正在呼叫电梯至 ${curRoom.row === 0 ? 'G' : `B${curRoom.row}`}`, 'ok');
      };
      bar.appendChild(callBtn);
    }

    for (let r = rig.minRow; r <= rig.maxRow; r++) {
      const hasShaftFloor = state.rooms.some(rm => rm.type === 'elevator' && rm.row === r);
      if (!hasShaftFloor) continue;
      const btn = document.createElement('button');
      btn.className = 'fps-elev-btn' + (r === activeRow ? ' active' : '');
      btn.textContent = r === 0 ? 'G' : `B${r}`;
      btn.disabled = fpsState.ridingElev;
      btn.onclick = () => {
        sfx.click();
        if (inCab) {
          if (r === curRoom.row && Math.abs(state.elevatorY - r) < 0.14) return;
          state.elevatorTargetRow = r;
          fpsState.ridingElev = true;
          fpsState.elevTargetRow = r;
          fpsState.x = clamp(fpsState.x, shaftX - 0.56, shaftX + 0.56);
          fpsState.z = clamp(fpsState.z, -1.04, 0.36);
          toast(`电梯正在前往 ${r === 0 ? 'G' : `B${r}`}`, 'ok');
        } else if (r === curRoom.row) {
          state.elevatorTargetRow = r;
          toast(`正在呼叫电梯至 ${r === 0 ? 'G' : `B${r}`}`, 'ok');
        } else {
          state.elevatorTargetRow = curRoom.row;
          toast('请先走进电梯轿厢，再选择目标楼层', 'warn');
        }
      };
      bar.appendChild(btn);
    }
  }

  function teleportFPSToRoom(roomId) {
    const rm = getRoomById(roomId) || state.rooms[0];
    if (!rm) return;
    if (fpsState.ridingElev) {
      fpsState.ridingElev = false;
      fpsState.elevTargetRow = null;
      state.elevatorTargetRow = null;
    }
    fpsState.roomId = rm.id;
    fpsState.bounds = getFPSRoomBounds(rm);
    fpsState.x = rm.type === 'elevator'
      ? (fpsState.bounds.cx - 1.68)
      : fpsState.bounds.cx;
    // Start aligned nicely inside room walkway (elevator spawns in left airlock corridor)
    fpsState.z = rm.type === 'elevator'
      ? DOOR_CENTER_Z_GAME
      : clamp(fpsState.bounds.zMax - 0.35, fpsState.bounds.zMin, fpsState.bounds.zMax);
    fpsState.yaw = rm.type === 'elevator' ? -Math.PI * 0.5 : 0;
    fpsState.pitch = -0.06;
    fpsState.bobT = 0;
    fpsState.elevBarKey = '';
    updateFPSTitleAndRoom(rm);
    const coordsEl = document.getElementById('fpsCoords');
    if (coordsEl) {
      const eyeH = fpsState.crouch ? 1.05 : 1.62;
      coordsEl.textContent = `${(fpsState.x - fpsState.bounds.cx).toFixed(1)}, ${fpsState.z.toFixed(1)}, ${eyeH.toFixed(2)}m`;
    }
    refreshFPSRoomStrip();
  }

  function initFPSControls() {
    if (fpsState.inited) return;
    fpsState.inited = true;

    const host = document.getElementById('fpsCanvasHost');
    let dragging = false, lastX = 0, lastY = 0, activePtr = null;
    host.addEventListener('pointerdown', e => {
      dragging = true; activePtr = e.pointerId; lastX = e.clientX; lastY = e.clientY;
      try { host.setPointerCapture(e.pointerId); } catch (err) {}
    });
    host.addEventListener('pointermove', e => {
      if (!dragging || e.pointerId !== activePtr || !fpsState.open) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX; lastY = e.clientY;
      const sens = 0.0032;
      fpsState.yaw -= dx * sens;
      fpsState.pitch = clamp(fpsState.pitch - dy * sens, -0.78, 0.78);
    });
    const endDrag = e => {
      if (e.pointerId === activePtr) { dragging = false; activePtr = null; }
    };
    host.addEventListener('pointerup', endDrag);
    host.addEventListener('pointercancel', endDrag);

    // 360° Analog virtual joystick (multi-touch safe with pointer capture)
    const joyPad = document.getElementById('fpsMovePad');
    const joyKnob = document.getElementById('fpsJoyKnob');
    if (joyPad && joyKnob) {
      let joyPtr = null;
      const DEADZONE = 0.12;
      const resetJoy = () => {
        joyPtr = null;
        fpsState.joy.x = 0;
        fpsState.joy.y = 0;
        joyKnob.style.transform = 'translate3d(0, 0, 0)';
        joyPad.classList.remove('active');
      };
      const updateJoy = (e) => {
        const rect = joyPad.getBoundingClientRect();
        const maxR = Math.max(18, Math.min(rect.width, rect.height) * 0.42);
        const cx = rect.left + rect.width * 0.5;
        const cy = rect.top + rect.height * 0.5;
        let dx = e.clientX - cx;
        let dy = e.clientY - cy;
        const dist = Math.hypot(dx, dy);
        if (dist > maxR && dist > 0) {
          const s = maxR / dist;
          dx *= s;
          dy *= s;
        }
        joyKnob.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
        const norm = Math.min(1, dist / maxR);
        if (norm < DEADZONE) {
          fpsState.joy.x = 0;
          fpsState.joy.y = 0;
        } else {
          const scaled = (norm - DEADZONE) / (1 - DEADZONE);
          const dirX = dist > 0 ? dx / Math.min(dist, maxR) : 0;
          const dirY = dist > 0 ? dy / Math.min(dist, maxR) : 0;
          fpsState.joy.x = dirX * scaled;
          fpsState.joy.y = dirY * scaled;
        }
      };
      joyPad.addEventListener('pointerdown', e => {
        e.preventDefault();
        e.stopPropagation();
        if (joyPtr !== null) return;
        joyPtr = e.pointerId;
        joyPad.classList.add('active');
        try { joyPad.setPointerCapture(e.pointerId); } catch (err) {}
        updateJoy(e);
      });
      joyPad.addEventListener('pointermove', e => {
        if (e.pointerId !== joyPtr) return;
        e.preventDefault();
        e.stopPropagation();
        updateJoy(e);
      });
      const endJoy = e => {
        if (e.pointerId !== joyPtr) return;
        e.stopPropagation();
        resetJoy();
      };
      joyPad.addEventListener('pointerup', endJoy);
      joyPad.addEventListener('pointercancel', endJoy);
      joyPad.addEventListener('lostpointercapture', endJoy);
      window.addEventListener('blur', resetJoy);
    }

    // Keyboard WASD / Arrow / C crouch / Esc exit
    window.addEventListener('keydown', e => {
      if (!fpsState.open) return;
      const k = e.key.toLowerCase();
      if (k === 'w' || k === 'arrowup') { fpsState.keys.f = true; e.preventDefault(); }
      else if (k === 's' || k === 'arrowdown') { fpsState.keys.b = true; e.preventDefault(); }
      else if (k === 'a' || k === 'arrowleft') { fpsState.keys.l = true; e.preventDefault(); }
      else if (k === 'd' || k === 'arrowright') { fpsState.keys.r = true; e.preventDefault(); }
      else if (k === 'c') { toggleFPSCrouch(); }
      else if (k === 'f') { toggleFPSLamp(); }
      else if (k === 'e') { triggerFPSInteract(); }
      else if (k === 'escape') { closeFPSMode(); }
    });
    window.addEventListener('keyup', e => {
      if (!fpsState.open) return;
      const k = e.key.toLowerCase();
      if (k === 'w' || k === 'arrowup') fpsState.keys.f = false;
      else if (k === 's' || k === 'arrowdown') fpsState.keys.b = false;
      else if (k === 'a' || k === 'arrowleft') fpsState.keys.l = false;
      else if (k === 'd' || k === 'arrowright') fpsState.keys.r = false;
    });

    document.getElementById('fpsExitBtn').onclick = () => { sfx.click(); closeFPSMode(); };
    document.getElementById('fpsCrouchBtn').onclick = () => { sfx.click(); toggleFPSCrouch(); };
    document.getElementById('fpsLampBtn').onclick = () => { sfx.click(); toggleFPSLamp(); };
    const interactBtn = document.getElementById('fpsInteractBtn');
    if (interactBtn) interactBtn.onclick = () => { triggerFPSInteract(); };
    const jump3d = document.getElementById('fpsJumpElev3d');
    if (jump3d) {
      jump3d.onclick = () => {
        sfx.click();
        const rid = fpsState.roomId || selectedRoomId || null;
        closeFPSMode();
        openElev3DModal(rid);
      };
    }
  }

  function getFPSInteractAction(room) {
    if (!room) return null;
    if (room.incident && room.incident.type === 'fire') {
      return { kind: 'extinguish', label: '灭火喷射 (-35HP)', btnLabel: '灭火' };
    }
    if (room.ready && !isAutoBankRoomType(room.type)) {
      return { kind: 'collect', label: `收集 ${ROOM_TYPES[room.type]?.name || '产出'}`, btnLabel: '收集' };
    }
    if (room.type === 'hvac') {
      const next = room.hvacOverride === 'heating' ? 'cooling' : (room.hvacOverride === 'cooling' ? 'auto' : 'heating');
      const nextLbl = next === 'heating' ? '强制供暖' : (next === 'cooling' ? '强制通风' : '自动恒温');
      return { kind: 'hvac', next, label: `切换温控：${nextLbl}`, btnLabel: '温控' };
    }
    if (room.type !== 'elevator' && room.type !== 'door') {
      return { kind: 'breaker', label: room.manualOff ? '合闸供电' : '拉闸断电', btnLabel: room.manualOff ? '合闸' : '拉闸' };
    }
    return null;
  }

  function triggerFPSInteract() {
    if (!fpsState.open) return;
    const rm = getRoomById(fpsState.roomId);
    const act = getFPSInteractAction(rm);
    if (!rm || !act) return;
    sfx.click();
    if (act.kind === 'extinguish' && rm.incident) {
      rm.incident.hp = Math.max(0, rm.incident.hp - 35);
      sfx.collect();
      toast(`已喷射灭火器！剩余火势 HP ${Math.round(rm.incident.hp)}`, 'ok');
    } else if (act.kind === 'collect') {
      collectRoom(rm);
    } else if (act.kind === 'hvac') {
      rm.hvacOverride = act.next;
      toast(`温控室已切换为：${act.label.replace('切换温控：', '')}`, 'ok');
      saveGame();
    } else if (act.kind === 'breaker') {
      rm.manualOff = !rm.manualOff;
      toast(`${ROOM_TYPES[rm.type]?.name || '房间'} 已${rm.manualOff ? '拉闸断电' : '合闸复电'}`, rm.manualOff ? 'warn' : 'ok');
      updateUI();
      saveGame();
    }
  }

  function toggleFPSCrouch() {
    fpsState.crouch = !fpsState.crouch;
    const btn = document.getElementById('fpsCrouchBtn');
    if (btn) {
      btn.innerHTML = `${vt.icon('user')} ${fpsState.crouch ? '蹲下' : '站立'}`;
      btn.classList.toggle('active', fpsState.crouch);
    }
  }

  function toggleFPSLamp() {
    fpsState.lampOn = !fpsState.lampOn;
    if (fpsState.lamp) fpsState.lamp.intensity = fpsState.lampOn ? 0.22 : 0;
    const btn = document.getElementById('fpsLampBtn');
    if (btn) btn.classList.toggle('active', fpsState.lampOn);
  }

  function openFPSMode(roomId) {
    if (!elev3dReady()) {
      toast('3D 渲染器尚未就绪', 'danger');
      return;
    }
    if (observerMode) setObserverMode(false);
    if (elev3d.modalOpen) closeElev3DModal();
    initFPSControls();

    if (!fpsState.cam) {
      fpsState.cam = new THREE.PerspectiveCamera(48, 1.7, 0.08, 80);
    }
    const lampBtn = document.getElementById('fpsLampBtn');
    if (lampBtn) lampBtn.classList.toggle('active', fpsState.lampOn);

    // Mount the shared WebGL canvas directly inside #fpsCanvasHost
    const host = _fpsHostEl || (_fpsHostEl = document.getElementById('fpsCanvasHost'));
    fpsState.prevHost = elev3d.renderer.domElement.parentNode;
    host.innerHTML = '';
    host.appendChild(elev3d.renderer.domElement);

    // Use true 1:1 metric scale while walking inside 3D rooms
    setRoomsScaleX(1);
    elev3d.fpsW = 0; elev3d.fpsH = 0;
    requestShadowUpdate(true);

    fpsState.open = true;
    setHudViewMode('fps');
    fpsState.keys = { f: false, b: false, l: false, r: false };
    document.getElementById('fpsOverlay').classList.add('open');
    const firstRoom = state.rooms.find(r => r.type !== 'elevator' && r.type !== 'door') || state.rooms[1] || state.rooms[0];
    const targetRoomId = roomId || (selectedRoomId && getRoomById(selectedRoomId) ? selectedRoomId : (firstRoom ? firstRoom.id : null));
    teleportFPSToRoom(targetRoomId);
    toast('已进入第一人称视角（拖动环顾，方向键/WASD 行走）', 'ok');
  }

  function closeFPSMode() {
    if (!fpsState.open) return;
    fpsState.open = false;
    fpsState.ridingElev = false;
    fpsState.elevTargetRow = null;
    fpsState.elevBarKey = '';
    if (state.elevatorTargetRow != null && !elev3d.modalOpen) {
      state.elevatorTargetRow = null;
    }
    fpsState.keys = { f: false, b: false, l: false, r: false };
    document.getElementById('fpsOverlay').classList.remove('open');
    document.getElementById('fpsElevBar')?.classList.remove('show');
    setHudViewMode(observerMode ? 'observer' : 'management');
    if (elev3d.renderer && elev3d.renderer.domElement.parentNode) {
      elev3d.renderer.domElement.parentNode.removeChild(elev3d.renderer.domElement);
    }
    const inlineHost = _inlineHostEl || (_inlineHostEl = document.getElementById('inline3dLayer'));
    if (elev3d.renderer && inlineHost) {
      elev3d.renderer.domElement.style.width = '100%';
      elev3d.renderer.domElement.style.height = '100%';
      elev3d.renderer.domElement.style.display = 'block';
      inlineHost.appendChild(elev3d.renderer.domElement);
    }
    elev3d.fpsW = 0; elev3d.fpsH = 0;
    elev3d.inlineW = 0; elev3d.inlineH = 0;
    requestShadowUpdate(true);
  }

  function renderFPSFrame(dt) {
    if (!elev3dReady() || !fpsState.open || !fpsState.cam) return;
    const host = _fpsHostEl || (_fpsHostEl = document.getElementById('fpsCanvasHost'));
    // Use clientWidth/clientHeight for native viewport sizing without transform distortion
    const rw = Math.max(240, Math.round(host.clientWidth || layout.canvasW || 640));
    const rh = Math.max(160, Math.round(host.clientHeight || layout.canvasH || 360));
    if (elev3d.fpsW !== rw || elev3d.fpsH !== rh) {
      elev3d.fpsW = rw; elev3d.fpsH = rh;
      elev3d.renderer.setSize(rw, rh, false);
      fpsState.cam.aspect = rw / rh;
      fpsState.cam.updateProjectionMatrix();
    }

    const nowMs = performance.now();
    // Ensure 1:1 world meters & sync rooms/dwellers/animations
    setRoomsScaleX(1);
    syncVault3DRooms();
    syncVault3DDwellers(null);
    stepElev3DRig(nowMs, null);

    // First-person horizontal movement along camera yaw (blends keyboard + analog joystick)
    const spd = (fpsState.crouch ? 1.35 : 2.15) * dt;
    const sinY = Math.sin(fpsState.yaw);
    const cosY = Math.cos(fpsState.yaw);
    let inForward = (fpsState.keys.f ? 1 : 0) - (fpsState.keys.b ? 1 : 0) - (fpsState.joy?.y || 0);
    let inRight = (fpsState.keys.r ? 1 : 0) - (fpsState.keys.l ? 1 : 0) + (fpsState.joy?.x || 0);
    const rawMag = Math.hypot(inForward, inRight);
    if (rawMag > 1) {
      inForward /= rawMag;
      inRight /= rawMag;
    }
    const moveMag = Math.min(1, rawMag);
    const moveX = -sinY * inForward + cosY * inRight;
    const moveZ = -cosY * inForward - sinY * inRight;
    const len = moveMag;

    let curRoom = getRoomById(fpsState.roomId) || state.rooms[0];
    const rig = elev3d.elevRig;
    const shaftX = rig
      ? (typeof rig.shaftX === 'number' ? rig.shaftX : ((rig.shaftCol ?? 3) + 0.5 - COLS * 0.5) * elev3d.UNIT_W)
      : null;

    if (fpsState.ridingElev && rig) {
      const targetRow = fpsState.elevTargetRow;
      state.elevatorTargetRow = targetRow;
      // Gently allow looking around and micro-stepping inside the moving cab
      if (len > 0.01) {
        fpsState.x = clamp(fpsState.x + moveX * spd * 0.5, shaftX - 0.56, shaftX + 0.56);
        fpsState.z = clamp(fpsState.z + moveZ * spd * 0.5, -1.04, 0.36);
      } else {
        fpsState.x = clamp(fpsState.x, shaftX - 0.56, shaftX + 0.56);
        fpsState.z = clamp(fpsState.z, -1.04, 0.36);
      }
      const rideBounds = roomCellBounds3D(state.elevatorY);
      fpsState.bounds.yFloor = rideBounds.yBot + 0.12;
      fpsState.bounds.yCeil = rideBounds.yBot + 2.68;
      const destLabel = targetRow === 0 ? 'G' : `B${targetRow}`;
      updateFPSTitleAndRoom(curRoom, `电梯运行中 · 前往 ${destLabel}`);
      if (Math.abs(state.elevatorY - targetRow) < 0.06) {
        fpsState.ridingElev = false;
        fpsState.elevTargetRow = null;
        const destElev = state.rooms.find(r => r.type === 'elevator' && r.row === targetRow);
        if (destElev) {
          curRoom = destElev;
          updateFPSTitleAndRoom(destElev);
        }
        toast(`已到达 ${destLabel} 楼层，门开启后可走出电梯`, 'ok');
      }
    } else if (curRoom) {
      const span = findSameRowWalkableSpan(state.rooms, curRoom.row, curRoom.col);
      const floorXMin = (span.minCol - COLS * 0.5) * elev3d.UNIT_W + VAULT_WALL_THICK + PLAYER_RADIUS;
      const floorXMax = (span.maxCol - COLS * 0.5) * elev3d.UNIT_W - VAULT_WALL_THICK - PLAYER_RADIUS;

      let oldX = fpsState.x;
      let candX = oldX;
      let candZ = fpsState.z;
      if (len > 0.01) {
        candX = clamp(oldX + moveX * spd, floorXMin, floorXMax);
        candZ += moveZ * spd;
        fpsState.bobT += dt * (fpsState.crouch ? 6.5 : 9.5) * len;
      }

      // Check outer automatic airlock doors between adjacent rooms on the same floor
      const padWall = WALL_HALF_THICK + PLAYER_RADIUS;
      const alignedDoorZ = isAlignedWithDoorOpening(candZ, DOOR_CENTER_Z_GAME, DOOR_OPEN_HALF_Z);
      for (let colB = span.minCol + 1; colB < span.maxCol; colB++) {
        const leftRm = findRoomAtCell(state.rooms, curRoom.row, colB - 1);
        const rightRm = findRoomAtCell(state.rooms, curRoom.row, colB);
        if (!leftRm || !rightRm || leftRm.id === rightRm.id) continue;
        const xB = (colB - COLS * 0.5) * elev3d.UNIT_W;
        const doorReady = alignedDoorZ && getDoorOpenProgress(curRoom.row, colB) >= DOOR_PASS_THRESHOLD;
        if (!doorReady) {
          if (oldX <= xB - padWall + 0.04 && candX > xB - padWall) candX = xB - padWall;
          else if (oldX >= xB + padWall - 0.04 && candX < xB + padWall) candX = xB + padWall;
          else if (oldX < xB && candX > xB - padWall && Math.abs(oldX - xB) >= WALL_HALF_THICK * 0.6) candX = xB - padWall;
          else if (oldX > xB && candX < xB + padWall && Math.abs(oldX - xB) >= WALL_HALF_THICK * 0.6) candX = xB + padWall;
        }
      }

      // Check inner elevator shaft landing doors (shaft walls sit at shaftX ± 1.125, outer edge ± 1.25)
      const rowElev = span.rooms.find(r => r.type === 'elevator');
      if (rowElev && shaftX != null) {
        const innerOuterEdge = 1.25 + PLAYER_RADIUS; // 1.43m from shaft center
        const innerDoorOpen = Math.abs(state.elevatorY - curRoom.row) < 0.14 &&
          elev3d.doorProg >= DOOR_PASS_THRESHOLD &&
          alignedDoorZ;
        if (!innerDoorOpen) {
          if (oldX <= shaftX - innerOuterEdge + 0.06 && candX > shaftX - innerOuterEdge) candX = shaftX - innerOuterEdge;
          else if (oldX >= shaftX + innerOuterEdge - 0.06 && candX < shaftX + innerOuterEdge) candX = shaftX + innerOuterEdge;
          else if (Math.abs(oldX - shaftX) < 0.92) {
            candX = clamp(candX, shaftX - 0.62, shaftX + 0.62);
          }
        }
      }

      fpsState.x = candX;

      // Seamlessly switch active room when player crosses into an adjacent room on the same floor
      const nextCol = Math.floor(fpsState.x / elev3d.UNIT_W + COLS * 0.5);
      const nextRoom = findRoomAtCell(state.rooms, curRoom.row, nextCol);
      if (nextRoom && nextRoom.id !== curRoom.id) {
        // Release elevator parking if player walks away from the elevator
        if (curRoom.type === 'elevator' && nextRoom.type !== 'elevator' && state.elevatorTargetRow === curRoom.row) {
          state.elevatorTargetRow = null;
        }
        curRoom = nextRoom;
        updateFPSTitleAndRoom(curRoom);
      }

      // Clamp Z cleanly to current room or cab depth
      if (curRoom.type === 'elevator' && shaftX != null && Math.abs(fpsState.x - shaftX) <= 0.92) {
        fpsState.z = clamp(candZ, -1.06, 0.40);
      } else {
        fpsState.z = clamp(candZ, fpsState.bounds.zMin, fpsState.bounds.zMax);
      }
    }

    updateFPSElevBar(curRoom);

    const b = fpsState.bounds;
    const eyeH = fpsState.crouch ? 1.05 : 1.62;
    const bobOffset = len > 0.01 && !fpsState.ridingElev ? Math.sin(fpsState.bobT) * (fpsState.crouch ? 0.022 : 0.036) : 0;
    const eyeY = clamp(b.yFloor + eyeH + bobOffset, b.yFloor + 0.5, b.yCeil - 0.18);

    fpsState.cam.rotation.order = 'YXZ';
    fpsState.cam.position.set(fpsState.x, eyeY, fpsState.z);
    fpsState.cam.rotation.set(fpsState.pitch, fpsState.yaw, 0);
    if (fpsState.lampOn) {
      _fpsLampDesc.x = fpsState.x;
      _fpsLampDesc.y = eyeY - 0.08;
      _fpsLampDesc.z = fpsState.z;
      updateInteriorLightPool(fpsState.x, eyeY, fpsState.z, false, _fpsLampDesc);
    } else {
      updateInteriorLightPool(fpsState.x, eyeY, fpsState.z, false, null);
    }
    stepShadowRefresh(nowMs);

    elev3d.renderer.render(elev3d.scene, fpsState.cam);

    const coordsEl = _fpsCoordsEl || (_fpsCoordsEl = document.getElementById('fpsCoords'));
    if (coordsEl) {
      const nextCoords = `${(fpsState.x - b.cx).toFixed(1)}, ${fpsState.z.toFixed(1)}, ${(eyeY - b.yFloor).toFixed(2)}m`;
      if (_lastFpsCoords !== nextCoords) {
        _lastFpsCoords = nextCoords;
        coordsEl.textContent = nextCoords;
      }
    }
    // PRD8-08: Update crosshair interact prompt & touch button
    const act = getFPSInteractAction(curRoom);
    const pEl = document.getElementById('fpsInteractPrompt');
    const bEl = document.getElementById('fpsInteractBtn');
    if (pEl && bEl) {
      if (act) {
        pEl.textContent = `[E / 点击] ${act.label}`;
        pEl.classList.add('show');
        bEl.textContent = act.btnLabel;
        bEl.classList.add('show');
      } else {
        pEl.classList.remove('show');
        bEl.classList.remove('show');
      }
    }
  }


  function renderVault3DInline() {
    if (!elev3dReady() || elev3d.modalOpen || fpsState.open) return;
    if (state) {
      const fc = coreRules.ensureForecourtState(state);
      const doorR = state.rooms.find(r => r.type === 'door');
      elev3d.forecourtState = {
        defenseLevel: fc.defenseLevel,
        loadingLevel: fc.loadingLevel,
        vehicleLevel: fc.vehicleLevel,
        caravanDocked: fc.caravanDocked,
        caravanStaySec: fc.caravanStaySec,
        caravanEtaSec: fc.caravanEtaSec,
        doorAlert: !!(doorR && doorR.incident),
        wasteActive: state.dwellers.some(d => d.status === 'wasteland'),
      };
    }

    const maxBuiltRow = getBuiltFocusRow();
    const spanRows = 0.88 + maxBuiltRow;

    const sidePadCols = 11.0; // extend 3D road, desert & mesas cleanly past BOTH left & right edges!
    const skyPadRows = 2.35; // generous headroom so pushed-back 3D mesas NEVER clip at the top!
    const sidePadW = layout.cellW * sidePadCols;
    const skyPadH = layout.cellH * skyPadRows;
    const vx = layout.x0 - sidePadW;
    const vy = layout.groundY - 0.88 * layout.cellH - skyPadH;
    const vw = (COLS + sidePadCols * 2) * layout.cellW;
    const vh = (spanRows + skyPadRows) * layout.cellH;

    // Render ONLY the visible screen viewport at 1:1 native DPR sharpness (instead of stretching one buffer over 28 columns!)
    const targetW = Math.max(320, Math.round(layout.canvasW));
    const targetH = Math.max(240, Math.round(layout.canvasH));
    if (Math.abs(targetW - elev3d.inlineW) > 2 || Math.abs(targetH - elev3d.inlineH) > 2) {
      elev3d.inlineW = targetW; elev3d.inlineH = targetH;
      elev3d.renderer.setSize(targetW, targetH, false);
    }

    // Match exact 2D cell aspect ratio to avoid ANY horizontal/vertical drift across all screen sizes!
    const cellAspect2D = layout.cellW / Math.max(1, layout.cellH);
    const baseAspect3D = elev3d.UNIT_W / elev3d.UNIT_H;
    const sx = cellAspect2D / baseAspect3D;
    setRoomsScaleX(sx);

    const totalW3D = (COLS + sidePadCols * 2) * elev3d.UNIT_W * sx;
    const yTop3D = (0.88 + skyPadRows) * elev3d.UNIT_H;
    const yBot3D = -maxBuiltRow * elev3d.UNIT_H;
    const totalH3D = yTop3D - yBot3D;
    const halfW = totalW3D * 0.5;
    const halfH = totalH3D * 0.5;
    const centerY = (yTop3D + yBot3D) * 0.5;
    const zFront = elev3d.UNIT_D * 0.5;
    const dFront = 14.0;
    const camZ = zFront + dFront;
    const near = 0.5, far = 120.0;

    // Exact visible 2D world rect covered by screen [0..canvasW, 0..canvasH]
    const zInv = 1 / Math.max(0.25, cam.zoom);
    const scrW2D = layout.canvasW * zInv;
    const scrH2D = layout.canvasH * zInv;
    const scrLeft = layout.canvasW * 0.5 + cam.x - scrW2D * 0.5;
    const scrRight = scrLeft + scrW2D;
    const scrTop = layout.canvasH * 0.5 + cam.y - scrH2D * 0.5;
    const scrBottom = scrTop + scrH2D;

    const x3d = px => ((px - vx) / Math.max(1, vw) - 0.5) * totalW3D;
    const y3d = py => centerY + (0.5 - (py - vy) / Math.max(1, vh)) * totalH3D;
    const visL = x3d(scrLeft);
    const visR = x3d(scrRight);
    const visT = y3d(scrTop);
    const visB = y3d(scrBottom);
    _inlineVisBounds.minX = visL;
    _inlineVisBounds.maxX = visR;
    _inlineVisBounds.minY = visB;
    _inlineVisBounds.maxY = visT;

    // Off-axis perspective projection mapped 1:1 to screen pan (cam.x, cam.y):
    const worldCenterX = (layout.canvasW * 0.5 - (vx + vw * 0.5)) / Math.max(1, vw) * totalW3D;
    const worldCenterY = centerY - ((layout.canvasH * 0.5 - (vy + vh * 0.5)) / Math.max(1, vh) * totalH3D);
    const panWorldX = (cam.x / Math.max(1, vw)) * totalW3D;
    const panWorldY = -(cam.y / Math.max(1, vh)) * totalH3D;
    const camX = clamp(worldCenterX + panWorldX, -halfW * 0.94, halfW * 0.94);
    const deepBot3D = -ROWS * elev3d.UNIT_H;
    const camY = clamp(worldCenterY + panWorldY, deepBot3D, centerY + halfH * 0.92);

    elev3d.inlineCam.position.set(camX, camY, camZ);
    elev3d.inlineCam.rotation.set(0, 0, 0);
    elev3d.inlineCam.updateMatrixWorld();

    if (elev3d.orthoMode) {
      const oLeft   = visL - camX;
      const oRight  = visR - camX;
      const oTop    = visT - camY;
      const oBottom = visB - camY;
      elev3d.inlineCam.projectionMatrix.makeOrthographic(oLeft, oRight, oTop, oBottom, near, far);
    } else {
      const sNear = near / dFront;
      const left   = (visL - camX) * sNear;
      const right  = (visR - camX) * sNear;
      const top    = (visT - camY) * sNear;
      const bottom = (visB - camY) * sNear;
      elev3d.inlineCam.projectionMatrix.makePerspective(left, right, top, bottom, near, far);
    }
    elev3d.inlineCam.projectionMatrixInverse.copy(elev3d.inlineCam.projectionMatrix).invert();

    const nowMs = performance.now();
    syncVault3DRooms();
    syncVault3DDwellers(_inlineVisBounds);
    stepElev3DRig(nowMs, _inlineVisBounds);
    updateInteriorLightPool(camX, camY, 0, true);
    stepShadowRefresh(nowMs);

    elev3d.renderer.render(elev3d.scene, elev3d.inlineCam);
    // Keep WebGL canvas layered natively inside #inline3dLayer — zero WebGL->2D copy!
    const inlineHost = _inlineHostEl || (_inlineHostEl = document.getElementById('inline3dLayer'));
    if (inlineHost && elev3d.renderer.domElement.parentNode !== inlineHost) {
      elev3d.renderer.domElement.style.width = '100%';
      elev3d.renderer.domElement.style.height = '100%';
      elev3d.renderer.domElement.style.display = 'block';
      inlineHost.appendChild(elev3d.renderer.domElement);
    }
  }

  function refreshElev3DModalButtons() {
    const hud = document.getElementById('elev3dHud');
    if (!hud) return;
    hud.innerHTML = '';

    const panoBtn = document.createElement('button');
    panoBtn.className = 'e3d-btn' + (elev3d.modalFocusRoomId === null ? ' active' : '');
    panoBtn.innerHTML = `${vt.icon('home')} 全景`;
    panoBtn.onclick = () => {
      sfx.click();
      elev3d.modalFocusRoomId = null;
      const maxR = getBuiltFocusRow();
      elev3d.targetX = 0; elev3d.targetY = (0.88 - maxR) * elev3d.UNIT_H * 0.5;
      elev3d.theta = 0.28; elev3d.phi = 0.14; elev3d.radius = Math.max(24.5, (0.88 + maxR) * 5.2);
      refreshElev3DModalButtons();
    };
    hud.appendChild(panoBtn);

    if (elev3d.elevRig) {
      for (let r = elev3d.elevRig.minRow; r <= elev3d.elevRig.maxRow; r++) {
        const btn = document.createElement('button');
        btn.className = 'e3d-btn';
        btn.textContent = `电梯 ${r === 0 ? 'G' : `B${r}`}`;
        btn.onclick = () => {
          sfx.click();
          state.elevatorTargetRow = r;
          elev3d.modalDoorOpen = true;
        };
        hud.appendChild(btn);
      }
      const doorBtn = document.createElement('button');
      doorBtn.className = 'e3d-btn';
      doorBtn.textContent = '开关门';
      doorBtn.onclick = () => { sfx.click(); elev3d.modalDoorOpen = !elev3d.modalDoorOpen; };
      hud.appendChild(doorBtn);
    }

    const glbBtn = document.createElement('button');
    glbBtn.className = 'e3d-btn';
    glbBtn.innerHTML = `${vt.icon('cube')} ${elev3d.customGLBName ? elev3d.customGLBName : '导入GLB'}`;
    glbBtn.onclick = () => { sfx.click(); triggerGLBFilePicker(); };
    hud.appendChild(glbBtn);

    const resetBtn = document.createElement('button');
    resetBtn.className = 'e3d-btn';
    resetBtn.innerHTML = `${vt.icon('target')} 回正`;
    resetBtn.onclick = () => {
      elev3d.theta = 0.28; elev3d.phi = 0.14;
      elev3d.radius = elev3d.modalFocusRoomId ? 8.2 : 23.5;
    };
    hud.appendChild(resetBtn);
  }

  function openElev3DModal(focusRoomId = null) {
    if (!elev3dReady()) {
      toast('当前环境不支持 WebGL 3D', 'warn');
      return;
    }
    closeAllMainModals('elev3dModal');
    if (observerMode) setObserverMode(false);
    if (fpsState.open) closeFPSMode();
    syncVault3DRooms();
    const modal = document.getElementById('elev3dModal');
    const vp = _elev3dViewportEl || (_elev3dViewportEl = document.getElementById('elev3dViewport'));
    elev3d.modalOpen = true;
    setHudViewMode('inspector_3d');
    elev3d.modalFocusRoomId = focusRoomId;

    if (focusRoomId) {
      const rm = state.rooms.find(r => r.id === focusRoomId);
      if (rm) {
        elev3d.targetX = (rm.col + rm.width * 0.5 - COLS * 0.5) * elev3d.UNIT_W * (elev3d.roomsGroup.scale.x || 1);
        elev3d.targetY = roomCellBounds3D(rm.row).yMid;
        elev3d.radius = Math.max(7.2, rm.width * 4.2);
      }
    } else {
      const maxR = getBuiltFocusRow();
      elev3d.targetX = 0; elev3d.targetY = (0.88 - maxR) * elev3d.UNIT_H * 0.5;
      elev3d.radius = Math.max(24.5, (0.88 + maxR) * 5.2);
    }
    elev3d.theta = 0.28; elev3d.phi = 0.14;

    modal.classList.add('show');
    vp.appendChild(elev3d.renderer.domElement);
    elev3d.renderer.domElement.style.width = '100%';
    elev3d.renderer.domElement.style.height = '100%';
    elev3d.renderer.domElement.style.display = 'block';
    const w = Math.max(240, Math.round(vp.clientWidth || 480));
    const h = Math.max(180, Math.round(vp.clientHeight || 320));
    elev3d.modalW = w; elev3d.modalH = h;
    elev3d.renderer.setSize(w, h, false);
    elev3d.modalCam.aspect = w / h;
    elev3d.modalCam.updateProjectionMatrix();
    elev3d.inlineW = 0; elev3d.inlineH = 0;
    requestShadowUpdate(true);
    refreshElev3DModalButtons();
  }

  function closeElev3DModal() {
    const modal = document.getElementById('elev3dModal');
    elev3d.modalOpen = false;
    state.elevatorTargetRow = null;
    modal.classList.remove('show');
    setHudViewMode(observerMode ? 'observer' : 'management');
    if (elev3d.renderer && elev3d.renderer.domElement.parentNode) {
      elev3d.renderer.domElement.parentNode.removeChild(elev3d.renderer.domElement);
    }
    const inlineHost = _inlineHostEl || (_inlineHostEl = document.getElementById('inline3dLayer'));
    if (elev3d.renderer && inlineHost) {
      elev3d.renderer.domElement.style.width = '100%';
      elev3d.renderer.domElement.style.height = '100%';
      elev3d.renderer.domElement.style.display = 'block';
      inlineHost.appendChild(elev3d.renderer.domElement);
    }
    elev3d.modalW = 0; elev3d.modalH = 0;
    elev3d.inlineW = 0; elev3d.inlineH = 0;
    requestShadowUpdate(true);
  }

  function renderElev3DModalFrame() {
    if (!elev3dReady() || !elev3d.modalOpen) return;
    const nowMs = performance.now();
    syncVault3DDwellers(null);
    const vp = _elev3dViewportEl || (_elev3dViewportEl = document.getElementById('elev3dViewport'));
    const rw = Math.round(vp.clientWidth || 0);
    const rh = Math.round(vp.clientHeight || 0);
    if (rw > 10 && rh > 10 && (elev3d.modalW !== rw || elev3d.modalH !== rh)) {
      elev3d.modalW = rw; elev3d.modalH = rh;
      elev3d.renderer.setSize(rw, rh, false);
      elev3d.modalCam.aspect = rw / rh;
      elev3d.modalCam.updateProjectionMatrix();
    }
    stepElev3DRig(nowMs, null);
    updateInteriorLightPool(elev3d.targetX, elev3d.targetY, 0, false);
    stepShadowRefresh(nowMs);
    const x = elev3d.targetX + elev3d.radius * Math.sin(elev3d.theta) * Math.cos(elev3d.phi);
    const y = elev3d.targetY + elev3d.radius * Math.sin(elev3d.phi);
    const z = elev3d.radius * Math.cos(elev3d.theta) * Math.cos(elev3d.phi);
    elev3d.modalCam.position.set(x, y, z);
    elev3d.modalCam.lookAt(elev3d.targetX, elev3d.targetY, 0);
    elev3d.renderer.render(elev3d.scene, elev3d.modalCam);
  }

  function syncElev3DModalControls() {
    const vp = document.getElementById('elev3dViewport');
    const closeBtn = document.getElementById('elev3dCloseBtn');
    const jumpFpsBtn = document.getElementById('elev3dJumpFps');
    const modal = document.getElementById('elev3dModal');
    if (closeBtn) closeBtn.onclick = closeElev3DModal;
    if (jumpFpsBtn) {
      jumpFpsBtn.onclick = () => {
        sfx.click();
        const rid = elev3d.modalFocusRoomId || selectedRoomId || null;
        closeElev3DModal();
        openFPSMode(rid);
      };
    }
    if (modal) modal.addEventListener('click', e => { if (e.target === modal) closeElev3DModal(); });
    if (!vp) return;

    const ptrs = new Map();
    let lastPinch = 0;
    vp.addEventListener('pointerdown', e => {
      try { vp.setPointerCapture(e.pointerId); } catch (err) {}
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (ptrs.size === 2) {
        const ps = [...ptrs.values()];
        lastPinch = Math.hypot(ps[1].x - ps[0].x, ps[1].y - ps[0].y);
      }
    });
    vp.addEventListener('pointermove', e => {
      if (!ptrs.has(e.pointerId)) return;
      const prev = ptrs.get(e.pointerId);
      const cur = { x: e.clientX, y: e.clientY };
      ptrs.set(e.pointerId, cur);
      if (ptrs.size === 1) {
        elev3d.theta -= (cur.x - prev.x) * 0.009;
        elev3d.phi = clamp(elev3d.phi + (cur.y - prev.y) * 0.008, -0.65, 0.85);
      } else if (ptrs.size === 2) {
        const ps = [...ptrs.values()];
        const d = Math.hypot(ps[1].x - ps[0].x, ps[1].y - ps[0].y);
        if (lastPinch > 8) elev3d.radius = clamp(elev3d.radius * (lastPinch / d), 4.5, 34);
        lastPinch = d;
      }
    });
    const endP = e => { ptrs.delete(e.pointerId); if (ptrs.size < 2) lastPinch = 0; };
    vp.addEventListener('pointerup', endP);
    vp.addEventListener('pointercancel', endP);
    vp.addEventListener('wheel', e => {
      e.preventDefault();
      elev3d.radius = clamp(elev3d.radius + e.deltaY * 0.012, 4.5, 34);
    }, { passive: false });
  }

  function drawElevatorCab() {
    if (elev3dReady()) {
      if (elev3d.modalOpen) renderElev3DModalFrame();
      return;
    }
    const shaftRooms = state.rooms.filter(r => r.type === 'elevator');
    if (!shaftRooms.length) return;
    const col = shaftRooms[0].col;
    const minRow = Math.min(...shaftRooms.map(r => r.row));
    const maxRow = Math.max(...shaftRooms.map(r => r.row));
    const shaftTopY = minRow === 0 ? layout.groundY - layout.cellH * 0.88 : layout.groundY + (minRow - 1) * layout.cellH;
    const shaftBotY = layout.groundY + maxRow * layout.cellH;

    const vpx = layout.canvasW * 0.5 + cam.x;
    const vpy = layout.canvasH * 0.45 + cam.y;
    const lerp = (a, b, t) => a + (b - a) * t;

    const fx = layout.x0 + col * layout.cellW + layout.cellW * 0.14;
    const fw = layout.cellW * 0.72;
    const fy = layout.groundY + (state.elevatorY - 1) * layout.cellH + 6;
    const fh = layout.cellH - 16;

    // 3D recessed cab interior corners projected toward vanishing point
    const innerD = 0.18;
    const bx1 = lerp(fx + 3, vpx, innerD), by1 = lerp(fy + 5, vpy, innerD);
    const bx2 = lerp(fx + fw - 3, vpx, innerD), by2 = lerp(fy + fh - 4, vpy, innerD);
    const cx = fx + fw * 0.5;
    const backCx = (bx1 + bx2) * 0.5;

    ctx.save();

    // Taut steel hoist cables connecting roof pulley to top of shaft
    const roofTopX = lerp(cx, vpx, 0.09);
    ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(roofTopX - 4, shaftTopY); ctx.lineTo(roofTopX - 4, fy - 5);
    ctx.moveTo(roofTopX + 4, shaftTopY); ctx.lineTo(roofTopX + 4, fy - 5);
    ctx.stroke();

    // Moving counterweight inside rear left of shaft
    const tNorm = clamp((state.elevatorY - minRow) / Math.max(1, maxRow - minRow), 0, 1);
    const cwY = shaftTopY + 14 + (1 - tNorm) * Math.max(10, shaftBotY - shaftTopY - 40);
    const cwX = lerp(fx + 2, vpx, 0.18);
    ctx.fillStyle = '#334155'; ctx.fillRect(cwX, cwY, 6, 22);
    ctx.fillStyle = '#64748b'; ctx.fillRect(cwX + 1, cwY + 2, 2, 18);

    // Roof pulley wheel bracket
    ctx.fillStyle = '#475569'; ctx.fillRect(roofTopX - 10, fy - 6, 20, 6);
    ctx.fillStyle = '#facc15'; ctx.beginPath(); ctx.arc(roofTopX, fy - 3, 2.2, 0, Math.PI * 2); ctx.fill();

    // Cab shadow on shaft behind it
    ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(fx + 2, fy + 3, fw, fh);

    // Outer 3D cab shell back wall (warm lit interior)
    const intG = ctx.createLinearGradient(0, by1, 0, by2);
    intG.addColorStop(0, '#fef3c7'); intG.addColorStop(0.35, '#9b7f48'); intG.addColorStop(1, '#292524');
    ctx.fillStyle = intG;
    ctx.beginPath(); ctx.moveTo(bx1, by1); ctx.lineTo(bx2, by1); ctx.lineTo(bx2, by2); ctx.lineTo(bx1, by2); ctx.closePath(); ctx.fill();

    // Cab 3D left & right interior side walls
    ctx.fillStyle = '#5c4d32';
    ctx.beginPath(); ctx.moveTo(fx + 3, fy + 5); ctx.lineTo(bx1, by1); ctx.lineTo(bx1, by2); ctx.lineTo(fx + 3, fy + fh - 4); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#433824';
    ctx.beginPath(); ctx.moveTo(fx + fw - 3, fy + 5); ctx.lineTo(bx2, by1); ctx.lineTo(bx2, by2); ctx.lineTo(fx + fw - 3, fy + fh - 4); ctx.closePath(); ctx.fill();

    // Cab 3D ceiling & glowing fluorescent bar
    ctx.fillStyle = '#fde68a';
    ctx.beginPath(); ctx.moveTo(fx + 3, fy + 5); ctx.lineTo(fx + fw - 3, fy + 5); ctx.lineTo(bx2, by1); ctx.lineTo(bx1, by1); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fef9c3';
    ctx.fillRect(backCx - (bx2 - bx1) * 0.25, by1, (bx2 - bx1) * 0.5, 3);

    // Cab 3D floor plane
    ctx.fillStyle = '#1e293b';
    ctx.beginPath(); ctx.moveTo(bx1, by2); ctx.lineTo(bx2, by2); ctx.lineTo(fx + fw - 3, fy + fh - 4); ctx.lineTo(fx + 3, fy + fh - 4); ctx.closePath(); ctx.fill();

    // Interior stainless steel handrail along back wall
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(bx1 + 3, lerp(by1, by2, 0.58), bx2 - bx1 - 6, 2);

    // Sliding twin brushed-steel front doors (parting softly)
    const doorGap = 2 + Math.max(0, Math.sin(globalT * 1.4)) * 3;
    const doorW = (fw - 8) * 0.5 - doorGap;
    ctx.fillStyle = 'rgba(51, 65, 85, 0.62)';
    ctx.fillRect(fx + 4, fy + 7, doorW, fh - 11);
    ctx.fillRect(fx + fw - 4 - doorW, fy + 7, doorW, fh - 11);
    ctx.strokeStyle = 'rgba(226,232,240,0.3)'; ctx.lineWidth = 1;
    ctx.strokeRect(fx + 4, fy + 7, doorW, fh - 11);
    ctx.strokeRect(fx + fw - 4 - doorW, fy + 7, doorW, fh - 11);

    // Small glowing observation windows on each door
    const winW = Math.max(4, doorW - 10);
    ctx.fillStyle = 'rgba(254, 243, 199, 0.28)';
    ctx.fillRect(fx + 8, fy + 13, winW, 11);
    ctx.fillRect(fx + fw - 8 - winW, fy + 13, winW, 11);

    // Heavy outer steel frame & glowing floor-indicator lintel
    ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 2.6;
    ctx.strokeRect(fx + 1, fy + 1, fw - 2, fh - 2);
    ctx.fillStyle = '#0f172a'; ctx.fillRect(fx, fy, fw, 6);
    ctx.fillStyle = '#facc15';
    const dotX = fx + 6 + (Math.round(clamp(state.elevatorY, 0, maxRow)) / Math.max(1, maxRow)) * (fw - 14);
    ctx.fillRect(dotX, fy + 2, 4.5, 2.2);

    ctx.restore();
  }

  // Pre-render the exact high-detail Codex SVG ONCE into an offscreen cached Image for 100% visual match & max FPS!
  let ellenSpriteImg = null;
  let ellenSpriteReady = false;
  function getEllenSprite() {
    if (ellenSpriteImg) return ellenSpriteReady ? ellenSpriteImg : null;
    try {
      let rawSvg = renderEllenFullBodySVG({});
      rawSvg = rawSvg
        .replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="224" height="276" ')
        .replace('width="100%" height="100%"', '');
      const img = new Image();
      img.onload = () => { ellenSpriteReady = true; };
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(rawSvg);
      ellenSpriteImg = img;
    } catch (err) {
      ellenSpriteImg = null;
    }
    return ellenSpriteReady ? ellenSpriteImg : null;
  }

  function drawSleepZzzVector(ctx, x, y, t, seed = 0) {
    const period = 2.4;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let i = 0; i < 3; i++) {
      const p = (((t + (seed * 0.37) + i * (period / 3)) % period) + period) % period / period;
      const alpha = p < 0.18 ? (p / 0.18) : (p > 0.72 ? Math.max(0, (1 - p) / 0.28) : 1);
      if (alpha <= 0.02) continue;
      const dx = p * 11 + i * 2.5;
      const dy = -p * 18 - i * 1.5;
      const sz = 4.2 + p * 3.4;
      const cx = x + dx;
      const cy = y + dy;
      const hw = sz * 0.5;
      const hh = sz * 0.55;
      ctx.globalAlpha = alpha * 0.92;
      ctx.beginPath();
      ctx.moveTo(cx - hw, cy - hh);
      ctx.lineTo(cx + hw, cy - hh);
      ctx.lineTo(cx - hw, cy + hh);
      ctx.lineTo(cx + hw, cy + hh);
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.75)';
      ctx.lineWidth = 3.2;
      ctx.stroke();
      ctx.strokeStyle = '#93c5fd';
      ctx.lineWidth = 1.65;
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawDwellerDownedLabel(ctx, x, y) {
    ctx.save();
    ctx.fillStyle = '#ef4444';
    ctx.font = 'bold 10.5px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('昏迷', x, y);
    ctx.restore();
  }

  function wrapSpeechBubbleLines(text, maxUnits = 14) {
    const raw = String(text || '').trim();
    if (!raw) return [];
    const lines = [];
    let cur = '';
    let units = 0;
    for (const ch of raw) {
      const w = ch.charCodeAt(0) > 255 ? 1 : 0.56;
      if (units + w > maxUnits && cur.length > 0) {
        if (lines.length >= 1) {
          lines.push(cur.slice(0, Math.max(1, cur.length - 1)) + '…');
          return lines;
        }
        lines.push(cur);
        cur = ch;
        units = w;
      } else {
        cur += ch;
        units += w;
      }
    }
    if (cur) lines.push(cur);
    return lines;
  }

  function drawSpeechBubbleVaultTec(ctx, x, bottomY, text, opts = {}) {
    const lines = wrapSpeechBubbleLines(text, 14);
    if (!lines.length) return;
    const elapsed = opts.elapsed ?? 0.25;
    const remain = opts.remain ?? 1.0;
    const inP = clamp(elapsed / 0.2, 0, 1);
    const outP = clamp(remain / 0.3, 0, 1);
    const alpha = Math.min(inP, outP);
    if (alpha <= 0.02) return;

    const easeIn = 1 - Math.pow(1 - inP, 3);
    const scale = 0.86 + 0.14 * easeIn;
    const rise = (1 - easeIn) * 5;
    const isLegend = !!opts.legend;
    const accentCol = opts.accentColor || (isLegend ? '#60a5fa' : '#fcd34d');

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = 'bold 10.5px "PingFang SC", "Microsoft YaHei", sans-serif';
    let maxTw = 0;
    for (const ln of lines) {
      const w = ctx.measureText(ln).width;
      if (w > maxTw) maxTw = w;
    }
    const padX = 8;
    const padY = 5;
    const lineH = 13;
    const bw = Math.max(36, Math.ceil(maxTw + padX * 2));
    const bh = padY * 2 + lines.length * lineH - 2;
    const ptrH = 5;
    const ptrHalf = 4.5;
    const anchorY = bottomY + rise;

    ctx.translate(x, anchorY);
    ctx.scale(scale, scale);

    const bx = -bw * 0.5;
    const by = -ptrH - bh;
    const r = 6;

    // Bubble body + bottom pointer triangle
    ctx.beginPath();
    ctx.moveTo(bx + r, by);
    ctx.lineTo(bx + bw - r, by);
    ctx.quadraticCurveTo(bx + bw, by, bx + bw, by + r);
    ctx.lineTo(bx + bw, by + bh - r);
    ctx.quadraticCurveTo(bx + bw, by + bh, bx + bw - r, by + bh);
    ctx.lineTo(ptrHalf, by + bh);
    ctx.lineTo(0, 0);
    ctx.lineTo(-ptrHalf, by + bh);
    ctx.lineTo(bx + r, by + bh);
    ctx.quadraticCurveTo(bx, by + bh, bx, by + bh - r);
    ctx.lineTo(bx, by + r);
    ctx.quadraticCurveTo(bx, by, bx + r, by);
    ctx.closePath();

    ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = 2;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.90)';
    ctx.fill();

    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.lineWidth = 1;
    ctx.strokeStyle = isLegend ? 'rgba(96, 165, 250, 0.65)' : 'rgba(252, 211, 77, 0.55)';
    ctx.stroke();

    // Top highlight accent strip
    ctx.beginPath();
    ctx.moveTo(bx + r, by + 0.75);
    ctx.lineTo(bx + bw - r, by + 0.75);
    ctx.strokeStyle = accentCol;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Crisp terminal text
    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (let i = 0; i < lines.length; i++) {
      ctx.fillText(lines[i], 0, by + padY + i * lineH);
    }
    ctx.restore();
  }

  function drawDwellerBadgesOnly(d, x, y, highlight = false) {
    ctx.save();
    const bob = d.isMoving ? Math.abs(Math.sin(d.walkPhase)) * 2 : 0;
    const py = y - bob;
    const dh = getDwellerVisualHeight() * getDwellerHeightScale(d);
    const headTop = py - dh;
    if (highlight) {
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.ellipse(x, y + 1, 14, 4.5, 0, 0, Math.PI * 2); ctx.stroke();
    }
    if (d.downed) {
      drawDwellerDownedLabel(ctx, x, headTop - 10);
    } else if (d.hp < 95 || d.rad > 2) {
      const bw = 24;
      ctx.fillStyle = '#1f2937'; ctx.fillRect(x - bw*0.5, headTop - 10, bw, 4);
      ctx.fillStyle = '#4ade80'; ctx.fillRect(x - bw*0.5, headTop - 10, bw * clamp(d.hp / d.maxHp, 0, 1), 4);
      if (d.rad > 0) {
        ctx.fillStyle = '#ef4444';
        const rw = bw * clamp(d.rad / 100, 0, 0.7);
        ctx.fillRect(x + bw*0.5 - rw, headTop - 10, rw, 4);
      }
    }
    if (d.sleeping && !(d.sayTimer > 0 && d.say)) {
      drawSleepZzzVector(ctx, x + 7, headTop - 8, globalT, d.id || 0);
    }
    if (d.sayTimer > 0 && d.say) {
      drawSpeechBubbleVaultTec(ctx, x, headTop - 7, d.say, { legend: !!d.legend, elapsed: d._sayElapsed, remain: d.sayTimer });
    }
    ctx.restore();
  }

    function drawEllenDweller(d, x, y, highlight = false) {
    ctx.save();
    const bob = d.isMoving ? Math.abs(Math.sin(d.walkPhase)) * 2.1 : 0;
    const breath = Math.sin(globalT * 2.8 + (d.id || 0)) * 0.012;
    const py = y - bob;

    // Ground contact shadow
    ctx.fillStyle = highlight ? 'rgba(239,68,68,0.48)' : 'rgba(0,0,0,0.45)';
    const es = getDwellerVisualHeight() / 51.7;
    ctx.beginPath(); ctx.ellipse(x, y + 1, 13.5 * es, 4 * es, 0, 0, Math.PI * 2); ctx.fill();

    const sprite = getEllenSprite();
    if (sprite) {
      ctx.save();
      ctx.translate(x, py + 1.5);
      // Subtle tilt while walking + idle breathing squash/stretch
      const tilt = d.isMoving ? Math.sin(d.walkPhase) * 0.05 : 0;
      ctx.rotate(tilt);
      ctx.scale(1 - breath * 0.4, 1 + breath);
      // Flip horizontally if facing left (when available)
      if (d.dir && d.dir < 0) ctx.scale(-1, 1);
      // Unified 1.75m adult height relative to current cellH (feet anchored at y)
      const sh = getDwellerVisualHeight() * getDwellerHeightScale(d);
      const sw = sh * (42 / 51.7);
      ctx.drawImage(sprite, -sw * 0.5, -sh + 1.5, sw, sh);
      ctx.restore();
    } else {
      const ph = getDwellerVisualHeight();
      ctx.fillStyle = '#1f1c24';
      ctx.fillRect(x - 6, py - ph * 0.72, 12, ph * 0.72);
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(x - 5, py - ph * 0.78, 10, 3);
    }

    const headTop = py - getDwellerVisualHeight() * getDwellerHeightScale(d);
    if (d.downed) {
      drawDwellerDownedLabel(ctx, x, headTop - 10);
    } else if (d.hp < 95 || d.rad > 2) {
      const bw = 24;
      ctx.fillStyle = '#1f2937'; ctx.fillRect(x - bw * 0.5, headTop - 9, bw, 3.8);
      ctx.fillStyle = '#4ade80'; ctx.fillRect(x - bw * 0.5, headTop - 9, bw * clamp(d.hp / d.maxHp, 0, 1), 3.8);
    }
    if (d.sleeping && !(d.sayTimer > 0 && d.say)) {
      drawSleepZzzVector(ctx, x + 7, headTop - 8, globalT, d.id || 0);
    }
    if (d.sayTimer > 0 && d.say) {
      drawSpeechBubbleVaultTec(ctx, x, headTop - 7, d.say, { legend: true, accentColor: '#facc15', elapsed: d._sayElapsed, remain: d.sayTimer });
    }
    ctx.restore();
  }

  function drawDweller(d, x, y, highlight = false) {
    if (d && (d.uniqueLook === 'dark_seele' || d.name === '黑希儿' || d.uniqueLook === 'seele' || d.name === '希儿')) { drawSeeleDweller(d, x, y, highlight); return; }
    if (d && (d.uniqueLook === 'ellen' || d.name === '艾莲')) { drawEllenDweller(d, x, y, highlight); return; }
    ctx.save();
    const bob = d.isMoving ? Math.abs(Math.sin(d.walkPhase)) * 2 : 0;
    const py = y - bob;
    const outfit = getOutfit(d.outfit);
    const dh = getDwellerVisualHeight() * getDwellerHeightScale(d);
    const s = dh / 34.0; // Base cartoon sprite is 34px tall (feet at 0, hair top at -34)

    // Contact shadow on floor (scaled proportionally with feet)
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath(); ctx.ellipse(x, y + 1, 9 * s, 3 * s, 0, 0, Math.PI * 2); ctx.fill();

    if (highlight) {
      ctx.fillStyle = 'rgba(250,204,21,0.28)';
      ctx.beginPath(); ctx.arc(x, py - dh * 0.5, Math.max(18, dh * 0.56), 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#facc15'; ctx.lineWidth = 2.2; ctx.stroke();
    }

    // Scale ONLY the character body around the exact floor anchor (x, py); keep UI badges unscaled!
    ctx.save();
    ctx.translate(x, py);
    ctx.scale(s * 0.84, s); // keep big-head chibi silhouette trim so it matches Ellen & preserves room visibility

    // Legs
    ctx.fillStyle = '#172554';
    ctx.fillRect(-5.5, -6, 4.2, 6);
    ctx.fillRect(1.3, -6, 4.2, 6);

    // Shaded torso / jumpsuit
    ctx.fillStyle = outfit.color;
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(-7, -19, 14, 14, 3) : ctx.rect(-7, -19, 14, 14);
    ctx.fill();
    ctx.fillStyle = outfit.stripe;
    ctx.fillRect(-1.5, -19, 3, 14);
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(3.5, -19, 3.5, 14);

    // Arms + weapon silhouette
    if (d.weapon && d.weapon !== 'fist') {
      ctx.fillStyle = d.weapon === 'laser' ? '#38bdf8' : d.weapon === 'plasma' ? '#4ade80' : '#94a3b8';
      ctx.fillRect(5, -13, 11, 3.5);
      ctx.fillStyle = '#1e293b'; ctx.fillRect(5, -11, 3, 3);
    }

    // Head with soft highlight
    ctx.fillStyle = d.skin;
    ctx.beginPath(); ctx.arc(0, -25, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.beginPath(); ctx.arc(-2, -27, 2.5, 0, Math.PI * 2); ctx.fill();

    // Hair
    ctx.fillStyle = d.hair;
    ctx.beginPath(); ctx.arc(0, -27, 7.2, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();

    // Expressive eyes
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(-3, -25.5, 1.8, 2);
    ctx.fillRect(1.2, -25.5, 1.8, 2);
    ctx.restore();

    // Equipped Pet walking beside owner (readable scale)
    if (d.pet && d.pet !== 'none') {
      const pet = getPet(d.pet);
      const px = x - 14 * s + (d.isMoving ? Math.sin(d.walkPhase * 1.2) * 1.5 : 0);
      const ppy = y - (d.isMoving ? Math.abs(Math.sin(d.walkPhase * 1.5)) * 1.5 : 0);
      ctx.font = '13px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(pet.icon, px, ppy);
    }

    const headTop = py - dh;
    if (d.downed) {
      drawDwellerDownedLabel(ctx, x, headTop - 10);
    } else if (d.hp < 95 || d.rad > 2) {
      const bw = 24;
      ctx.fillStyle = '#1f2937'; ctx.fillRect(x - bw*0.5, headTop - 9, bw, 4);
      ctx.fillStyle = '#4ade80'; ctx.fillRect(x - bw*0.5, headTop - 9, bw * clamp(d.hp / d.maxHp, 0, 1), 4);
      if (d.rad > 0) {
        ctx.fillStyle = '#ef4444';
        const rw = bw * clamp(d.rad / 100, 0, 0.7);
        ctx.fillRect(x + bw*0.5 - rw, headTop - 9, rw, 4);
      }
    }
    if (d.sleeping && !(d.sayTimer > 0 && d.say)) {
      drawSleepZzzVector(ctx, x + 7, headTop - 8, globalT, d.id || 0);
    }

    if (d.sayTimer > 0 && d.say) {
      drawSpeechBubbleVaultTec(ctx, x, headTop - 7, d.say, { legend: !!d.legend, elapsed: d._sayElapsed, remain: d.sayTimer });
    } else if (d.status === 'door') {
      ctx.fillStyle = '#facc15'; ctx.font = 'bold 10.5px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(d.legend ? '传说幸存者' : '新幸存者!', x, headTop - 7);
    }
    ctx.restore();
  }

  function drawRoomOverlay3D(room) {
    const { x0, groundY, cellW, cellH } = layout;
    const x = x0 + room.col * cellW;
    const y = room.row === 0 ? groundY - cellH * 0.88 : groundY + (room.row - 1) * cellH;
    const w = room.width * cellW;
    const h = room.row === 0 ? cellH * 0.88 : cellH;
    const isSel = selectedRoomId === room.id;

    ctx.save();
    // Subtle outer bulkhead border & selected highlight
    if (isSel) {
      ctx.strokeStyle = '#facc15'; ctx.lineWidth = 2.5;
      ctx.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3);
    } else if (room.incident) {
      ctx.strokeStyle = `rgba(239,68,68,${0.55 + Math.sin(globalT * 10) * 0.4})`;
      ctx.lineWidth = 2.5;
      ctx.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3);
    } else {
      ctx.strokeStyle = 'rgba(148,163,184,0.16)'; ctx.lineWidth = 1;
      ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    }

    // Small illuminated floor label on elevator
    if (room.type === 'elevator') {
      const cabNear = Math.abs(state.elevatorY - room.row) < 0.4;
      ctx.fillStyle = 'rgba(11,16,14,0.88)';
      ctx.fillRect(x + w * 0.5 - 12, y + 3, 24, 11.5);
      ctx.strokeStyle = cabNear ? '#4ade80' : '#64748b'; ctx.lineWidth = 1;
      ctx.strokeRect(x + w * 0.5 - 12, y + 3, 24, 11.5);
      ctx.fillStyle = cabNear ? '#4ade80' : '#facc15';
      ctx.font = 'bold 8.5px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(room.row === 0 ? 'G' : `B${room.row}`, x + w * 0.5, y + 11.8);
    }

    // Level badge removed per PRD v5 (level scaling remains intact underneath)

    // Progress bar for production rooms
    const cfg = ROOM_TYPES[room.type];
    if (cfg && cfg.produces && !isStreamRoomType(room.type) && !room.ready && room.progress > 0) {
      const bw = w - 16;
      ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(x + 8, y + h - 9, bw, 4);
      ctx.fillStyle = cfg.color || '#4ade80'; ctx.fillRect(x + 8, y + h - 9, bw * clamp(room.progress / cfg.baseTime, 0, 1), 4);
    }
    if (room.damaged && !room.incident) {
      const dmgPct = clamp((room.hp ?? 100) / Math.max(1, room.maxHp || 100), 0, 1);
      const pulse = 0.65 + Math.sin(globalT * 6.5) * 0.35;
      ctx.fillStyle = 'rgba(15,23,42,0.85)'; ctx.fillRect(x + 8, y + h - 14, w - 16, 4.5);
      ctx.fillStyle = '#f59e0b'; ctx.fillRect(x + 8, y + h - 14, (w - 16) * dmgPct, 4.5);
      ctx.fillStyle = `rgba(120,53,15,${pulse.toFixed(2)})`; ctx.fillRect(x + 5, y + 4, 62, 14);
      ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 1.2; ctx.strokeRect(x + 5, y + 4, 62, 14);
      ctx.fillStyle = '#fef08a'; ctx.font = 'bold 8.5px monospace'; ctx.textAlign = 'center';
      ctx.fillText(`🔧受损${Math.round(dmgPct * 100)}%`, x + 36, y + 14);
    } else if (room.aged && !room.incident) {
      ctx.fillStyle = 'rgba(113,63,18,0.88)'; ctx.fillRect(x + 5, y + 4, 46, 13.5);
      ctx.strokeStyle = 'rgba(254,240,138,0.85)'; ctx.lineWidth = 1; ctx.strokeRect(x + 5, y + 4, 46, 13.5);
      ctx.fillStyle = '#fef08a'; ctx.font = 'bold 8.5px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('⚙老化', x + 28, y + 13.5);
    }
    const _ovTrash = Math.max(0, Math.min(3, Math.floor(room.trashCount || 0)));
    if (_ovTrash > 0 && !room.incident) {
      const tx0 = x + 6;
      const ty0 = y + h - 19;
      ctx.fillStyle = 'rgba(15,23,42,0.78)'; ctx.fillRect(tx0, ty0, 32, 13);
      ctx.strokeStyle = _ovTrash >= 2 ? 'rgba(248,113,113,0.75)' : 'rgba(148,163,184,0.55)';
      ctx.lineWidth = 1; ctx.strokeRect(tx0, ty0, 32, 13);
      ctx.fillStyle = _ovTrash >= 2 ? '#fca5a5' : '#e2e8f0';
      ctx.font = 'bold 8px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(`🗑×${_ovTrash}`, tx0 + 16, ty0 + 9.5);
    }

    // Live overlay: only actionable power alerts (manualOff / shed) and collect-ready bubbles
    const pStatus = getRoomPowerStatusNow(room);
    if (isStreamRoomType(room.type) && !room.incident) {
      const ph = getRoomProdPerHourLive(room);
      let tag = '';
      let tagCol = cfg.color;
      if (pStatus === 'manualOff') { tag = '已拉闸'; tagCol = '#f87171'; }
      else if (pStatus === 'shed') { tag = '限电断'; tagCol = '#f87171'; }
      else if (pStatus === 'on' && ph > 0.05) { tag = `+${ph.toFixed(1)}/h`; tagCol = cfg.color; }
      if (tag) {
        ctx.fillStyle = 'rgba(15,23,42,0.84)';
        ctx.fillRect(x + w - 58, y + 4, 54, 14);
        ctx.strokeStyle = tagCol; ctx.lineWidth = 1; ctx.strokeRect(x + w - 58, y + 4, 54, 14);
        ctx.fillStyle = tagCol; ctx.font = 'bold 9px monospace'; ctx.textAlign = 'center';
        ctx.fillText(tag, x + w - 31, y + 14);
      }
    } else if (room.type === 'door') {
      if (room.incident && pStatus === 'on') {
        const dCtx = getRoomPowerContextNow(room);
        const dDrain = coreRules.getRoomPowerDrainPerHour(room, 0, dCtx);
        ctx.fillStyle = 'rgba(15,23,42,0.84)';
        ctx.fillRect(x + w - 56, y + 4, 52, 13);
        ctx.strokeStyle = '#f87171'; ctx.lineWidth = 1; ctx.strokeRect(x + w - 56, y + 4, 52, 13);
        ctx.fillStyle = '#f87171'; ctx.font = 'bold 8.5px monospace'; ctx.textAlign = 'center';
        ctx.fillText(`⚡↓${dDrain.toFixed(1)}/h`, x + w - 30, y + 13.5);
      }
    } else if (!isAutoBankRoomType(room.type) && room.ready) {
      const autoPct = clamp((room.readyElapsed || 0) / coreRules.MANUAL_AUTO_COLLECT_SEC, 0, 1);
      const isFinalPulse = (coreRules.MANUAL_AUTO_COLLECT_SEC - (room.readyElapsed || 0)) <= 1.5;
      const breathR = isFinalPulse ? (13 + Math.sin(globalT * 14) * 2.2) : 13;
      const bob = Math.sin(globalT * 6) * 3;
      const cx = x + w * 0.5, cy = y + h * 0.28 + bob;
      ctx.fillStyle = isFinalPulse ? 'rgba(56,189,248,0.95)' : 'rgba(250,204,21,0.95)';
      ctx.beginPath(); ctx.arc(cx, cy, breathR, 0, Math.PI * 2); ctx.fill();
      if (autoPct > 0.01) {
        ctx.beginPath();
        ctx.arc(cx, cy, breathR + 2.5, -Math.PI * 0.5, -Math.PI * 0.5 + autoPct * Math.PI * 2);
        ctx.lineWidth = 2.8;
        ctx.strokeStyle = isFinalPulse ? '#fef08a' : '#38bdf8';
        ctx.stroke();
      }
      ctx.fillStyle = '#111827'; ctx.font = '14px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(cfg.icon, cx, cy + 0.5);
      ctx.textBaseline = 'alphabetic';
    } else if (!room.incident && room.type !== 'door' && room.type !== 'elevator' && room.type !== 'power') {
      if (pStatus === 'manualOff' || pStatus === 'shed') {
        const tag = pStatus === 'manualOff' ? '已拉闸' : '限电断';
        ctx.fillStyle = 'rgba(15,23,42,0.80)';
        ctx.fillRect(x + w - 54, y + 4, 50, 13);
        ctx.strokeStyle = '#f87171'; ctx.lineWidth = 1; ctx.strokeRect(x + w - 54, y + 4, 50, 13);
        ctx.fillStyle = '#f87171'; ctx.font = 'bold 8.5px monospace'; ctx.textAlign = 'center';
        ctx.fillText(tag, x + w - 29, y + 13.5);
      } else if (room.type === 'farm') {
        const rawH = coreRules.getFarmRawFoodPerHour(room, state.dwellers);
        if (rawH > 0.05) {
          ctx.fillStyle = 'rgba(15,23,42,0.80)';
          ctx.fillRect(x + w - 58, y + 4, 54, 13);
          ctx.strokeStyle = '#4ade80'; ctx.lineWidth = 1; ctx.strokeRect(x + w - 58, y + 4, 54, 13);
          ctx.fillStyle = '#4ade80'; ctx.font = 'bold 8.5px monospace'; ctx.textAlign = 'center';
          ctx.fillText(`+${rawH.toFixed(1)}食材`, x + w - 31, y + 13.5);
        }
      }
    }
    if ((pStatus === 'manualOff' || pStatus === 'autoOff' || pStatus === 'shed') && room.type !== 'elevator' && room.type !== 'door' && room.type !== 'power') {
      ctx.fillStyle = pStatus === 'autoOff' ? 'rgba(15,23,42,0.34)' : 'rgba(15,23,42,0.52)';
      ctx.fillRect(x + 2, y + 2, w - 4, h - 4);
    }
    ctx.restore();
  }

  function render() {
    const { canvasW: w, canvasH: h } = layout;
    const use3D = typeof elev3dReady === 'function' && elev3dReady() && !elev3d.modalOpen && !fpsState.open;
    const sxShake = cameraShake > 0.2 ? rand(-cameraShake, cameraShake) : 0;
    const syShake = cameraShake > 0.2 ? rand(-cameraShake, cameraShake) : 0;
    const inlineHost = _inlineHostEl || (_inlineHostEl = document.getElementById('inline3dLayer'));
    if (inlineHost) {
      const nextTransform = (sxShake || syShake) ? `translate(${sxShake.toFixed(1)}px, ${syShake.toFixed(1)}px)` : '';
      if (_lastInlineShakeTransform !== nextTransform) {
        _lastInlineShakeTransform = nextTransform;
        inlineHost.style.transform = nextTransform;
      }
    }

    if (use3D && bgCtx) {
      // Draw sky + rock strata on bottom #bgCanvas behind native WebGL layer
      const prevCtx = ctx;
      ctx = bgCtx;
      try {
        ctx.save();
        ctx.fillStyle = '#0b0e0c';
        ctx.fillRect(0, 0, w, h);
        drawDistantSkyBackdrop(w, h);
        if (sxShake || syShake) ctx.translate(sxShake, syShake);
        ctx.translate(w * 0.5, h * 0.5);
        ctx.scale(cam.zoom, cam.zoom);
        ctx.translate(-w * 0.5 - cam.x, -h * 0.5 - cam.y);
        drawSkyAndGround(w, h);
        ctx.restore();
      } finally {
        ctx = prevCtx;
      }

      applySkyLighting?.(getCurrentSkyState());
      renderVault3DInline();

      // Clear top transparent 2D overlay canvas for HUD outlines, badges, dwellers & VFX
      ctx.clearRect(0, 0, w, h);
      ctx.save();
      if (sxShake || syShake) ctx.translate(sxShake, syShake);
      ctx.translate(w * 0.5, h * 0.5);
      ctx.scale(cam.zoom, cam.zoom);
      ctx.translate(-w * 0.5 - cam.x, -h * 0.5 - cam.y);
      for (const r of state.rooms) drawRoomOverlay3D(r);
      drawForecourtZonesOverlay(true);
      drawBuildModeHighlights();
    } else {
      if (bgCtx) bgCtx.clearRect(0, 0, w, h);
      ctx.save();
      ctx.fillStyle = '#0b0e0c';
      ctx.fillRect(0, 0, w, h);
      if (sxShake || syShake) ctx.translate(sxShake, syShake);
      ctx.translate(w * 0.5, h * 0.5);
      ctx.scale(cam.zoom, cam.zoom);
      ctx.translate(-w * 0.5 - cam.x, -h * 0.5 - cam.y);
      drawSkyAndGround(w, h);
      drawForecourtZonesOverlay(false);
      for (const r of state.rooms) drawRoom(r);
      drawHeli2DSilhouette();
    }
    drawHeatmapOverlay();
    drawElevatorCab();

    // Shockwaves
    for (const s of mergeShockwaves) {
      ctx.strokeStyle = `rgba(250,204,21,${1 - s.life / 0.45})`;
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.stroke();
    }

    // Bullet tracers
    for (const t of tracers) {
      ctx.globalAlpha = 1 - t.life / t.maxLife;
      ctx.strokeStyle = t.color; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(t.x1, t.y1); ctx.lineTo(t.x2, t.y2); ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // Surface explorers & newcomers synced with the expanded Vault Door + open forecourt plaza
    const wastePath = getWastelandWalkPath2D(state.rooms, layout);
    let wasteIdx = 0;
    let doorIdx = 0;
    for (let i = 0; i < state.dwellers.length; i++) {
      const d = state.dwellers[i];
      if (d.status === 'wasteland') {
        const wt = d.waste ? (d.waste.time || 0) : 0;
        let prog, facing;
        if (d.waste && d.waste.returning) {
          const rt = Math.max(0, d.waste.returnTime || 0);
          prog = clamp(rt / 6.0, 0, 1);
          facing = wastePath.returnDir;
        } else {
          prog = clamp(wt / 8.5, 0, 1);
          facing = wastePath.departDir;
          if (prog >= 1) { wasteIdx++; continue; }
        }
        const ex = wastePath.startX + (wastePath.endX - wastePath.startX) * prog;
        const alpha = prog < 0.62 ? 1 : clamp(1 - (prog - 0.62) / 0.38, 0, 1);
        d.dir = facing;
        d.walkPhase = globalT * 6.5 + wasteIdx * 1.7;
        ctx.save();
        ctx.globalAlpha = alpha;
        drawDweller(d, ex, layout.groundY - 4, false);
        ctx.restore();
        wasteIdx++;
      } else if (d.status === 'door') {
        const slot = getDoorVisitorSlot2D(state.rooms, layout, doorIdx);
        d.x = slot.x;
        d.y = slot.y;
        d.dir = slot.dir;
        drawDweller(d, d.x, d.y, false);
        doorIdx++;
      }
    }

    for (const d of state.dwellers) {
      if (d.status !== 'vault' || d.id === draggingDwellerId || !d.x) continue;
      const isEllen = (d.uniqueLook === 'ellen' || d.name === '艾莲');
      const isDarkSeele = (d.uniqueLook === 'dark_seele' || d.name === '黑希儿');
      const isSeele = !isDarkSeele && (d.uniqueLook === 'seele' || d.name === '希儿');
      if (isSeele || isDarkSeele) {
        drawSeeleDweller(d, d.x, d.y, d.id === selectedDwellerId);
      } else if (isEllen && !(elev3d.customGLBTemplate && elev3d.dwellerMeshes.has(d.id))) {
        drawEllenDweller(d, d.x, d.y, d.id === selectedDwellerId);
      } else if (elev3dReady() && elev3d.dwellersGroup) {
        drawDwellerBadgesOnly(d, d.x, d.y, d.id === selectedDwellerId);
        continue;
      } else {
        drawDweller(d, d.x, d.y, d.id === selectedDwellerId);
      }
    }
    if (draggingDwellerId) {
      const d = state.dwellers.find(x => x.id === draggingDwellerId);
      if (d) drawDweller(d, pointerX, pointerY + 12, true);
    }

    for (const p of particles) {
      ctx.globalAlpha = 1 - p.life / p.maxLife;
      ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'center';
    for (const f of floaters) {
      ctx.globalAlpha = 1 - f.life / f.maxLife;
      ctx.fillStyle = '#000'; ctx.fillText(f.text, f.x + 1, f.y + 1);
      ctx.fillStyle = f.color; ctx.fillText(f.text, f.x, f.y);
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }


  // ==================== UI ====================
  function renderQuests() {
    const list = document.getElementById('qmList');
    const summary = document.getElementById('qmSummary');
    const mini = document.getElementById('questMini');
    const arrow = document.getElementById('qmArrow');
    const quests = (state && state.quests) ? state.quests : [];
    const doneCount = quests.filter(q => q.done).length;
    if (summary) summary.textContent = doneCount > 0 ? `领奖(${doneCount})` : `目标(${quests.length})`;
    if (arrow) arrow.textContent = questCollapsed ? '▸' : '▾';
    if (mini) mini.classList.toggle('has-claimable', doneCount > 0);
    if (questCollapsed) { list.innerHTML = ''; return; }
    list.innerHTML = quests.map((q, idx) => {
      const pct = clamp(q.prog / q.target * 100, 0, 100);
      return `<div class="qm-item ${q.done ? 'done' : ''}" data-qidx="${idx}">
        <div style="display:flex;justify-content:space-between;gap:4px">
          <span style="display:inline-flex;align-items:center;gap:4px">${q.done ? `${vt.icon('check', 'ico-pip')} ` : ''}${q.text}</span>
          <span style="color:var(--amber);font-weight:700">${q.done ? '领奖' : `${q.prog}/${q.target}`}</span>
        </div>
        <div class="qm-bar"><div class="qm-fill" style="width:${pct}%"></div></div>
      </div>`;
    }).join('');
    list.querySelectorAll('.qm-item.done').forEach(el => {
      el.addEventListener('click', () => claimQuest(Number(el.dataset.qidx)));
    });
  }

  function getResourceBreakdown(kind) {
    const m = getMaxResources();
    const flows = getHardcoreHourlyFlows();
    const stored = kind === 'power' ? state.power : kind === 'food' ? state.food : state.water;
    const maxVal = m[kind];
    const prod = flows.prod[kind] || 0;
    const drain = flows.drain[kind] || 0;
    const net = prod - drain;
    const etaHours = (net < -0.05 && stored > 0) ? (stored / Math.abs(net)) : null;
    return {
      stored,
      maxVal,
      prod,
      drain,
      net,
      etaHours,
      hasPower: isPowerOnline(),
      drainPaused: flows.drainPaused,
      shedLevel: state.powerShedLevel || 0,
      waterFull: flows.waterFull,
      waterLow: flows.waterLow,
    };
  }

  const prevResSnap = { power: null, food: null, water: null, caps: null };
  function triggerDeltaFlash(elId, prevVal, nextVal, minStep = 1) {
    if (prevVal === null || prevVal === undefined) return nextVal;
    const diff = nextVal - prevVal;
    if (Math.abs(diff) < minStep) return prevVal;
    const el = document.getElementById(elId);
    if (el) {
      el.classList.remove('delta-up', 'delta-down');
      void el.offsetWidth;
      el.classList.add(diff > 0 ? 'delta-up' : 'delta-down');
    }
    return nextVal;
  }

  function renderResPopover(kind) {
    const pop = document.getElementById('resPopover');
    if (!pop || !kind || !state) return;
    pop.classList.toggle('is-materials', kind === 'materials');
    const rpCloseHtml = `<button type="button" class="insp-close rp-close" id="btnCloseResPopover" aria-label="关闭" title="关闭">×</button>`;
    const bindRpClose = () => {
      const bClose = document.getElementById('btnCloseResPopover');
      if (bClose) bClose.onclick = e => {
        e.stopPropagation();
        sfx.click();
        activeResPopover = null;
        pop.classList.remove('show', 'is-materials');
      };
    };

    if (kind === 'supplies') {
      const vaultDs = state.dwellers.filter(d => d.status === 'vault');
      const hurtList = vaultDs.filter(d => d.downed || d.hp < d.maxHp - 5);
      const radList = vaultDs.filter(d => (d.rad || 0) >= 2);
      pop.innerHTML = `
        <div class="rp-head"><span style="display:inline-flex;align-items:center;gap:5px">${vt.icon('medkit')} 医疗补给与急救</span><span class="rp-head-right"><span style="color:var(--muted)">全所 ${vaultDs.length} 人</span>${rpCloseHtml}</span></div>
        <div class="rp-row"><span style="display:inline-flex;align-items:center;gap:5px">${vt.icon('syringe')} 治疗针库存</span><b style="color:#f87171">${state.stim || 0}</b></div>
        <div class="rp-row"><span style="display:inline-flex;align-items:center;gap:5px">${vt.icon('radiation')} 消辐宁库存</span><b style="color:#a3e635">${state.radaway || 0}</b></div>
        <div class="rp-row"><span>需治疗 / 昏迷人员</span><b>${hurtList.length} 人</b></div>
        <div class="rp-row"><span>受辐射影响人员</span><b>${radList.length} 人</b></div>
        <div class="insp-btns" style="margin-top:4px">
          <button class="insp-btn" id="btnPopHealAll" ${(!hurtList.length || (state.stim || 0) <= 0) ? 'disabled' : ''}>${vt.icon('syringe')} 一键治疗</button>
          <button class="insp-btn warn" id="btnPopRadAll" ${(!radList.length || (state.radaway || 0) <= 0) ? 'disabled' : ''}>${vt.icon('radiation')} 一键清辐</button>
        </div>
      `;
      bindRpClose();
      const bHeal = document.getElementById('btnPopHealAll');
      if (bHeal) bHeal.onclick = () => {
        let count = 0;
        const sorted = [...hurtList].sort((a, b) => (a.downed ? -1 : 0) - (b.downed ? -1 : 0) || a.hp - b.hp);
        for (const d of sorted) {
          if ((state.stim || 0) <= 0) break;
          state.stim--; d.downed = false; d.downedTimer = 0; d.hp = d.maxHp; d.happy = Math.min(100, d.happy + 10);
          count++;
        }
        if (count > 0) { sfx.collect(); toast(`已为 ${count} 名居民恢复满血`, 'ok'); updateUI(); saveGame(); }
      };
      const bRad = document.getElementById('btnPopRadAll');
      if (bRad) bRad.onclick = () => {
        let count = 0;
        const sorted = [...radList].sort((a, b) => (b.rad || 0) - (a.rad || 0));
        for (const d of sorted) {
          if ((state.radaway || 0) <= 0) break;
          state.radaway--; d.rad = 0; d.happy = Math.min(100, d.happy + 8);
          count++;
        }
        if (count > 0) { sfx.collect(); toast(`已为 ${count} 名居民清除辐射`, 'ok'); updateUI(); saveGame(); }
      };
      return;
    }

    if (kind === 'overview') {
      const clk = dayTimeToClock(state.dayTime || 0, DAY_DURATION_SEC);
      const vaultDs = state.dwellers.filter(d => d.status === 'vault');
      const avgHappy = vaultDs.length ? Math.round(vaultDs.reduce((s, d) => s + d.happy, 0) / vaultDs.length) : 85;
      const wasteN = state.dwellers.filter(d => d.status === 'wasteland').length;
      const incN = state.rooms.filter(r => r.incident).length;
      const shedLv = state.powerShedLevel || 0;
      const shedTxt = state.pauseDrain ? '正常（调试暂停耗尽）' : (shedLv === 0 ? '正常运转' : shedLv === 1 ? '低电预警 (节电)' : shedLv === 2 ? '严重限电 (限电)' : '全网断电 (应急)');
      const shedCol = (state.pauseDrain || shedLv === 0) ? '#4ade80' : (shedLv === 1 ? '#facc15' : '#f87171');
      pop.innerHTML = `
        <div class="rp-head"><span style="display:inline-flex;align-items:center;gap:5px">${vt.phase(clk.phase)} ${clk.phaseLabel} · 第 ${state.day || 1} 天 ${clk.text}</span><span class="rp-head-right"><span style="color:var(--pip)">${avgHappy}% 幸福</span>${rpCloseHtml}</span></div>
        <div class="rp-row"><span>硬核消耗模式</span><b style="color:${state.pauseDrain ? '#7dd3fc' : '#f59e0b'};display:inline-flex;align-items:center;gap:4px">${state.pauseDrain ? `${vt.icon('snowflake')} 已暂停（默认）` : `${vt.icon('play')} 硬核运行中`}</b></div>
        <div class="rp-row"><span>供电网格状态</span><b style="color:${shedCol}">${shedTxt}</b></div>
        <div class="rp-row"><span>已建房间 / 废土人数</span><b>${state.rooms.length} 间 · ${wasteN} 人</b></div>
        <div class="rp-row"><span>当前灾害警报</span><b style="color:${incN > 0 ? '#f87171' : 'var(--text)'}">${incN > 0 ? incN + ' 处突发' : '安全平稳'}</b></div>
        <div class="insp-btns" style="margin-top:4px">
          <button class="insp-btn" id="btnPopOpenPowerGrid">${vt.icon('bolt')} 电网总览</button>
          <button class="insp-btn warn" id="btnPopOpenSchedule">${vt.icon('calendar')} 时间表</button>
          <button class="insp-btn" id="btnPopOpenDebug">${vt.icon('flask')} 调试面板</button>
        </div>
      `;
      bindRpClose();
      const bPg = document.getElementById('btnPopOpenPowerGrid');
      if (bPg) bPg.onclick = () => { pop.classList.remove('show'); activeResPopover = null; openPowerGridModal(); };
      const bSch = document.getElementById('btnPopOpenSchedule');
      if (bSch) bSch.onclick = () => { pop.classList.remove('show'); activeResPopover = null; openScheduleModal(); };
      const bDbg = document.getElementById('btnPopOpenDebug');
      if (bDbg) bDbg.onclick = () => { pop.classList.remove('show'); activeResPopover = null; openDebugModal(); };
      return;
    }

    if (kind === 'materials') {
      const mat = coreRules.ensureMaterials(state);
      const maxM = coreRules.getMaxMaterials(state);
      const btc = Number(state.btc || 0);
      const rate = state.btcRate || coreRules.getBtcExchangeRate(state.day || 1);
      pop.innerHTML = `
        <div class="rp-head"><span>${vt.icon('box')} 材料库存与 BTC 交易</span><span class="rp-head-right"><span id="popBtcBal" style="color:#fb923c">${btc.toFixed(6)} BTC</span>${rpCloseHtml}</span></div>
        <div class="mat-grid">
          <div class="mat-cell"><span>初级食材</span><b>${Math.floor(mat.rawFood)}/${maxM.rawFood}</b></div>
          <div class="mat-cell"><span>9mm 弹药</span><b>${Math.floor(mat.ammo9mm)}/${maxM.ammo9mm}</b></div>
          <div class="mat-cell"><span>5.56mm 弹药</span><b>${Math.floor(mat.ammo556)}/${maxM.ammo556}</b></div>
          <div class="mat-cell"><span>算力单元</span><b>${mat.computeUnit.toFixed(1)}/${maxM.computeUnit}</b></div>
          <div class="mat-cell"><span>再生金属锭</span><b>${mat.scrapMetal.toFixed(1)}/${maxM.scrapMetal}</b></div>
          <div class="mat-cell"><span>再生塑料</span><b>${mat.recycledPlastic.toFixed(1)}/${maxM.recycledPlastic}</b></div>
          <div class="mat-cell"><span>待回收废料</span><b>${(mat.wasteScrap || 0).toFixed(1)}/${maxM.wasteScrap}</b></div>
        </div>
        <div class="btc-box">
          <div class="btc-rate"><span>今日汇率（D${state.day || 1}）</span><b>0.001 BTC = ${rate} 瓶盖</b></div>
          <div class="insp-btns">
            <button class="insp-btn warn" id="btnSellBtc1" ${btc < 0.001 ? 'disabled' : ''}>兑换 0.001 → +${rate}</button>
            <button class="insp-btn" id="btnSellBtc5" ${btc < 0.005 ? 'disabled' : ''}>兑换 0.005 → +${rate * 5}</button>
          </div>
          <div class="craft-list">
            ${PHASE3_CONFIG.btcShopItems.map(it => `<div class="craft-row"><div class="craft-meta"><b>${it.name}</b><span class="craft-cost">${it.desc}</span></div><button class="insp-btn" data-btcshop="${it.id}" ${btc < it.costBtc ? 'disabled' : ''}>${it.costBtc.toFixed(4)} BTC</button></div>`).join('')}
          </div>
        </div>`;
      bindRpClose();
      const b1 = document.getElementById('btnSellBtc1'); if (b1) b1.onclick = () => exchangeBtcToCaps(0.001);
      const b5 = document.getElementById('btnSellBtc5'); if (b5) b5.onclick = () => exchangeBtcToCaps(0.005);
      pop.querySelectorAll('[data-btcshop]').forEach(btn => btn.onclick = () => buyBtcShopItem(btn.dataset.btcshop));
      return;
    }

    const spoilPct = Math.round(coreRules.getStorageSpoilageRate(state.rooms) * 1000) / 10;
    const meta = {
      power: { title: `${vt.icon('bolt', 'ico-amber')} 电力实时流收支`, hint: (state.powerShedLevel || 0) > 0 ? '电量过低触发分级限电，请派人进发电厂加速复电或拉闸非核心房间' : '发电厂全自动实时供电（满电自动待机），无需点击收集（1游戏时 = 30秒）' },
      food:  { title: `${vt.icon('utensils', 'ico-food')} 食物收支详情`, hint: `餐厅每小时自动烹饪入仓；居民抵达餐厅用餐时扣粮 · 每日损耗 ${spoilPct}%` },
      water: { title: `${vt.icon('droplet', 'ico-water')} 水源实时流收支`, hint: state.water < getMaxResources().water * 0.1 ? '限水警报：餐厅/医务/科研 -40%，工业水暂停' : `净水站全自动供水（满仓自动保压关电 0.0/h）· 每日损耗 ${spoilPct}%` }
    }[kind];
    if (!meta) return;
    const b = getResourceBreakdown(kind);
    const fmt = v => `${v >= 0 ? '+' : ''}${(Math.round(v * 10) / 10).toFixed(1)}/h`;
    const netColor = b.net > 0.05 ? '#4ade80' : (b.net < -0.05 ? '#f87171' : 'var(--muted)');
    const estMeals = (kind === 'food' && b.drain > 0.1) ? Math.floor(b.stored / (b.drain * 12)) : null;
    pop.innerHTML = `
      <div class="rp-head"><span>${meta.title}</span><span class="rp-head-right"><span style="color:${netColor}">${fmt(b.net)}${b.etaHours != null ? ` · 剩 ${b.etaHours.toFixed(1)}h` : ''}</span>${rpCloseHtml}</span></div>
      <div class="rp-row"><span>当前库存 / 上限</span><b>${Math.floor(b.stored)} / ${b.maxVal}</b></div>
      <div class="rp-row"><span>当前产出速率</span><b style="color:#4ade80">+${b.prod.toFixed(1)}/h</b></div>
      <div class="rp-row"><span>预计消耗速率</span><b style="color:#fca5a5">-${b.drain.toFixed(1)}/h</b></div>
      ${estMeals != null ? `<div class="rp-row"><span>可支撑餐次估算</span><b>约 ${estMeals} 餐</b></div>` : ''}
      ${kind === 'power' ? `<div class="insp-btns" style="margin-top:4px"><button class="insp-btn warn" id="btnPopPowerGrid">${vt.icon('bolt')} 打开电网与拉闸总览</button></div>` : ''}
      <div style="font-size:11px;color:var(--muted);border-top:1px solid rgba(148,163,184,0.18);padding-top:5px">${meta.hint}</div>
    `;
    bindRpClose();
    const bPopPg = document.getElementById('btnPopPowerGrid');
    if (bPopPg) bPopPg.onclick = () => { pop.classList.remove('show'); activeResPopover = null; openPowerGridModal(); };
  }

  function renderPowerGridModal() {
    if (!state) return;
    const sumEl = document.getElementById('pgSummary');
    const listEl = document.getElementById('pgRoomList');
    if (!sumEl || !listEl) return;
    const m = getMaxResources();
    const flows = getHardcoreHourlyFlows();
    const shedLv = state.powerShedLevel || 0;
    const shedLbl = state.pauseDrain ? '已暂停' : (shedLv === 0 ? '正常' : shedLv === 1 ? 'L1 节电' : shedLv === 2 ? 'L2 限电' : 'L3 断电');
    const shedCol = (state.pauseDrain || shedLv === 0) ? '#4ade80' : (shedLv === 1 ? '#facc15' : '#f87171');
    const netP = flows.net.power;
    const etaP = (netP < -0.05 && state.power > 0) ? `${(state.power / Math.abs(netP)).toFixed(1)}h` : '稳定';
    const spoilPct = Math.round(coreRules.getStorageSpoilageRate(state.rooms) * 1000) / 10;
    const starvingN = state.dwellers.filter(d => d.status === 'vault' && (d.missedMeals || 0) >= 2).length;
    sumEl.innerHTML = `
      <div class="pg-sum-card"><span>电网状态</span><b style="color:${shedCol}">${shedLbl}</b></div>
      <div class="pg-sum-card"><span>电力净流</span><b style="color:${netP >= -0.05 ? '#4ade80' : '#f87171'}">${netP >= 0 ? '+' : ''}${netP.toFixed(1)}/h</b></div>
      <div class="pg-sum-card"><span>电池续航 / 损耗</span><b>${etaP} · ${spoilPct}%/天</b></div>
      <div class="pg-sum-card"><span>饥饿居民 / 限水</span><b style="color:${(starvingN > 0 || flows.waterLow) ? '#f87171' : '#4ade80'}">${starvingN}人 · ${flows.waterLow ? '缺水' : '充足'}</b></div>
    `;

    const prioTitles = {
      0: '核心维生（大门/发电/净水/医务/监狱/应急）',
      1: '生存保障（餐厅/菜园/电梯/维修/温控）',
      2: '居住工业（宿舍/实验室/仓库/浴室/车间/数据中心/回收站）',
      3: '辅助设施（健身房/武器库/无线电/BTC矿场）',
    };
    const prioCols = { 0: '#4ade80', 1: '#38bdf8', 2: '#facc15', 3: '#f87171' };
    const grouped = { 0: [], 1: [], 2: [], 3: [] };
    for (const r of state.rooms) {
      const p = coreRules.getRoomPriority(r.type);
      grouped[p].push(r);
    }

    let html = '';
    for (const p of [0, 1, 2, 3]) {
      const arr = grouped[p];
      if (!arr.length) continue;
      html += `<div class="pg-group-hdr" style="border-left-color:${prioCols[p]}">${prioTitles[p]}</div>`;
      for (const r of arr) {
        const cfg = ROOM_TYPES[r.type];
        const pCtx = getRoomPowerContextNow(r);
        const pStatus = getRoomPowerStatusNow(r);
        const rPowered = pStatus === 'on';
        const activeW = pCtx.activeWorkers;
        const pDrain = rPowered ? coreRules.getRoomPowerDrainPerHour(r, activeW, pCtx) : 0;
        const wDrain = rPowered ? coreRules.getRoomWaterDrainPerHour(r, activeW, rPowered, pCtx) : 0;
        const strata = getStrataForRow(r.row || 1);
        const stateTxt = pStatus === 'manualOff'
          ? '已拉闸'
          : (pStatus === 'shed' ? '限电断' : '');
        const statePillHtml = stateTxt
          ? `<span class="pg-state-pill" style="color:#f87171">${stateTxt}</span>`
          : '';
        const canBreaker = r.type !== 'door' && r.type !== 'power';
        const occTxt = r.type === 'door'
          ? `${coreRules.getDoorMountedWeapons(r).length}/${coreRules.getDoorMaxWeaponSlots(r)}武器`
          : (r.type === 'medbay'
              ? `工${countRoomOccupantsLive(r, 'worker')}/${getRoomMaxOccupants(r, 'worker')} · 病${countRoomOccupantsLive(r, 'patient')}/${getRoomMaxOccupants(r, 'patient')}`
              : (r.type === 'bathhouse'
                  ? `占用 ${countRoomOccupantsLive(r, 'bather')}/${getRoomMaxOccupants(r, 'bather')}`
                  : (r.type === 'diner'
                      ? `就餐 ${countRoomOccupantsLive(r, 'diner')}/${getRoomMaxOccupants(r, 'diner')}`
                      : (r.type === 'quarters'
                          ? `入住 ${countRoomOccupantsLive(r, 'sleep')}/${getRoomMaxOccupants(r, 'sleep')}`
                          : ((r.type === 'farm' || r.type === 'power' || r.type === 'water') && rPowered && activeW === 0
                              ? '自动运行'
                              : `${activeW}/${getRoomMaxWorkers(r)}人`)))));
        html += `<div class="pg-row ${!rPowered ? 'is-off' : ''}">
          <div class="pg-row-info">
            <div class="pg-row-title">${vt.room(r.type)} ${cfg.name} (${r.width}格) ${statePillHtml}</div>
            <div class="pg-row-sub">
              ${renderDrainChip('power', pDrain)}
              ${wDrain > 0 ? renderDrainChip('water', wDrain) : ''}
              <span>B${r.row} · ${strata.label}</span>
              <span>${occTxt}</span>
            </div>
          </div>
          <div class="pg-row-btns">
            <button type="button" class="insp-btn" data-pg-loc="${r.id}">定位</button>
            ${canBreaker ? `<button type="button" class="insp-btn ${r.manualOff ? '' : 'danger'}" data-pg-brk="${r.id}">${r.manualOff ? '合闸' : '拉闸'}</button>` : ''}
          </div>
        </div>`;
      }
    }
    listEl.innerHTML = html;
    listEl.querySelectorAll('[data-pg-loc]').forEach(btn => {
      btn.onclick = () => {
        const rm = getRoomById(Number(btn.dataset.pgLoc));
        if (!rm) return;
        sfx.click();
        document.getElementById('powerGridModal')?.classList.remove('show');
        focusRoomInView(rm);
      };
    });
    listEl.querySelectorAll('[data-pg-brk]').forEach(btn => {
      btn.onclick = () => {
        const rm = getRoomById(Number(btn.dataset.pgBrk));
        if (!rm) return;
        rm.manualOff = !rm.manualOff;
        sfx.click();
        progressQuest('breaker', 1);
        renderPowerGridModal();
        if (selectedRoomId === rm.id) renderInspector();
        updateUI();
        saveGame();
      };
    });
  }

  function openPowerGridModal() {
    closeAllMainModals('powerGridModal');
    renderPowerGridModal();
    document.getElementById('powerGridModal')?.classList.add('show');
  }

  let activeForecourtTab = 'loading';

  function drawForecourtZonesOverlay(is3DOverlay) {
    if (!state || !state.rooms) return;
    const fc = coreRules.ensureForecourtState(state);
    const zones = getForecourtZoneRects2D(state.rooms, layout);
    const doorR = state.rooms.find(r => r.type === 'door');
    const doorAlert = !!(doorR && doorR.incident);
    const wasteActive = state.dwellers.some(d => d.status === 'wasteland');

    for (const z of zones) {
      const groundY = layout.groundY;
      if (!is3DOverlay) {
        // Draw crisp 2D surface apron silhouette for each forecourt zone
        ctx.fillStyle = z.id === 'defense'
          ? 'rgba(56, 189, 248, 0.14)'
          : (z.id === 'loading' ? 'rgba(250, 204, 21, 0.14)' : 'rgba(148, 163, 184, 0.14)');
        ctx.fillRect(z.x, groundY - 12, z.w, 12);
        ctx.strokeStyle = z.id === 'defense'
          ? (doorAlert ? '#f87171' : 'rgba(56,189,248,0.55)')
          : (z.id === 'loading' ? (fc.caravanDocked ? 'rgba(74,222,128,0.75)' : 'rgba(250,204,21,0.65)') : 'rgba(226,232,240,0.45)');
        ctx.lineWidth = 1.2;
        ctx.strokeRect(z.x, groundY - 12, z.w, 12);

        if (z.id === 'defense') {
          // Barriers + sandbags + pulsing beacon
          ctx.fillStyle = '#64748b';
          ctx.fillRect(z.x + 8, groundY - 22, 18, 10);
          ctx.fillStyle = '#a8a29e';
          ctx.fillRect(z.x + 30, groundY - 19, 16, 7);
          ctx.fillStyle = '#334155';
          ctx.fillRect(z.x + z.w * 0.5 - 2, groundY - 40, 4, 28);
          ctx.fillStyle = doorAlert ? '#ef4444' : '#38bdf8';
          ctx.beginPath();
          ctx.arc(z.x + z.w * 0.5, groundY - 42, doorAlert ? 4.5 + Math.sin(globalT * 10) * 1.2 : 3.5, 0, Math.PI * 2);
          ctx.fill();
        } else if (z.id === 'loading') {
          // Overhead gantry frame
          const gx1 = z.x + 12, gx2 = z.x + z.w - 12;
          ctx.fillStyle = '#eab308';
          ctx.fillRect(gx1, groundY - 48, 4, 36);
          ctx.fillRect(gx2 - 4, groundY - 48, 4, 36);
          ctx.fillStyle = '#475569';
          ctx.fillRect(gx1, groundY - 50, gx2 - gx1, 5);
          // Animated hoist trolley
          const sway = fc.caravanDocked ? Math.sin(globalT * 1.5) * (z.w * 0.14) : -z.w * 0.1;
          const hx = z.x + z.w * 0.5 + sway;
          ctx.fillStyle = '#facc15';
          ctx.fillRect(hx - 7, groundY - 45, 14, 5);
          ctx.fillStyle = '#94a3b8';
          ctx.fillRect(hx - 0.8, groundY - 40, 1.6, 12);
          if (fc.caravanDocked) {
            // Parked armored caravan supply truck
            const tx = z.x + z.w * 0.5 - 32;
            ctx.fillStyle = '#334155';
            ctx.fillRect(tx, groundY - 26, 20, 16);
            ctx.fillStyle = '#38bdf8';
            ctx.fillRect(tx + 2, groundY - 23, 8, 6);
            ctx.fillStyle = '#78716c';
            ctx.fillRect(tx + 20, groundY - 30, 44, 20);
            ctx.fillStyle = '#facc15';
            ctx.fillRect(tx + 20, groundY - 16, 44, 3);
            ctx.fillStyle = '#0f172a';
            ctx.beginPath();
            ctx.arc(tx + 12, groundY - 10, 5, 0, Math.PI * 2);
            ctx.arc(tx + 46, groundY - 10, 5, 0, Math.PI * 2);
            ctx.arc(tx + 57, groundY - 10, 5, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#fef08a';
            ctx.fillRect(tx - 2, groundY - 18, 3, 5);
          } else {
            // Supply pallets waiting
            ctx.fillStyle = '#b45309';
            ctx.fillRect(z.x + 22, groundY - 20, 16, 8);
            ctx.fillStyle = '#475569';
            ctx.fillRect(z.x + z.w - 38, groundY - 22, 18, 10);
          }
          // Signal light
          ctx.fillStyle = fc.caravanDocked ? '#4ade80' : '#facc15';
          ctx.beginPath();
          ctx.arc(gx2 - 2, groundY - 53, 3.2, 0, Math.PI * 2);
          ctx.fill();
        } else if (z.id === 'vehicle') {
          // Carport canopy
          ctx.fillStyle = '#475569';
          ctx.fillRect(z.x + 12, groundY - 40, 3, 28);
          ctx.fillRect(z.x + z.w - 15, groundY - 40, 3, 28);
          ctx.fillStyle = '#64748b';
          ctx.fillRect(z.x + 8, groundY - 43, z.w - 16, 4);
          ctx.fillStyle = '#eab308';
          ctx.fillRect(z.x + 8, groundY - 39, z.w - 16, 2);
          if (!wasteActive) {
            const vx = z.x + z.w * 0.5 - 20;
            ctx.fillStyle = '#b45309';
            ctx.fillRect(vx, groundY - 22, 40, 10);
            ctx.fillRect(vx + 7, groundY - 30, 22, 8);
            ctx.fillStyle = '#7dd3fc';
            ctx.fillRect(vx + 10, groundY - 28, 16, 5);
            ctx.fillStyle = '#0f172a';
            ctx.beginPath();
            ctx.arc(vx + 10, groundY - 11, 4.5, 0, Math.PI * 2);
            ctx.arc(vx + 30, groundY - 11, 4.5, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      // Clickable floating zone badge (shared cleanly by both 2D & 3D overlay)
      const cx = z.x + z.w * 0.5;
      const by = is3DOverlay ? (groundY - 54) : (groundY - 66);
      const bW = Math.min(z.w - 2, z.id === 'loading' ? 92 : 70);
      let badgeTxt = '';
      let badgeCol = '#7dd3fc';
      if (z.id === 'defense') {
        badgeTxt = doorAlert ? `拦截中` : `防御区`;
        badgeCol = doorAlert ? '#f87171' : '#38bdf8';
      } else if (z.id === 'loading') {
        badgeTxt = fc.caravanDocked
          ? `商队停靠 ${Math.ceil(fc.caravanStaySec)}s`
          : `在途 ${Math.ceil(fc.caravanEtaSec)}s`;
        badgeCol = fc.caravanDocked ? '#4ade80' : '#facc15';
      } else {
        badgeTxt = wasteActive ? `车辆 外出中` : `车辆区`;
        badgeCol = wasteActive ? '#facc15' : '#cbd5e1';
      }
      ctx.fillStyle = 'rgba(15, 23, 42, 0.86)';
      ctx.fillRect(cx - bW * 0.5, by, bW, 15);
      ctx.strokeStyle = badgeCol;
      ctx.lineWidth = 1;
      ctx.strokeRect(cx - bW * 0.5, by, bW, 15);
      ctx.fillStyle = badgeCol;
      ctx.font = 'bold 8.5px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(badgeTxt, cx, by + 10.5);
    }
  }

  function renderForecourtModal() {
    if (!state) return;
    const fc = coreRules.ensureForecourtState(state);
    const body = document.getElementById('fcBody');
    if (!body) return;

    document.querySelectorAll('#fcTabs .fc-tab').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.fcTab === activeForecourtTab);
    });

    const maxR = getMaxResources();
    const maxM = coreRules.getMaxMaterials(state);
    const doorR = state.rooms.find(r => r.type === 'door');
    const doorAlert = !!(doorR && doorR.incident);
    const wasteCount = state.dwellers.filter(d => d.status === 'wasteland').length;

    if (activeForecourtTab === 'loading') {
      const offers = coreRules.getCaravanOfferList(fc);
      const upCost = coreRules.getForecourtUpgradeCost('loading', fc.loadingLevel);
      const discPct = Math.round((1 - FORECOURT_CONFIG.loading.discountByLevel[fc.loadingLevel]) * 100);
      const itemLabels = {
        food: '食物', water: '水源', rawFood: '食材', ammo9mm: '9mm', ammo556: '5.56mm', stim: '治疗针',
      };
      const autoChips = Object.keys(itemLabels).map(k => {
        const on = fc.caravanAutoItems.includes(k);
        return `<button type="button" class="fc-chip${on ? ' on' : ''}" data-fc-auto-item="${k}">${on ? '✓ ' : ''}${itemLabels[k]}</button>`;
      }).join('');
      const offerCards = offers.map(o => {
        const stock = coreRules.getCaravanItemStock(state, o.id, maxR, maxM);
        const full = stock.cur >= stock.max - 0.01 && o.id !== 'stim';
        const dis = !fc.caravanDocked || (state.caps || 0) < o.cost || full;
        return `<div class="fc-offer-card">
          <div class="fc-offer-top"><span>${o.label}</span><span style="color:#4ade80">+${o.amount}</span></div>
          <div class="fc-offer-meta"><span>库存 ${Math.floor(stock.cur)}/${stock.max}</span><span>${o.cost} 瓶盖</span></div>
          <button type="button" class="insp-btn" data-fc-buy="${o.id}" ${dis ? 'disabled' : ''}>${!fc.caravanDocked ? '等待靠港' : (full ? '已满仓' : '立即补给')}</button>
        </div>`;
      }).join('');

      body.innerHTML = `
        <div class="fc-hero ${fc.caravanDocked ? 'docked' : ''}">
          <div>
            <div class="fc-hero-title">物资装卸区 Lv.${fc.loadingLevel} <span class="fc-status-tag ${fc.caravanDocked ? 'ok' : 'warn'}">${fc.caravanDocked ? `停靠中 · 剩 ${Math.ceil(fc.caravanStaySec)}s` : `在途 · ${Math.ceil(fc.caravanEtaSec)}s 后抵达`}</span></div>
            <div class="fc-hero-sub">当前折扣 ${discPct > 0 ? `-${discPct}%` : '标准价'} · 累计交付 ${fc.totalDeliveries} 单 · 瓶盖 ${Math.floor(state.caps || 0)}</div>
          </div>
          <div class="insp-btns" style="flex-shrink:0">
            ${!fc.caravanDocked ? `<button type="button" class="insp-btn warn" id="btnFcSummon" ${(state.caps || 0) < FORECOURT_CONFIG.summonCapsCost ? 'disabled' : ''}>急召商队 (${FORECOURT_CONFIG.summonCapsCost})</button>` : ''}
            ${upCost ? `<button type="button" class="insp-btn" id="btnFcUpLoading" ${(state.caps || 0) < upCost ? 'disabled' : ''}>升级 (${upCost})</button>` : `<span class="fc-status-tag ok">已满级</span>`}
          </div>
        </div>
        <div class="fc-auto-box">
          <div class="fc-auto-hdr">
            <label class="fc-auto-toggle"><input type="checkbox" id="chkFcAutoSupply" ${fc.caravanAutoSupply ? 'checked' : ''} /> 商队抵港自动补给</label>
            <label style="font-size:10.5px;color:#94a3b8;display:inline-flex;align-items:center;gap:4px">触发阈值
              <select id="selFcThreshold" class="fc-thr-sel">
                ${[30, 45, 60, 75].map(v => `<option value="${v}" ${fc.caravanThresholdPct === v ? 'selected' : ''}>&lt; ${v}%</option>`).join('')}
              </select>
            </label>
          </div>
          <div class="fc-auto-chips">${autoChips}</div>
          <div class="fc-auto-log">最近自动补给：${fc.lastAutoSupplyText || '暂无记录'}</div>
        </div>
        <div class="fc-offer-grid">${offerCards}</div>
      `;
    } else if (activeForecourtTab === 'defense') {
      const bonus = coreRules.getForecourtDefenseBonus(fc);
      const upCost = coreRules.getForecourtUpgradeCost('defense', fc.defenseLevel);
      body.innerHTML = `
        <div class="fc-hero ${doorAlert ? 'alert' : ''}">
          <div>
            <div class="fc-hero-title">外围防御区 Lv.${fc.defenseLevel} <span class="fc-status-tag ${doorAlert ? 'danger' : 'ok'}">${doorAlert ? '敌袭自动拦截中' : '全自动警戒待命'}</span></div>
            <div class="fc-hero-sub">大门沙袋掩体、阻车墩与自动哨灯组成前哨防线，平时 0.0/h 耗电、无需派人值守。</div>
          </div>
          ${upCost ? `<button type="button" class="insp-btn" id="btnFcUpDefense" ${(state.caps || 0) < upCost ? 'disabled' : ''}>升级工事 (${upCost})</button>` : `<span class="fc-status-tag ok">已满级</span>`}
        </div>
        <div class="fc-stat-grid">
          <div class="fc-stat-card">掠夺者伤害减免<b>-${Math.round(bonus.raiderDmgReduction * 100)}%</b></div>
          <div class="fc-stat-card">前哨自动拦截火力<b>${bonus.autoInterceptDps.toFixed(1)} DPS</b></div>
          <div class="fc-stat-card">待机耗电<b>0.0/h</b></div>
          <div class="fc-stat-card">当前大门警报<b>${doorAlert ? '交战中' : '安全平稳'}</b></div>
        </div>
      `;
    } else {
      const bonus = coreRules.getForecourtVehicleBonus(fc);
      const upCost = coreRules.getForecourtUpgradeCost('vehicle', fc.vehicleLevel);
      body.innerHTML = `
        <div class="fc-hero">
          <div>
            <div class="fc-hero-title">车辆停靠区 Lv.${fc.vehicleLevel} <span class="fc-status-tag ${wasteCount > 0 ? 'warn' : 'ok'}">${wasteCount > 0 ? `${wasteCount} 人乘车探险中` : '越野车停靠整备'}</span></div>
            <div class="fc-hero-sub">直通内移公路的废土越野车库，自动为所有外出与返程小队提供速度与载重收益。</div>
          </div>
          ${upCost ? `<button type="button" class="insp-btn" id="btnFcUpVehicle" ${(state.caps || 0) < upCost ? 'disabled' : ''}>改装升级 (${upCost})</button>` : `<span class="fc-status-tag ok">已满级</span>`}
        </div>
        <div class="fc-stat-grid">
          <div class="fc-stat-card">外出探索速度<b>+${Math.round((bonus.speedMult - 1) * 100)}%</b></div>
          <div class="fc-stat-card">召回返程速度<b>+${Math.round((bonus.returnSpeedMult - 1) * 100)}%</b></div>
          <div class="fc-stat-card">瓶盖战利品携重<b>+${Math.round((bonus.capsBonusMult - 1) * 100)}%</b></div>
          <div class="fc-stat-card">车体改装外观<b>${fc.vehicleLevel >= 3 ? '装甲探照版' : fc.vehicleLevel === 2 ? '行李架加强' : '标准越野车'}</b></div>
        </div>
      `;
    }

    const bSummon = document.getElementById('btnFcSummon');
    if (bSummon) bSummon.onclick = () => {
      if ((state.caps || 0) < FORECOURT_CONFIG.summonCapsCost) { sfx.error(); return; }
      state.caps -= FORECOURT_CONFIG.summonCapsCost;
      fc.caravanDocked = true;
      fc.caravanEtaSec = 0;
      fc.caravanStaySec = FORECOURT_CONFIG.loading.staySecByLevel[fc.loadingLevel];
      const bought = coreRules.runCaravanAutoSupply(state, maxR, maxM);
      sfx.upgrade();
      toast(bought.length ? `急召商队已靠港，自动补给：${bought.map(b => `${b.label}+${b.amount}`).join(' · ')}` : '商队已紧急靠港装卸区！', 'ok');
      renderForecourtModal(); updateUI(); saveGame();
    };
    const chkAuto = document.getElementById('chkFcAutoSupply');
    if (chkAuto) chkAuto.onchange = () => {
      fc.caravanAutoSupply = !!chkAuto.checked;
      sfx.click();
      if (fc.caravanAutoSupply && fc.caravanDocked) {
        const bought = coreRules.runCaravanAutoSupply(state, maxR, maxM);
        if (bought.length) toast(`已立即自动补给：${bought.map(b => `${b.label}+${b.amount}`).join(' · ')}`, 'ok');
      }
      renderForecourtModal(); updateUI(); saveGame();
    };
    const selThr = document.getElementById('selFcThreshold');
    if (selThr) selThr.onchange = () => {
      fc.caravanThresholdPct = Number(selThr.value) || 45;
      sfx.click();
      saveGame();
    };
    body.querySelectorAll('[data-fc-auto-item]').forEach(btn => btn.onclick = () => {
      const k = btn.dataset.fcAutoItem;
      const idx = fc.caravanAutoItems.indexOf(k);
      if (idx >= 0) fc.caravanAutoItems.splice(idx, 1);
      else fc.caravanAutoItems.push(k);
      sfx.click();
      renderForecourtModal(); saveGame();
    });
    body.querySelectorAll('[data-fc-buy]').forEach(btn => btn.onclick = () => {
      const res = coreRules.purchaseCaravanOffer(state, btn.dataset.fcBuy, maxR, maxM);
      if (!res.ok) { sfx.error(); toast(res.reason || '购买失败', 'warn'); return; }
      sfx.upgrade();
      progressQuest('caravan', 1);
      toast(`已采购 ${res.label} +${res.amount}（-${res.cost} 瓶盖）`, 'ok');
      renderForecourtModal(); updateUI(); saveGame();
    });
    const bindUp = (elId, zone, field, label) => {
      const el = document.getElementById(elId);
      if (!el) return;
      el.onclick = () => {
        const cost = coreRules.getForecourtUpgradeCost(zone, fc[field]);
        if (!cost || (state.caps || 0) < cost) { sfx.error(); return; }
        state.caps -= cost;
        fc[field] = Math.min(3, fc[field] + 1);
        sfx.upgrade();
        toast(`${label}已升至 Lv.${fc[field]}！`, 'ok');
        renderForecourtModal(); updateUI(); saveGame();
      };
    };
    bindUp('btnFcUpLoading', 'loading', 'loadingLevel', '物资装卸区');
    bindUp('btnFcUpDefense', 'defense', 'defenseLevel', '外围防御区');
    bindUp('btnFcUpVehicle', 'vehicle', 'vehicleLevel', '车辆停靠区');
  }

  function openForecourtModal(tab = 'loading') {
    activeForecourtTab = tab || 'loading';
    closeAllMainModals('forecourtModal');
    renderForecourtModal();
    document.getElementById('forecourtModal')?.classList.add('show');
  }

  function focusRoomInView(room) {
    if (!room) return;
    const c = roomCenterWorld(room);
    cam.x = c.x - layout.canvasW * 0.5;
    cam.y = c.y - layout.canvasH * 0.5;
    clampCam();
    selectedRoomId = room.id;
    renderInspector();
  }

  function setHudViewMode(mode) {
    document.body.dataset.hudMode = mode || 'management';
  }

  function setObserverMode(enable) {
    observerMode = !!enable;
    document.body.classList.toggle('observer-mode', observerMode);
    setHudViewMode(observerMode ? 'observer' : (fpsState?.open ? 'fps' : (elev3d?.modalOpen ? 'inspector_3d' : 'management')));
    if (observerMode) {
      activeResPopover = null;
      document.getElementById('resPopover')?.classList.remove('show');
      document.getElementById('sysMenu')?.classList.remove('show');
      document.getElementById('viewMenu')?.classList.remove('show');
      document.getElementById('buildDrawer')?.classList.remove('show');
      closeInspector();
    }
    requestAnimationFrame(() => resize());
  }

  function updateUI() {
    if (typeof state.radaway !== 'number') state.radaway = 3;
    const raEl = document.getElementById('txtRadAway'); if (raEl) raEl.textContent = state.radaway;
    if (typeof updateCodexBadge === 'function') updateCodexBadge();
    const m = getMaxResources();
    const curPop = state.dwellers.filter(d => d.status !== 'door').length;
    const vaultDs = state.dwellers.filter(d => d.status === 'vault');
    const avgHappy = vaultDs.length ? Math.round(vaultDs.reduce((s, d) => s + d.happy, 0) / vaultDs.length) : 85;
    const avgRad = vaultDs.length ? Math.round(vaultDs.reduce((s, d) => s + (d.rad || 0), 0) / vaultDs.length) : 0;

    const pInt = Math.floor(state.power), fInt = Math.floor(state.food), wInt = Math.floor(state.water);
    document.getElementById('txtPower').textContent = `${pInt}/${m.power}`;
    document.getElementById('txtFood').textContent  = `${fInt}/${m.food}`;
    document.getElementById('txtWater').textContent = `${wInt}/${m.water}`;
    prevResSnap.power = prevResSnap.power === null ? pInt : triggerDeltaFlash('pillPower', prevResSnap.power, pInt, 2);
    prevResSnap.food  = prevResSnap.food  === null ? fInt : triggerDeltaFlash('pillFood',  prevResSnap.food,  fInt, 2);
    prevResSnap.water = prevResSnap.water === null ? wInt : triggerDeltaFlash('pillWater', prevResSnap.water, wInt, 2);
    document.getElementById('barPower').style.width = `${clamp(state.power / m.power * 100, 0, 100)}%`;
    document.getElementById('barFood').style.width  = `${clamp(state.food / m.food * 100, 0, 100)}%`;
    document.getElementById('barWater').style.width = `${clamp(state.water / m.water * 100, 0, 100)}%`;
    document.getElementById('pillPower').classList.toggle('low', state.power < m.power * 0.15 || (state.powerShedLevel || 0) > 0);
    document.getElementById('pillFood').classList.toggle('low',  state.food < m.food * 0.15);
    document.getElementById('pillWater').classList.toggle('low', state.water < m.water * 0.10);
    if (typeof getHardcoreHourlyFlows === 'function') {
      const flows = getHardcoreHourlyFlows();
      const setRate = (id, val, stored) => {
        const el = document.getElementById(id);
        if (!el) return;
        const r = Math.round(val * 10) / 10;
        const eta = (r < -0.05 && stored > 0) ? ` 剩${(stored / Math.abs(r)).toFixed(1)}h` : '';
        el.textContent = `${r > 0 ? '+' : ''}${r.toFixed(1)}/h${eta}`;
        el.className = 'res-rate ' + (r > 0.05 ? 'pos' : (r < -0.05 ? 'neg' : 'flat'));
      };
      setRate('ratePower', flows.net.power, state.power);
      setRate('rateFood', flows.net.food, state.food);
      setRate('rateWater', flows.net.water, state.water);
    }

    document.getElementById('txtCaps').textContent = state.caps;
    const btcVal = Number(state.btc || 0);
    const btcEl = document.getElementById('txtBtc');
    if (btcEl) btcEl.textContent = btcVal.toFixed(4);
    const chipBtcEl = document.getElementById('chipBtc');
    if (chipBtcEl) chipBtcEl.title = `BTC 精确余额：${btcVal.toFixed(6)} BTC`;
    const inspBtcEl = document.getElementById('inspBtcBal');
    if (inspBtcEl) inspBtcEl.textContent = btcVal.toFixed(6);
    const popBtcEl = document.getElementById('popBtcBal');
    if (popBtcEl) popBtcEl.textContent = `${btcVal.toFixed(6)} BTC`;
    const wsStatusEl = document.getElementById('inspWorkshopStatus');
    const wsMatEl = document.getElementById('inspWorkshopMat');
    if (wsStatusEl && wsMatEl && selectedRoomId) {
      const wsRm = getRoomById(selectedRoomId);
      if (wsRm && wsRm.type === 'workshop') {
        const wsMat = coreRules.ensureMaterials(state);
        const wsRec = WORKSHOP_RECIPES.find(x => x.id === (wsRm.craftRecipeId || 'ammo9mm')) || WORKSHOP_RECIPES[0];
        const wsPct = wsRec && wsRm.craftActive ? Math.min(100, Math.round(((wsRm.craftProgress || 0) / (wsRec.hours * HOUR_DURATION_SEC)) * 100)) : 0;
        const wsWorkers = getDwellersInRoom(wsRm.id).filter(x => !x.detained && !x.downed).length;
        const wsInfo = coreRules.getWorkshopMissingCostInfo(wsRec, {
          roomLevel: wsRm.level || 1,
          roomWidth: wsRm.width || 1,
          powered: isRoomGridPoweredNow(wsRm),
          workerCount: wsWorkers,
          materials: wsMat,
          caps: state.caps,
          btc: btcVal,
        });
        wsStatusEl.textContent = `${wsRec.name} ${wsRm.craftActive ? `${wsPct}%` : `(${wsInfo.shortText})`}`;
        wsMatEl.textContent = `${wsMat.scrapMetal.toFixed(1)} / ${wsMat.recycledPlastic.toFixed(1)}`;
      }
    }
    prevResSnap.caps = prevResSnap.caps === null ? state.caps : triggerDeltaFlash('chipCaps', prevResSnap.caps, state.caps, 1);
    document.getElementById('txtPop').textContent = `${curPop}/${m.pop}`;
    document.getElementById('txtHappy').textContent = `${avgHappy}%`;
    document.getElementById('txtStim').textContent = state.stim;
    const chipTempEl = document.getElementById('chipTemp');
    const txtTempEl = document.getElementById('txtTemp');
    const tempVigEl = document.getElementById('tempVignette');
    if (chipTempEl && txtTempEl) {
      const curTempC = coreRules.ensureVaultTempState(state);
      const tSt = coreRules.getVaultTempStatus(curTempC);
      txtTempEl.textContent = `${curTempC.toFixed(1)}°C`;
      chipTempEl.classList.remove('temp-comfort', 'temp-cold', 'temp-hot');
      chipTempEl.classList.add(`temp-${tSt.zone}`);
      const graceHint = (state.day || 1) <= 2 ? ' · 新任监督者稳压期' : '';
      chipTempEl.title = `避难所室温：${curTempC.toFixed(1)}°C (${tSt.label})${graceHint} · 点击定位温控室`;
      if (tempVigEl) {
        tempVigEl.classList.toggle('cold', tSt.zone === 'cold');
        tempVigEl.classList.toggle('hot', tSt.zone === 'hot');
      }
    }
    const escBanner = document.getElementById('escortBanner');
    if (escBanner) {
      const hasEscort = state.rooms.some(rm => rm.incident && rm.incident.escortEvent);
      escBanner.classList.toggle('show', hasEscort);
      if (hasEscort) escBanner.textContent = '🛡️ 商队遭遇袭击！守住防线赢取护卫赏金';
    }
    const dayEl = document.getElementById('txtDayPhase');
    const clk = dayTimeToClock(state.dayTime || 0, DAY_DURATION_SEC);
    if (dayEl) {
      dayEl.innerHTML = `${vt.phase(clk.phase)} D${state.day || 1} ${clk.text}`;
    }
    syncPauseDrainUI();
    const schedBadge = document.getElementById('schedClockBadge');
    if (schedBadge) {
      schedBadge.innerHTML = `${vt.phase(clk.phase)} D${state.day || 1} ${clk.text} · ${clk.phaseLabel}`;
    }
    if (document.getElementById('scheduleModal')?.classList.contains('show')) {
      syncSchedulePlayhead(clk.hour);
    }
    const chipRad = document.getElementById('chipRadAvg');
    const txtRad = document.getElementById('txtRadAvg');
    if (chipRad && txtRad) {
      chipRad.style.display = avgRad >= 1 ? 'flex' : 'none';
      txtRad.textContent = `${avgRad}%`;
    }

    const incCount = state.rooms.filter(r => r.incident).length;
    const incBtn = document.getElementById('btnIncidentAlert');
    const incTxt = document.getElementById('txtIncidentCount');
    if (incBtn && incTxt) {
      incBtn.style.display = incCount > 0 ? 'inline-flex' : 'none';
      incTxt.textContent = `${incCount}`;
    }

    document.getElementById('boxBadge').textContent = state.lunchboxes > 0 ? `(${state.lunchboxes})` : '';

    const wasteCount = state.dwellers.filter(d => d.status === 'wasteland').length;
    const hasPendingChoice = state.dwellers.some(d => d.status === 'wasteland' && d.waste?.pendingChoice);
    document.getElementById('wasteBadge').textContent = wasteCount ? `(${wasteCount})${hasPendingChoice ? '!' : ''}` : '';

    const readyRooms = state.rooms.filter(r => r.ready && !r.incident && !isAutoBankRoomType(r.type)).length;
    const btnCollect = document.getElementById('btnCollectAll');
    const collectBadge = document.getElementById('collectBadge');
    if (btnCollect) btnCollect.style.display = readyRooms > 0 ? 'inline-flex' : 'none';
    if (collectBadge) collectBadge.textContent = readyRooms > 0 ? `(${readyRooms})` : '';

    const doorCount = state.dwellers.filter(d => d.status === 'door').length;
    const da = document.getElementById('doorAlert');
    da.style.display = doorCount > 0 ? 'inline-flex' : 'none';
    const compactDock = (document.getElementById('app')?.clientWidth || window.innerWidth) <= 780;
    da.title = `${doorCount} 位新幸存者等候接收`;
    da.innerHTML = compactDock
      ? `${vt.icon('door')} 待收 ${doorCount} 人`
      : `${vt.icon('door')} ${doorCount} 位新幸存者等候接收`;

    const hint = document.getElementById('hintBanner');
    const cancelBtn = document.getElementById('btnCancelMode');
    if (buildType) {
      hint.textContent = `建造模式：点击发光空位建造「${ROOM_TYPES[buildType].name}」`;
      hint.classList.add('show'); cancelBtn.style.display = 'inline-flex';
    } else if (selectedDwellerId) {
      const d = state.dwellers.find(x => x.id === selectedDwellerId);
      hint.textContent = d ? `已选中 ${d.name}：点击任意房间调派` : '';
      hint.classList.add('show'); cancelBtn.style.display = 'inline-flex';
    } else {
      hint.classList.remove('show'); cancelBtn.style.display = 'none';
    }
    if (activeResPopover) renderResPopover(activeResPopover);
    if (document.getElementById('powerGridModal')?.classList.contains('show')) renderPowerGridModal();
    if (document.getElementById('backpackModal')?.classList.contains('show')) renderBackpackModal();
    if (document.getElementById('controlPanelModal')?.classList.contains('show')) renderControlPanelModal();
    renderQuests();
  }

  let buildCategoryFilter = 'all';

  function renderBuildGrid() {
    const tabsHost = document.getElementById('buildTabs');
    if (tabsHost) {
      tabsHost.innerHTML = '';
      for (const cat of BUILD_CATEGORIES) {
        const tbtn = document.createElement('button');
        tbtn.type = 'button';
        tbtn.className = 'build-tab' + (buildCategoryFilter === cat.id ? ' active' : '');
        tbtn.textContent = cat.label;
        tbtn.addEventListener('click', () => {
          sfx.click();
          buildCategoryFilter = cat.id;
          renderBuildGrid();
        });
        tabsHost.appendChild(tbtn);
      }
    }
    const grid = document.getElementById('buildGrid');
    grid.innerHTML = '';
    for (const id of Object.keys(ROOM_TYPES)) {
      const cfg = ROOM_TYPES[id];
      if (!cfg.buildable) continue;
      if (buildCategoryFilter !== 'all' && coreRules.getRoomBuildCategory(id) !== buildCategoryFilter) continue;
      const cost = getBuildCost(id);
      const card = document.createElement('button');
      card.className = 'build-card' + (buildType === id ? ' selected' : '') + (state.caps < cost ? ' cant-afford' : '');
      card.innerHTML = `<div class="bc-title"><span style="display:inline-flex;align-items:center;gap:5px">${vt.room(id)} ${cfg.name}</span></div><div class="bc-cost">${vt.icon('coins')} ${cost} ${cfg.powerUse > 0 ? renderDrainChip('power', cfg.powerUse) : ''}</div><div class="bc-desc">${cfg.desc}</div>`;
      card.addEventListener('click', () => {
        sfx.click();
        if (pendingBuildCell) {
          const cell = pendingBuildCell;
          pendingBuildCell = null;
          buildType = null;
          document.getElementById('buildDrawer').classList.remove('show');
          tryBuildRoom(cell.row, cell.col, id);
          return;
        }
        buildType = (buildType === id) ? null : id;
        selectedRoomId = null; selectedDwellerId = null; closeInspector();
        if (buildType) {
          document.getElementById('buildDrawer').classList.remove('show');
          toast(`已选择「${cfg.name}」，点击画面发光空位即可建造`, 'warn');
        }
        renderBuildGrid(); updateUI();
      });
      grid.appendChild(card);
    }
  }

  function closeInspector() { selectedRoomId = null; document.getElementById('inspector').classList.remove('show'); }

  let inspectorCrewRoomId = null;
  let inspectorCrewExpanded = false;

  function renderInspector() {
    const panel = document.getElementById('inspector'), body = document.getElementById('inspBody');
    const room = getRoomById(selectedRoomId);
    if (!room) { panel.classList.remove('show'); return; }
    if (inspectorCrewRoomId !== room.id) {
      inspectorCrewRoomId = room.id;
      inspectorCrewExpanded = false;
    }
    const cfg = ROOM_TYPES[room.type];
    const pCtx = getRoomPowerContextNow(room);
    const pStatus = getRoomPowerStatusNow(room);
    const rPowered = pStatus === 'on';
    const activeW = pCtx.activeWorkers;
    const pDrain = rPowered ? coreRules.getRoomPowerDrainPerHour(room, activeW, pCtx) : 0;
    const wDrain = rPowered ? coreRules.getRoomWaterDrainPerHour(room, activeW, rPowered, pCtx) : 0;
    const pCtrlPill = pStatus === 'manualOff'
      ? '<span class="pg-state-pill" style="color:#f87171">已拉闸</span>'
      : (pStatus === 'shed' ? '<span class="pg-state-pill" style="color:#f87171">限电断</span>' : '');
    const canBreaker = room.type !== 'door' && room.type !== 'power';

    const upCostHead = coreRules.getRoomUpgradeCost(room);
    document.getElementById('inspTitle').innerHTML = `${vt.room(room.type)} ${cfg.name} ${pCtrlPill}<button type="button" class="insp-cube-btn" id="btnInspElev3D" title="3D 检视" aria-label="3D 检视">${vt.icon('cube')}</button>`;
    const upSlot = document.getElementById('inspUpgradeSlot');
    if (upSlot) {
      upSlot.innerHTML = upCostHead
        ? `<button type="button" class="insp-head-upgrade" id="btnInspUpgrade" ${state.caps < upCostHead ? 'disabled' : ''}>${vt.icon('arrowUp')} 升级 (${upCostHead})</button>`
        : '';
    }
    const allInRoom = getDwellersInRoom(room.id);
    const workers = room.type === 'medbay' ? allInRoom.filter(d => !d.medbayPatient) : allInRoom;
    const medPatients = room.type === 'medbay' ? allInRoom.filter(d => d.medbayPatient) : [];
    const maxW = getRoomMaxWorkers(room);

    let html = `<div class="insp-desc">${cfg.desc}</div>`;
    if (room.damaged) {
      const curHpPct = Math.round(room.hp ?? 100);
      const effPct = Math.round(coreRules.getRoomDamageEfficiencyMult(room) * 100);
      html += `<div class="insp-dmg-banner">
        <span>⚠ 设施结构受损：耐久 <b>${curHpPct}%</b> · 效率 <b>${effPct}%</b></span>
        <button type="button" class="insp-btn warn" id="btnQuickRepair" ${state.caps < VAULT_TEMP_CONFIG.quickRepairCapsCost ? 'disabled' : ''}>紧急抢修 (${VAULT_TEMP_CONFIG.quickRepairCapsCost} 💰)</button>
      </div>`;
    }
    if (room.aged) {
      const hasRepCtr = state.rooms.some(rm => rm.type === 'repair' && isRoomPoweredNow(rm));
      const agedPct = Math.round(room.agedProg || 0);
      const maintCd = (room.manualMaintCd || 0) > 0.05;
      html += `<div class="insp-aged-banner">
        <span>⚙ 设备老化（效率 -20%${!hasRepCtr && agedPct > 0 ? ` · ${agedPct}%` : ''}）</span>
        ${hasRepCtr
          ? `<button type="button" class="insp-btn" id="btnAssignAgedMaint">指派维护</button>`
          : `<button type="button" class="insp-btn" id="btnManualMaint" ${maintCd ? 'disabled' : ''}>${maintCd ? '维护中…' : '临时维护（免费）'}</button>`}
      </div>`;
    }
    const inspTrashCnt = Math.max(0, Math.min(3, Math.floor(room.trashCount || 0)));
    if (inspTrashCnt > 0) {
      const hasRecCtr = state.rooms.some(rm => rm.type === 'recycling' && isRoomPoweredNow(rm));
      const cleanCd = (room.manualCleanCd || 0) > 0.05;
      html += `<div class="insp-trash-banner">
        <span>🗑 生活垃圾 ${inspTrashCnt}/3${inspTrashCnt >= OPS_MAINT_CONFIG.trashHappyPenaltyThreshold ? '（舒适度下降）' : ''}</span>
        ${hasRecCtr
          ? `<button type="button" class="insp-btn" id="btnAssignTrashClean">指派清理</button>`
          : `<button type="button" class="insp-btn" id="btnManualClean" ${cleanCd ? 'disabled' : ''}>${cleanCd ? '清理中…' : '手动清理（-1档）'}</button>`}
      </div>`;
    }
    const renderCrewBlock = (withStat) => {
      if (room.type === 'medbay') {
        const patCap = getRoomMaxOccupants(room, 'patient');
        const patCount = countRoomOccupantsLive(room, 'patient');
        const wkCount = countRoomOccupantsLive(room, 'worker');
        const arrow = inspectorCrewExpanded ? '▴' : '▾';
        const smartFull = wkCount >= maxW;
        const smartLbl = smartFull ? '编制已满' : (cfg.stat ? `智能配岗(${cfg.stat})` : '智能配岗');
        const smartBtn = `<button type="button" class="insp-smart-btn" id="btnInspSmartAssign" ${smartFull ? 'disabled' : ''}>${vt.icon('sparkles')} ${smartLbl}</button>`;
        const wkChips = (inspectorCrewExpanded && workers.length)
          ? `<div class="dweller-chips">${workers.map(d => `<div class="dw-chip" data-dw="${d.id}">${vt.icon('user')} ${d.name}${withStat && cfg.stat ? ` (${effStat(d, cfg.stat)})` : ''}</div>`).join('')}</div>`
          : (inspectorCrewExpanded ? `<div style="font-size:10.5px;color:var(--muted);margin-top:4px">当前无在岗医护</div>` : '');
        const patChips = (inspectorCrewExpanded && medPatients.length)
          ? `<div class="dweller-chips">${medPatients.map(d => `<div class="dw-chip" data-dw="${d.id}">${vt.icon('syringe')} ${d.name} (${Math.round((d.hp / Math.max(1, d.maxHp)) * 100)}%)</div>`).join('')}</div>`
          : (inspectorCrewExpanded ? `<div style="font-size:10.5px;color:var(--muted);margin-top:4px">当前无就诊病人</div>` : '');
        const patFullHint = patCount >= patCap ? ' · 已满，等待空床' : '';
        return `<div class="insp-crew-wrap">
          <div class="insp-crew-row"><button type="button" class="insp-crew-toggle" id="btnInspCrewToggle"><span>${vt.icon('users')} 工作者 ${wkCount}/${maxW}</span><span>${arrow}</span></button>${smartBtn}</div>
          ${wkChips}
          <div class="insp-crew-row" style="margin-top:5px"><div class="insp-crew-subpill">${vt.icon('medkit')} 病人 ${patCount}/${patCap}${patFullHint}</div></div>
          ${patChips}
        </div>`;
      }
      if (maxW <= 0 && !workers.length) return '';
      const arrow = inspectorCrewExpanded ? '▴' : '▾';
      const canSmart = room.type !== 'elevator' && maxW > 0;
      const occRole = room.type === 'bathhouse' ? 'bather' : (room.type === 'diner' ? 'diner' : (room.type === 'quarters' ? 'sleep' : 'worker'));
      const occCap = getRoomMaxOccupants(room, occRole);
      const occCount = countRoomOccupantsLive(room, occRole);
      const occLabel = room.type === 'bathhouse' ? '沐浴占用' : (room.type === 'diner' ? '就餐占用' : (room.type === 'quarters' ? '入住人数' : '人员'));
      const occFull = occCount >= occCap;
      const smartFull = workers.length >= maxW;
      const smartLbl = smartFull ? '编制已满' : (cfg.stat ? `智能配岗(${cfg.stat})` : '智能配岗');
      const smartBtn = canSmart
        ? `<button type="button" class="insp-smart-btn" id="btnInspSmartAssign" ${smartFull ? 'disabled' : ''}>${vt.icon('sparkles')} ${smartLbl}</button>`
        : '';
      const chips = (inspectorCrewExpanded && workers.length)
        ? `<div class="dweller-chips">${workers.map(d => {
            const extra = withStat && cfg.stat ? ` (${effStat(d, cfg.stat)})` : (d.detained ? ' [囚]' : '');
            return `<div class="dw-chip" data-dw="${d.id}">${vt.icon('user')} ${d.name}${extra}</div>`;
          }).join('')}</div>`
        : (inspectorCrewExpanded ? `<div style="font-size:10.5px;color:var(--muted);margin-top:5px">当前房间暂无进驻居民</div>` : '');
      const fullHint = (occFull && (room.type === 'bathhouse' || room.type === 'diner' || room.type === 'quarters')) ? ' · 已满，等待空位' : '';
      return `<div class="insp-crew-wrap"><div class="insp-crew-row"><button type="button" class="insp-crew-toggle" id="btnInspCrewToggle"><span>${vt.icon('users')} ${occLabel} ${occCount}/${occCap}${fullHint}</span><span>${arrow}</span></button>${smartBtn}</div>${chips}</div>`;
    };

    if (cfg.produces) {
      const isStream = isStreamRoomType(room.type);
      const isDiner = room.type === 'diner';
      const prodIco = cfg.produces === 'power' ? vt.icon('bolt') : cfg.produces === 'food' ? vt.icon('utensils') : cfg.produces === 'water' ? vt.icon('droplet') : cfg.produces === 'stim' ? vt.icon('syringe') : vt.icon('radiation');
      const liveProdH = getRoomProdPerHourLive(room);
      html += `<div class="insp-stats">
        <div class="insp-stat">${isStream ? '实时产率' : (isDiner ? '烹饪产率' : '单次产出')}<b>${isStream || isDiner ? `${liveProdH.toFixed(1)}/h` : getRoomYield(room)} ${prodIco}</b></div>
        <div class="insp-stat">功耗<b>${renderDrainChip('power', pDrain)}</b></div>
        ${wDrain > 0 ? `<div class="insp-stat">水耗<b>${renderDrainChip('water', wDrain)}</b></div>` : ''}
        ${!isStream ? `<div class="insp-stat">极速风险<b>${Math.round(room.rushRisk)}%</b></div>` : ''}
      </div>`;
      html += renderCrewBlock(true);
      if (room.type === 'diner') {
        const mat = coreRules.ensureMaterials(state);
        const ratio = coreRules.getDinerRawFoodRatio(room.level || 1);
        html += `<div class="insp-stats" style="margin-bottom:6px">
          <div class="insp-stat">初级食材库存<b>${Math.floor(mat.rawFood)} 份</b></div>
          <div class="insp-stat">烹饪转化比<b>1→${ratio} 粮</b></div>
        </div>
        <div class="insp-btns" style="margin-bottom:6px">
          <button class="insp-btn warn" id="btnEatRawFood" ${mat.rawFood < 1 ? 'disabled' : ''}>${vt.icon('leaf')} 应急生食 (1食材→+3粮 · 心情-2)</button>
        </div>`;
      }
      const showTopRow = (!isAutoBankRoomType(room.type) && room.ready) || !isStream;
      if (showTopRow) {
        html += `<div class="insp-btns">`;
        if (!isAutoBankRoomType(room.type) && room.ready) html += `<button class="insp-btn" id="btnInspCollect">${vt.icon('sparkles')} 收集</button>`;
        if (!isStream) html += `<button class="insp-btn warn" id="btnInspRush">${vt.icon('bolt')} 极速生产</button>`;
        html += `</div>`;
      }
      html += `<div class="insp-foot-row${canBreaker ? '' : ' single'}">`;
      if (canBreaker) html += `<button class="insp-btn ${room.manualOff ? '' : 'danger'}" id="btnInspBreaker">${vt.icon('bolt')} ${room.manualOff ? '合闸供电' : '拉闸断电'}</button>`;
      html += `<button class="insp-btn danger" id="btnInspDestroy">拆除</button></div>`;
    } else if (room.type === 'door') {
      const visitors = state.dwellers.filter(d => d.status === 'door');
      const mat = coreRules.ensureMaterials(state);
      const defSum = coreRules.getDoorDefenseSummary(room, mat, room.incident?.type);
      const availWeapons = (state.invWeapons || []).filter(id => id && id !== 'fist');
      const uniqueInv = [...new Set(availWeapons)];
      const invCounts = availWeapons.reduce((acc, id) => { acc[id] = (acc[id] || 0) + 1; return acc; }, {});

      html += `<div class="insp-stats">
        <div class="insp-stat">门口等待 / 废土<br/><b>${visitors.length} / ${state.dwellers.filter(d=>d.status==='wasteland').length} 人</b></div>
        <div class="insp-stat">当前功耗<br/><b>${renderDrainChip('power', pDrain)}</b></div>
        <div class="insp-stat">开火峰值<br/><b>${renderDrainChip('power', defSum.fullLoadPower)}</b></div>
        <div class="insp-stat">自动火力 (${defSum.mountedCount}/${defSum.maxSlots})<br/><b>攻${defSum.totalAtk} · ${defSum.combinedDps.toFixed(1)} DPS</b></div>
      </div>`;

      html += `<div class="door-def-box">
        <div class="door-def-hdr"><span>${vt.icon('shield')} 自动防卫武器挂载</span><span class="door-def-sub">${(room.level || 1) >= 3 ? 'Lv.3 双武器已解锁' : `当前单槽 · 升至 Lv.3 解锁双武器`}</span></div>`;
      for (let sIdx = 0; sIdx < defSum.maxSlots; sIdx++) {
        const slot = defSum.slots[sIdx] || null;
        const wpObj = slot ? getWeapon(slot.id) : null;
        const ammoTag = !slot
          ? ''
          : (!slot.ammoKind
              ? '<span class="door-ammo ok">免弹药</span>'
              : (slot.ammoAvailable
                  ? `<span class="door-ammo ok">${slot.ammoKind === 'ammo9mm' ? '9mm' : '5.56mm'} 充足</span>`
                  : `<span class="door-ammo warn">缺弹 55%</span>`));
        const optHtml = uniqueInv.map(wid => {
          const w = getWeapon(wid);
          return `<option value="${wid}">${w.icon}${w.name} (攻${w.dmg} · ${w.atkType} · ${invCounts[wid]}件)</option>`;
        }).join('');
        html += `<div class="door-slot-card ${slot ? 'armed' : 'empty'}">
          <div class="door-slot-top">
            <b>武器槽 #${sIdx + 1} · ${wpObj ? `${wpObj.icon}${wpObj.name}` : '未挂载'}</b>
            ${ammoTag}
          </div>
          ${slot ? `<div class="door-slot-stats">攻 ${slot.atk} · 速 ${slot.atkSpeed}/s · ${slot.atkType} · ${slot.rangeType} · 暴击 ${slot.critRate}%/${slot.critDmg}%</div>` : `<div class="door-slot-stats">挂载仓库武器后，敌军入侵大门时将自动开火反击</div>`}
          <div class="door-slot-actions">
            ${uniqueInv.length ? `<select class="door-wp-sel" data-door-sel="${sIdx}">${optHtml}</select><button type="button" class="insp-btn" data-door-mount="${sIdx}">${slot ? '替换' : '挂载'}</button>` : `<span class="door-empty-hint">仓库无可用武器</span>`}
            ${slot ? `<button type="button" class="insp-btn danger" data-door-unmount="${sIdx}">卸下</button>` : ''}
          </div>
        </div>`;
      }
      if ((room.level || 1) < 3) {
        html += `<div class="door-slot-card locked"><b>武器槽 #2 · 尚未解锁</b><div class="door-slot-stats">将避难所大门升级至 Lv.3 即可解锁双武器同时自动开火！</div></div>`;
      }
      html += `</div>`;

      html += renderCrewBlock(false);
      if (visitors.length) html += `<div class="insp-btns">` + visitors.map(v => `<button class="insp-btn" data-accept="${v.id}">接收 ${v.name}</button>`).join('') + `</div>`;
      html += `<div class="insp-btns" style="margin-top:6px"><button class="insp-btn warn" id="btnOpenWaste">${vt.icon('compass')} 派遣废土探险</button><button class="insp-btn" id="btnOpenForecourt">${vt.icon('truck')} 空地协同</button></div>`;
    } else {
      html += `<div class="insp-stats">
        <div class="insp-stat">功耗<b>${renderDrainChip('power', pDrain)}</b></div>
        ${wDrain > 0 ? `<div class="insp-stat">水耗<b>${renderDrainChip('water', wDrain)}</b></div>` : ''}
      </div>`;
      html += renderCrewBlock(false);
      if (room.type === 'radio') {
        const g = state.radioGacha || coreRules.createDefaultRadioGacha();
        const mat = coreRules.ensureMaterials(state);
        const rWorkers = workers.filter(d => !d.downed && !d.detained);
        const odds = coreRules.computeRadioGachaOdds(room, rWorkers, radioComputeBoost && mat.computeUnit >= RADIO_GACHA_CONFIG.computeBoostCost);
        const gCd = Math.ceil(g.cooldownSec || 0);
        const canRadioPull = rPowered && !room.manualOff && rWorkers.length > 0 && gCd <= 0;
        const cd = Math.ceil(state.caravanCooldownSec || 0);
        const cdHrs = (cd / HOUR_DURATION_SEC).toFixed(1);
        const dis = cd > 0 || state.caps < CARAVAN_COST_CAPS;
        const histHtml = (g.history || []).slice(0, 4).map(h => {
          const lbl = h.outcome === 'legend' ? `<span style="color:#facc15">传说 ${h.dwellerName}</span>` : h.outcome === 'rare' ? `<span style="color:#38bdf8">稀有 ${h.dwellerName}</span>` : h.outcome === 'common' ? `<span style="color:#4ade80">普通 ${h.dwellerName}</span>` : `<span style="color:#94a3b8">无人回应</span>`;
          return `<div class="gacha-log-row"><span>D${h.day} ${h.timeText}</span>${lbl}</div>`;
        }).join('');
        html += `<div class="gacha-box">
          <div class="gacha-hdr">${vt.icon('signal')} 无线电招募信号 <span class="gacha-pity">失败保底 ${g.failStreak || 0}/${RADIO_GACHA_CONFIG.failStreakPity} · 稀有保底 ${g.rarePityCounter || 0}/${RADIO_GACHA_CONFIG.rarePityLimit}</span></div>
          <div class="gacha-odds">无人回应 ${(odds.fail * 100).toFixed(0)}% · 普通 ${(odds.common * 100).toFixed(0)}% · 稀有 ${(odds.rare * 100).toFixed(0)}% · 传说 ${(odds.legend * 100).toFixed(1)}%</div>
          <label class="gacha-boost"><input type="checkbox" id="chkRadioBoost" ${radioComputeBoost ? 'checked' : ''} ${mat.computeUnit < RADIO_GACHA_CONFIG.computeBoostCost ? 'disabled' : ''}/> 算力降噪（-2 算力单元，失联率 -10%，当前 ${Math.floor(mat.computeUnit)}）</label>
          <div class="insp-btns" style="margin-top:5px">
            <button class="insp-btn warn" id="btnGacha1" ${(!canRadioPull || state.caps < RADIO_GACHA_CONFIG.singleCost) ? 'disabled' : ''}>${vt.icon('signal')} 短波单抽 (${RADIO_GACHA_CONFIG.singleCost}${gCd > 0 ? ` · ${gCd}s` : ''})</button>
            <button class="insp-btn" id="btnGacha5" ${(!canRadioPull || state.caps < RADIO_GACHA_CONFIG.multiCost) ? 'disabled' : ''}>${vt.icon('sparkles')} 五连阵列 (${RADIO_GACHA_CONFIG.multiCost})</button>
          </div>
          ${histHtml ? `<div class="gacha-logs">${histHtml}</div>` : ''}
        </div>
        <div class="insp-btns" style="margin-bottom:6px">
          <button class="insp-btn" id="btnCaravanFood" ${dis ? 'disabled' : ''}>${vt.icon('utensils')} 空投粮 +${CARAVAN_SUPPLY_AMOUNT} (${CARAVAN_COST_CAPS}盖${cd > 0 ? ` · ${cdHrs}h` : ''})</button>
          <button class="insp-btn" id="btnCaravanWater" ${dis ? 'disabled' : ''}>${vt.icon('droplet')} 空投水 +${CARAVAN_SUPPLY_AMOUNT} (${CARAVAN_COST_CAPS}盖${cd > 0 ? ` · ${cdHrs}h` : ''})</button>
        </div>
        <div class="insp-btns" style="margin-bottom:6px">
          <button class="insp-btn warn" id="btnOpenForecourtBay">${vt.icon('truck')} 前往装卸区商队补给</button>
        </div>`;
      } else if (room.type === 'farm') {
        const mat = coreRules.ensureMaterials(state);
        const maxM = coreRules.getMaxMaterials(state);
        const specTxt = room.level >= 3 ? '红紫光 (2.25×)' : room.level === 2 ? '红蓝光 (1.55×)' : '白光 (1.0×)';
        const rawH = rPowered ? coreRules.getFarmRawFoodPerHour(room, state.dwellers) : 0;
        const farmStateTxt = room.wilted
          ? '<span style="color:#f87171">枯萎需消杀</span>'
          : (room.mode === 'sanitize'
              ? '消杀中'
              : (pCtx.rawFoodFull
                  ? '<span style="color:#94a3b8">满仓休眠</span>'
                  : (pCtx.waterZero
                      ? '<span style="color:#f87171">缺水停机</span>'
                      : (rPowered ? (activeW > 0 ? '有人照料栽培' : '全自动栽培中') : '已断电'))));
        html += `<div class="insp-stats" style="margin-bottom:6px">
          <div class="insp-stat">光谱等级<b>${specTxt}</b></div>
          <div class="insp-stat">食材产率<b>${rawH.toFixed(1)}/h</b></div>
          <div class="insp-stat">初级食材<b>${Math.floor(mat.rawFood)}/${maxM.rawFood}</b></div>
          <div class="insp-stat">作物状态<b>${farmStateTxt}</b></div>
        </div>
        <div class="insp-btns" style="margin-bottom:6px">
          <button class="insp-btn ${room.mode === 'sanitize' ? 'warn' : ''}" id="btnFarmMode">${vt.icon('leaf')} ${room.mode === 'sanitize' ? '切回栽培' : '维护消杀'}</button>
        </div>`;
      } else if (room.type === 'bathhouse') {
        const hyg = Math.round(room.hygiene ?? 100);
        const bCap = getRoomMaxOccupants(room, 'bather');
        const bOcc = countRoomOccupantsLive(room, 'bather');
        html += `<div class="insp-stats" style="margin-bottom:6px">
          <div class="insp-stat">卫生度<b>${hyg}%</b></div>
          <div class="insp-stat">使用状态<b>${room.mode === 'clean' ? '清洁消毒 (58°C)' : (bOcc >= bCap ? `已满 (${bOcc}/${bCap}) · 等待空位` : (bOcc > 0 ? `洗浴中 (${bOcc}/${bCap})` : `空闲 (${bOcc}/${bCap})`))}</b></div>
        </div>
        <div class="insp-btns" style="margin-bottom:6px">
          <button class="insp-btn ${room.mode === 'clean' ? 'warn' : ''}" id="btnBathMode">${vt.icon('bath')} ${room.mode === 'clean' ? '恢复开放' : '清洁消毒'}</button>
        </div>`;
      } else if (room.type === 'prison') {
        const prisoners = state.dwellers.filter(d => d.detained && d.roomId === room.id);
        html += `<div class="insp-stats" style="margin-bottom:6px">
          <div class="insp-stat">关押人数<b>${prisoners.length} / ${room.width || 1}</b></div>
          <div class="insp-stat">安防模式<b>${room.mode === 'lockdown' ? '禁闭封锁 (+25%电)' : '常规看守'}</b></div>
        </div>
        <div class="insp-btns" style="margin-bottom:6px">
          <button class="insp-btn ${room.mode === 'lockdown' ? 'danger' : ''}" id="btnPrisonMode">${vt.icon('bars')} ${room.mode === 'lockdown' ? '解除封锁' : '禁闭封锁'}</button>
          ${(room.width || 1) >= 3 ? `<button class="insp-btn warn" id="btnPrisonInterrogate" ${!prisoners.length ? 'disabled' : ''}>${vt.icon('signal')} 审讯情报</button>` : ''}
        </div>
        ${prisoners.length ? `<div class="insp-btns" style="margin-bottom:6px">${prisoners.map(p => `<button class="insp-btn" data-release="${p.id}">释放 ${p.name}</button>`).join('')}</div>` : ''}`;
      } else if (room.type === 'armory') {
        const mat = coreRules.ensureMaterials(state);
        const focus = room.armoryFocus || 'balanced';
        html += `<div class="insp-stats" style="margin-bottom:6px">
          <div class="insp-stat">模式<b>${room.mode === 'alert' ? '战备警戒 (+15%防)' : '开放训练'}</b></div>
          <div class="insp-stat">9mm 弹药<b>${Math.floor(mat.ammo9mm)} 发</b></div>
        </div>
        <div class="insp-btns" style="margin-bottom:6px">
          <button class="insp-btn ${focus === 'balanced' ? 'warn' : ''}" data-afocus="balanced">均衡 P+A</button>
          <button class="insp-btn ${focus === 'P' ? 'warn' : ''}" data-afocus="P">专注感知 P</button>
          <button class="insp-btn ${focus === 'A' ? 'warn' : ''}" data-afocus="A">专注敏捷 A</button>
          <button class="insp-btn ${room.mode === 'alert' ? 'danger' : ''}" id="btnArmoryMode">${room.mode === 'alert' ? '解除警戒' : '战备警戒'}</button>
          ${(room.width || 1) >= 3 ? `<button class="insp-btn ${room.liveFire ? 'warn' : ''}" id="btnArmoryLiveFire">${room.liveFire ? '关闭实弹' : '实弹靶道 (1.8×P)'}</button>` : ''}
        </div>`;
      } else if (room.type === 'recycling') {
        const mat = coreRules.ensureMaterials(state);
        const rec = coreRules.getRecyclingRates(room, state.dwellers);
        const scrapWeapons = (state.invWeapons || []).filter(id => id !== 'fist');
        const scrapOutfits = (state.invOutfits || []).filter(id => id !== 'vault');
        html += `<div class="insp-stats" style="margin-bottom:6px">
          <div class="insp-stat">待回收废料<b>${(mat.wasteScrap || 0).toFixed(1)}</b></div>
          <div class="insp-stat">状态 / 产量<b>${room.mode === 'jam' ? '卡料停机!' : `金属+${rec.metalPerHour.toFixed(1)}/h`}</b></div>
        </div>
        <div class="insp-btns" style="margin-bottom:6px">
          ${room.mode === 'jam' ? `<button class="insp-btn warn" id="btnRecClearJam">${vt.icon('wrench')} 疏通卡料</button>` : `<button class="insp-btn" disabled>自动磁选运转中</button>`}
        </div>
        <div style="font-size:10.5px;color:var(--muted);margin-bottom:3px">方案 B · 多余装备拆解（金属+塑料+瓶盖）</div>
        <div class="scrap-list">
          ${scrapWeapons.slice(0, 6).map(id => `<div class="scrap-row"><span>${getWeapon(id).name}</span><button class="insp-btn danger" data-scrap-w="${id}">拆解</button></div>`).join('')}
          ${scrapOutfits.slice(0, 4).map(id => `<div class="scrap-row"><span>${getOutfit(id).name}</span><button class="insp-btn danger" data-scrap-o="${id}">拆解</button></div>`).join('')}
          ${(!scrapWeapons.length && !scrapOutfits.length) ? `<div style="font-size:10.5px;color:#64748b">仓库暂无可拆解的多余装备。</div>` : ''}
        </div>`;
      } else if (room.type === 'workshop') {
        const mat = coreRules.ensureMaterials(state);
        const activeRecipe = WORKSHOP_RECIPES.find(x => x.id === (room.craftRecipeId || 'ammo9mm')) || WORKSHOP_RECIPES[0];
        const pct = activeRecipe && room.craftActive ? Math.min(100, Math.round(((room.craftProgress || 0) / (activeRecipe.hours * HOUR_DURATION_SEC)) * 100)) : 0;
        const activeInfo = coreRules.getWorkshopMissingCostInfo(activeRecipe, {
          roomLevel: room.level || 1,
          roomWidth: room.width || 1,
          powered: isRoomGridPoweredNow(room),
          workerCount: activeW,
          materials: mat,
          caps: state.caps,
          btc: state.btc || 0,
        });
        html += `<div class="insp-stats" style="margin-bottom:6px">
          <div class="insp-stat">当前制造<b id="inspWorkshopStatus">${activeRecipe.name} ${room.craftActive ? `${pct}%` : `(${activeInfo.shortText})`}</b></div>
          <div class="insp-stat">金属 / 塑料<b id="inspWorkshopMat">${mat.scrapMetal.toFixed(1)} / ${mat.recycledPlastic.toFixed(1)}</b></div>
        </div>
        <div class="insp-btns" style="margin-bottom:4px">
          <button class="insp-btn ${room.mode === 'overdrive' ? 'danger' : ''}" id="btnWorkshopOD">${room.mode === 'overdrive' ? '关闭赶工 (2.6×)' : '全速赶工 (耗电1.6×)'}</button>
        </div>
        <div class="craft-list">
          ${WORKSHOP_RECIPES.map(rec => {
            const recInfo = coreRules.getWorkshopMissingCostInfo(rec, {
              roomLevel: room.level || 1,
              roomWidth: room.width || 1,
              powered: true,
              workerCount: 1,
              materials: mat,
              caps: state.caps,
              btc: state.btc || 0,
            });
            const locked = recInfo.locked;
            const costStr = [
              rec.cost.scrapMetal ? `${rec.cost.scrapMetal}金` : '',
              rec.cost.recycledPlastic ? `${rec.cost.recycledPlastic}塑` : '',
              rec.cost.computeUnit ? `${rec.cost.computeUnit}算` : '',
              rec.cost.caps ? `${rec.cost.caps}盖` : '',
              rec.cost.btc ? `${rec.cost.btc}BTC` : '',
            ].filter(Boolean).join('+');
            const rowCls = [
              'craft-row',
              activeRecipe.id === rec.id ? 'active' : '',
              !locked && recInfo.canAfford ? 'craft-ready' : (!locked && recInfo.nearReady ? 'craft-near' : ''),
            ].filter(Boolean).join(' ');
            const gapHtml = (!locked && !recInfo.canAfford && recInfo.missingParts.length > 0)
              ? `<span class="craft-gap">(${recInfo.shortText})</span>`
              : '';
            return `<div class="${rowCls}"><div class="craft-meta"><b>${rec.name}${gapHtml}</b><span class="craft-cost">${costStr} · ${rec.hours}h</span></div><button class="insp-btn" data-craft="${rec.id}" ${locked ? 'disabled' : ''}>${locked ? (rec.minCells && (room.width || 1) < rec.minCells && (room.level || 1) >= rec.minLevel ? `需${rec.minCells}格` : `需Lv.${rec.minLevel}`) : (activeRecipe.id === rec.id ? (room.craftActive ? '制造中' : '已选中') : '切换')}</button></div>`;
          }).join('')}
        </div>`;
      } else if (room.type === 'datacenter') {
        const mat = coreRules.ensureMaterials(state);
        const maxM = coreRules.getMaxMaterials(state);
        const rate = coreRules.getDataCenterComputePerHour(room, state.dwellers);
        html += `<div class="insp-stats" style="margin-bottom:6px">
          <div class="insp-stat">算力库存<b>${mat.computeUnit.toFixed(1)}/${maxM.computeUnit}</b></div>
          <div class="insp-stat">状态 / 速率<b>${room.mode === 'overload' ? '过载 50%!' : `+${rate.toFixed(2)}/h`}</b></div>
        </div>
        <div class="insp-btns" style="margin-bottom:6px">
          <button class="insp-btn ${room.mode === 'overload' ? 'danger' : ''}" id="btnDataOverload">${room.mode === 'overload' ? '解除超频' : '手动超频 (液冷警告)'}</button>
        </div>`;
      } else if (room.type === 'mining') {
        const mat = coreRules.ensureMaterials(state);
        const rate = coreRules.getMiningBtcPerHour(room, state.dwellers, { boost: !!room.computeBoost && mat.computeUnit > 0.1, overheat: room.mode === 'overheat' });
        const exRate = state.btcRate || coreRules.getBtcExchangeRate(state.day || 1);
        html += `<div class="insp-stats" style="margin-bottom:6px">
          <div class="insp-stat">BTC 产出<b>${room.mode === 'overheat' ? '过热45% ' : ''}+${rate.toFixed(5)}/h</b></div>
          <div class="insp-stat">余额 / 汇率<b><span id="inspBtcBal">${Number(state.btc || 0).toFixed(6)}</span> · ${exRate}盖</b></div>
        </div>
        <div class="insp-btns" style="margin-bottom:6px">
          <button class="insp-btn ${room.computeBoost ? 'warn' : ''}" id="btnMineBoost">${room.computeBoost ? '关闭算力协同' : '算力协同 (+35% BTC)'}</button>
          <button class="insp-btn" id="btnOpenBtcPop">${vt.icon('coinBtc')} BTC 交易所</button>
        </div>`;
      } else if (room.type === 'emergency') {
        const incNow = state.rooms.filter(x => x.incident).length;
        html += `<div class="insp-stats" style="margin-bottom:6px">
          <div class="insp-stat">值守状态<b>${incNow > 0 ? `危机驰援中 (${incNow})` : '全所巡逻待命'}</b></div>
          <div class="insp-stat">防线减伤<b>${rPowered ? `-${Math.round(VAULT_TEMP_CONFIG.emergencyDmgReduction * 100)}% 伤 · 1.35×输出` : '未通电'}</b></div>
        </div>
        <div class="insp-btns" style="margin-bottom:6px">
          <button class="insp-btn warn" id="btnEmergencyPatrol">${vt.icon('alert')} 立即跨层巡逻</button>
        </div>`;
      } else if (room.type === 'repair') {
        const dmgList = state.rooms.filter(x => x.damaged && !x.incident);
        const targetLabel = dmgList.length ? `${ROOM_TYPES[dmgList[0].type]?.name || '房间'} (${Math.round(dmgList[0].hp ?? 100)}%)` : '全所设施完好';
        html += `<div class="insp-stats" style="margin-bottom:6px">
          <div class="insp-stat">受损待修<b>${dmgList.length} 间</b></div>
          <div class="insp-stat">当前目标<b>${targetLabel}</b></div>
        </div>
        <div class="insp-btns" style="margin-bottom:6px">
          <button class="insp-btn warn" id="btnRepairDispatch" ${dmgList.length === 0 ? 'disabled' : ''}>${vt.icon('wrench')} 立即派修</button>
        </div>`;
      } else if (room.type === 'hvac') {
        const curTemp = coreRules.ensureVaultTempState(state);
        const tSt = coreRules.getVaultTempStatus(curTemp);
        const curOv = room.hvacOverride || 'auto';
        const modeTxt = room.mode === 'heating' ? '供暖中' : (room.mode === 'cooling' ? '散热通风中' : '待机恒温');
        const hClk = dayTimeToClock(state.dayTime || 0, DAY_DURATION_SEC);
        const strataT = coreRules.computeStrataTemps(state, hClk.phase);
        html += `<div class="insp-stats" style="margin-bottom:6px">
          <div class="insp-stat">室内温度<b>${curTemp.toFixed(1)}°C · ${tSt.label}</b></div>
          <div class="insp-stat">当前工况<b>${rPowered ? modeTxt : '已停机'}</b></div>
        </div>
        <div class="insp-desc" style="margin-bottom:6px;font-size:10.5px;color:#93c5fd">地层温差：${strataT.summaryText}${strataT.heatIslands > 0 ? ` · ${strataT.heatIslands} 处热岛` : ''}</div>
        <div class="insp-btns" style="margin-bottom:6px">
          <button class="insp-btn ${curOv === 'auto' ? 'warn' : ''}" data-hvac-ov="auto">自动恒温</button>
          <button class="insp-btn ${curOv === 'heating' ? 'warn' : ''}" data-hvac-ov="heating">强制供暖</button>
          <button class="insp-btn ${curOv === 'cooling' ? 'warn' : ''}" data-hvac-ov="cooling">强制通风</button>
        </div>`;
      }
      html += `<div class="insp-foot-row${canBreaker ? '' : ' single'}">${canBreaker ? `<button class="insp-btn ${room.manualOff ? '' : 'danger'}" id="btnInspBreaker">${vt.icon('bolt')} ${room.manualOff ? '合闸供电' : '拉闸断电'}</button>` : ''}<button class="insp-btn danger" id="btnInspDestroy">拆除</button></div>`;
    }

    body.innerHTML = html; panel.classList.add('show');
    const bC = document.getElementById('btnInspCollect'); if (bC) bC.onclick = () => { collectRoom(room); renderInspector(); };
    const bR = document.getElementById('btnInspRush'); if (bR) bR.onclick = () => rushRoom(room);
    const bBr = document.getElementById('btnInspBreaker'); if (bBr) bBr.onclick = () => {
      room.manualOff = !room.manualOff;
      sfx.click();
      progressQuest('breaker', 1);
      toast(`${cfg.name} 已${room.manualOff ? '拉闸断电' : '合闸复电'}`, room.manualOff ? 'warn' : 'ok');
      renderInspector(); updateUI(); saveGame();
    };
    const bER = document.getElementById('btnEatRawFood'); if (bER) bER.onclick = eatRawFoodEmergency;
    const chkB = document.getElementById('chkRadioBoost'); if (chkB) chkB.onchange = () => { radioComputeBoost = chkB.checked; renderInspector(); };
    const bG1 = document.getElementById('btnGacha1'); if (bG1) bG1.onclick = () => performRadioGachaPull(room, 1, radioComputeBoost);
    const bG5 = document.getElementById('btnGacha5'); if (bG5) bG5.onclick = () => performRadioGachaPull(room, 5, radioComputeBoost);
    const bFM = document.getElementById('btnFarmMode'); if (bFM) bFM.onclick = () => { room.mode = room.mode === 'sanitize' ? 'growing' : 'sanitize'; room.progress = 0; sfx.click(); renderInspector(); updateUI(); saveGame(); };
    const bBM = document.getElementById('btnBathMode'); if (bBM) bBM.onclick = () => { room.mode = room.mode === 'clean' ? 'open' : 'clean'; sfx.click(); renderInspector(); updateUI(); saveGame(); };
    const bPM = document.getElementById('btnPrisonMode'); if (bPM) bPM.onclick = () => { room.mode = room.mode === 'lockdown' ? 'guard' : 'lockdown'; sfx.click(); renderInspector(); updateUI(); saveGame(); };
    const bPI = document.getElementById('btnPrisonInterrogate'); if (bPI) bPI.onclick = () => interrogatePrisoner(room);
    body.querySelectorAll('[data-release]').forEach(b => b.onclick = () => { const d = state.dwellers.find(x => x.id === Number(b.dataset.release)); if (d) releaseDwellerFromPrison(d); renderInspector(); });
    body.querySelectorAll('[data-afocus]').forEach(b => b.onclick = () => { room.armoryFocus = b.dataset.afocus; sfx.click(); renderInspector(); saveGame(); });
    const bAM = document.getElementById('btnArmoryMode'); if (bAM) bAM.onclick = () => { room.mode = room.mode === 'alert' ? 'training' : 'alert'; sfx.click(); renderInspector(); updateUI(); saveGame(); };
    const bLF = document.getElementById('btnArmoryLiveFire'); if (bLF) bLF.onclick = () => { room.liveFire = !room.liveFire; sfx.click(); renderInspector(); saveGame(); };
    const bRJ = document.getElementById('btnRecClearJam'); if (bRJ) bRJ.onclick = () => clearRecyclingJam(room);
    body.querySelectorAll('[data-scrap-w]').forEach(b => b.onclick = () => disassembleGear('weapon', b.dataset.scrapW));
    body.querySelectorAll('[data-scrap-o]').forEach(b => b.onclick = () => disassembleGear('outfit', b.dataset.scrapO));
    const bWO = document.getElementById('btnWorkshopOD'); if (bWO) bWO.onclick = () => { room.mode = room.mode === 'overdrive' ? 'normal' : 'overdrive'; sfx.click(); renderInspector(); updateUI(); saveGame(); };
    body.querySelectorAll('[data-craft]').forEach(b => b.onclick = () => startWorkshopCraft(room, b.dataset.craft));
    const bDO = document.getElementById('btnDataOverload'); if (bDO) bDO.onclick = () => { room.manualOverload = !room.manualOverload; room.mode = room.manualOverload ? 'overload' : 'normal'; sfx.click(); renderInspector(); updateUI(); saveGame(); };
    const bMB = document.getElementById('btnMineBoost'); if (bMB) bMB.onclick = () => { room.computeBoost = !room.computeBoost; if (!room.computeBoost && room.mode === 'boost') room.mode = 'full'; sfx.click(); renderInspector(); updateUI(); saveGame(); };
    const bOB = document.getElementById('btnOpenBtcPop'); if (bOB) bOB.onclick = () => { activeResPopover = 'materials'; renderResPopover('materials'); document.getElementById('resPopover')?.classList.add('show'); };
    const bQR = document.getElementById('btnQuickRepair'); if (bQR) bQR.onclick = () => {
      if (state.caps < VAULT_TEMP_CONFIG.quickRepairCapsCost) return;
      state.caps -= VAULT_TEMP_CONFIG.quickRepairCapsCost;
      room.hp = room.maxHp || 100;
      room.damaged = false;
      const c = roomCenterWorld(room);
      addFloater(c.x, c.y - 16, '抢修完成 100%', '#4ade80');
      sfx.upgrade();
      toast(`${cfg.name} 已完成紧急抢修，恢复 100% 耐久与效率！`, 'ok');
      renderInspector(); updateUI(); saveGame();
    };
    const bAMaint = document.getElementById('btnAssignAgedMaint'); if (bAMaint) bAMaint.onclick = () => {
      const repCrew = state.dwellers.filter(d => d.status === 'vault' && getRoomById(d.homeRoomId)?.type === 'repair' && !d.downed && !d.detained);
      if (!repCrew.length) { toast('维修中心暂无可用人员，请先分配维修工！', 'warn'); return; }
      repCrew.forEach(d => { startDwellerTravel(d, room.id, 'repair'); d.say = '⚙ 赶往维护老化设备'; d.sayTimer = 2.4; });
      sfx.click();
      toast(`已指派 ${repCrew.length} 名维修工前往维护 ${cfg.name}`, 'ok');
      updateUI(); saveGame();
    };
    const bMMaint = document.getElementById('btnManualMaint'); if (bMMaint) bMMaint.onclick = () => {
      const res = coreRules.applyManualMaintainStep(room);
      if (!res.ok) { toast('正在维护中，请稍候…', 'warn'); return; }
      const c = roomCenterWorld(room);
      if (res.completed) {
        addBurst(c.x, c.y, '#4ade80', 12);
        addFloater(c.x, c.y - 16, '✨ 维护完成 100%', '#4ade80');
        sfx.collect();
        toast(`${cfg.name} 临时维护完成，效率已恢复 100%！`, 'ok');
      } else {
        addFloater(c.x, c.y - 14, `⚙ 维护 ${Math.round(res.prog)}%`, '#fef08a');
        sfx.click();
        toast(`临时维护进度 ${Math.round(res.prog)}%（建造维修中心可自动高效维护）`, 'ok');
        setTimeout(() => { if (selectedRoomId === room.id) renderInspector(); }, Math.round(res.cooldownSec * 1000) + 60);
      }
      renderInspector(); updateUI(); saveGame();
    };
    const bATrash = document.getElementById('btnAssignTrashClean'); if (bATrash) bATrash.onclick = () => {
      const recCrew = state.dwellers.filter(d => d.status === 'vault' && getRoomById(d.homeRoomId)?.type === 'recycling' && !d.downed && !d.detained);
      if (!recCrew.length) { toast('回收站暂无可用人员，请先分配回收工！', 'warn'); return; }
      recCrew.forEach(d => { startDwellerTravel(d, room.id, 'cleanup'); d.say = '♻ 赶往清理垃圾'; d.sayTimer = 2.4; });
      sfx.click();
      toast(`已指派 ${recCrew.length} 名回收工前往清理 ${cfg.name}`, 'ok');
      updateUI(); saveGame();
    };
    const bMClean = document.getElementById('btnManualClean'); if (bMClean) bMClean.onclick = () => {
      const res = coreRules.applyManualCleanTrashStep(state, room);
      if (!res.ok) { toast('正在清理中，请稍候…', 'warn'); return; }
      const c = roomCenterWorld(room);
      addFloater(c.x, c.y - 12, `♻ +${res.scrapGained.toFixed(1)} 废料`, '#7dd3fc');
      sfx.collect();
      if (res.remaining <= 0) {
        toast(`${cfg.name} 生活垃圾已清空！获得 ${res.scrapGained.toFixed(1)} 废料`, 'ok');
      } else {
        toast(`已清理 1 档垃圾（剩余 ${res.remaining}/3），获得 ${res.scrapGained.toFixed(1)} 废料`, 'ok');
        setTimeout(() => { if (selectedRoomId === room.id) renderInspector(); }, Math.round(res.cooldownSec * 1000) + 60);
      }
      renderInspector(); updateUI(); saveGame();
    };
    const bEP = document.getElementById('btnEmergencyPatrol'); if (bEP) bEP.onclick = () => {
      const emCrew = state.dwellers.filter(d => d.status === 'vault' && d.homeRoomId === room.id && !d.downed && !d.detained);
      if (!emCrew.length) { toast('应急中心暂无可派遣的驻守人员！', 'warn'); return; }
      emCrew.forEach((d, idx) => {
        const nextId = coreRules.pickNextEmergencyPatrolRoomId(state.rooms, d.roomId, Math.floor(globalT) + d.id + idx);
        if (nextId != null) {
          d._patrolTimer = 0;
          startDwellerTravel(d, nextId, 'patrol');
          d.say = '出发巡逻！';
          d.sayTimer = 2.4;
        }
      });
      sfx.click();
      toast(`已派出 ${emCrew.length} 名应急队员进行跨层巡逻`, 'ok');
      updateUI(); saveGame();
    };
    const bRD = document.getElementById('btnRepairDispatch'); if (bRD) bRD.onclick = () => {
      const dmg = state.rooms.filter(x => x.damaged && !x.incident);
      if (!dmg.length) { toast('当前避难所设施均完好无损！', 'ok'); return; }
      const repCrew = state.dwellers.filter(d => d.status === 'vault' && d.homeRoomId === room.id && !d.downed && !d.detained);
      if (!repCrew.length) { toast('维修中心暂无可派遣的维修人员！', 'warn'); return; }
      repCrew.forEach((d, idx) => {
        const target = dmg[idx % dmg.length];
        startDwellerTravel(d, target.id, 'repair');
        d.say = '立即赶往抢修！';
        d.sayTimer = 2.4;
      });
      sfx.click();
      toast(`已调派 ${repCrew.length} 名维修工前往抢修`, 'ok');
      updateUI(); saveGame();
    };
    body.querySelectorAll('[data-hvac-ov]').forEach(b => b.onclick = () => {
      room.hvacOverride = b.dataset.hvacOv;
      const pSet = new Set(state.rooms.filter(rm => isRoomPoweredNow(rm)).map(rm => rm.id));
      const simClkNow = dayTimeToClock(state.dayTime || 0, DAY_DURATION_SEC);
      coreRules.stepVaultTemperature(state, 0, { phase: simClkNow.phase, rooms: state.rooms, dwellers: state.dwellers, poweredRoomIds: pSet });
      sfx.click();
      toast(`温控室已切换为「${b.textContent}」`, 'ok');
      renderInspector(); updateUI(); saveGame();
    });
    const bCF = document.getElementById('btnCaravanFood'); if (bCF) bCF.onclick = () => callCaravanSupply('food');
    const bCW = document.getElementById('btnCaravanWater'); if (bCW) bCW.onclick = () => callCaravanSupply('water');
    const bFC = document.getElementById('btnOpenForecourt'); if (bFC) bFC.onclick = () => { closeInspector(); openForecourtModal('loading'); };
    const bFCB = document.getElementById('btnOpenForecourtBay'); if (bFCB) bFCB.onclick = () => { closeInspector(); openForecourtModal('loading'); };
    const bU = document.getElementById('btnInspUpgrade'); if (bU) bU.onclick = () => upgradeRoom(room);
    const bD = document.getElementById('btnInspDestroy'); if (bD) bD.onclick = () => destroyRoom(room);
    const bW = document.getElementById('btnOpenWaste'); if (bW) bW.onclick = () => { closeInspector(); openWasteModal(); };
    const bE3D = document.getElementById('btnInspElev3D'); if (bE3D) bE3D.onclick = () => { closeInspector(); openElev3DModal(room.id); };
    body.querySelectorAll('[data-door-mount]').forEach(b => b.onclick = () => {
      const sIdx = Number(b.dataset.doorMount);
      const sel = body.querySelector(`[data-door-sel="${sIdx}"]`);
      if (sel && sel.value) mountDoorWeapon(room, sIdx, sel.value);
    });
    body.querySelectorAll('[data-door-unmount]').forEach(b => b.onclick = () => {
      unmountDoorWeapon(room, Number(b.dataset.doorUnmount));
    });
    body.querySelectorAll('[data-accept]').forEach(b => b.onclick = () => { const v = state.dwellers.find(x => x.id === Number(b.dataset.accept)); if (v) acceptVisitor(v); renderInspector(); });
    const bCrew = document.getElementById('btnInspCrewToggle');
    if (bCrew) bCrew.onclick = () => {
      sfx.click();
      inspectorCrewExpanded = !inspectorCrewExpanded;
      renderInspector();
    };
    const bSmart = document.getElementById('btnInspSmartAssign');
    if (bSmart) bSmart.onclick = () => {
      const statKey = cfg.stat || null;
      const roomWorkerCounts = new Map();
      state.dwellers.forEach(dw => {
        if (dw.status === 'vault' && dw.roomId != null) {
          roomWorkerCounts.set(dw.roomId, (roomWorkerCounts.get(dw.roomId) || 0) + 1);
        }
      });
      const cands = state.dwellers.map(dw => {
        const rm = dw.roomId != null ? getRoomById(dw.roomId) : null;
        const sumSpecial = dw.special ? Object.values(dw.special).reduce((a, v) => a + Number(v || 0), 0) : 10;
        return {
          id: dw.id,
          name: dw.name,
          status: dw.status,
          roomId: dw.roomId ?? null,
          roomType: rm ? rm.type : null,
          roomPriority: rm ? coreRules.getRoomPriority(rm.type) : 3,
          isSoleWorkerInRoom: rm ? (roomWorkerCounts.get(rm.id) || 0) <= 1 : false,
          detained: dw.detained,
          downed: dw.downed,
          hp: dw.hp,
          maxHp: dw.maxHp,
          statValue: statKey ? effStat(dw, statKey) : Math.round(sumSpecial / 7),
        };
      });
      const res = pickSmartAssignDwellers(cands, room.id, workers.length, maxW, statKey);
      if (!res.picked.length) {
        toast(res.summary, 'warn');
        return;
      }
      res.picked.forEach(p => {
        const targetDw = state.dwellers.find(x => x.id === p.id);
        if (targetDw) startDwellerTravel(targetDw, room.id, 'manual');
      });
      sfx.upgrade();
      toast(`已为「${cfg.name}」智能配岗：${res.summary}`, 'ok');
      inspectorCrewExpanded = true;
      updateUI();
      renderInspector();
      saveGame();
    };
    body.querySelectorAll('[data-dw]').forEach(c => c.onclick = () => {
      const d = state.dwellers.find(x => x.id === Number(c.dataset.dw));
      if (!d) return;
      sfx.click(); closeInspector(); openDwellerCard(d.id);
    });
  }

  let dwellerFilter = 'all';
  let dwellerSort = 'default';

  function renderDwellerModal() {
    const body = document.getElementById('dwellerList');
    if (!body || !state) return;
    const all = state.dwellers.map(d => ({ ...d, _raw: d, power: getCombatStats(d).atk }));
    const cntAll = all.length;
    const cntVault = all.filter(d => d.status === 'vault').length;
    const cntDoor = all.filter(d => d.status === 'door').length;
    const cntOut = all.filter(d => d.status === 'wasteland').length;
    const cntInj = all.filter(d => d.status === 'vault' && (d.hp < Math.max(1, d.maxHp) * 0.95 || (d.rad || 0) > 5 || (d.missedMeals || 0) >= 2)).length;

    const shown = filterAndSortDwellers(all, dwellerFilter, dwellerSort);
    const fMeta = [
      { id: 'all', label: `全部 (${cntAll})` },
      { id: 'vault', label: `避难所 (${cntVault})` },
      { id: 'door', label: `门口 (${cntDoor})` },
      { id: 'wasteland', label: `废土 (${cntOut})` },
      { id: 'injured', label: `待处理 (${cntInj})` },
    ];
    const sMeta = [
      { id: 'default', label: '综合' },
      { id: 'level', label: '等级' },
      { id: 'power', label: '战力' },
      { id: 'hp', label: '低血优先' },
    ];

    const cardsHtml = shown.map(item => {
      const d = item._raw;
      const r = getRoomById(d.roomId);
      const w = getWeapon(d.weapon), o = getOutfit(d.outfit);
      const actKey = d.scheduleActivity || 'work';
      const actMeta = SCHEDULE_ACTIVITIES[actKey] || SCHEDULE_ACTIVITIES.work;
      const loc = d.status === 'door'
        ? `${vt.icon('door')} 门口`
        : d.status === 'wasteland'
          ? `${vt.icon('compass')} 废土`
          : (r ? `${vt.room(r.type)} ${ROOM_TYPES[r.type].name}` : '闲置');
      const schedTag = d.status === 'vault' && d.sleeping ? '·休' : (d.status === 'vault' && actKey !== 'work' ? `·${actMeta.label.slice(0, 1)}` : '');
      const hpPct = clamp((d.hp / Math.max(1, d.maxHp || 100)) * 100, 0, 100);
      const spHtml = ['S', 'P', 'E', 'C', 'I', 'A'].map(k => `<span class="dw-sp-cell">${k}<b>${effStat(d, k)}</b></span>`).join('');
      const cls = `dw-card${d.legend ? ' is-legend' : ''}${d.status === 'door' ? ' is-door' : ''}${d.status === 'wasteland' ? ' is-out' : ''}`;
      return `<div class="${cls}" data-dwcard="${d.id}">
        <div class="dw-card-main">
          ${renderDwellerMiniAvatar(d)}
          <div class="dw-card-info">
            <div class="dw-card-top">
              <span class="dw-name" style="color:${d.legend ? '#facc15' : (d.gender === 'M' ? '#93c5fd' : '#f9a8d4')}">${d.legend ? '★' : (d.gender === 'M' ? '♂' : '♀')} ${d.name}<span class="dw-lv">Lv.${d.level}</span></span>
              <span class="dw-loc-badge">${loc}${schedTag}</span>
            </div>
            <div class="dw-hp-row">
              <div class="dw-hp-track"><div class="dw-hp-fill${hpPct < 45 ? ' low' : ''}" style="width:${hpPct}%"></div></div>
              <span>${Math.round(d.hp)}/${d.maxHp}</span>
              ${(d.missedMeals || 0) >= 2 ? `<b style="color:#f87171">饿${d.missedMeals}</b>` : ''}
            </div>
            <div class="dw-special-strip">${spHtml}</div>
            <div class="dw-gear-line">${vt.gear('weapon', w.id)} ${w.name} · ${vt.gear('outfit', o.id)} ${o.name}</div>
          </div>
        </div>
        <div class="dw-actions">
          ${d.status === 'door' ? `<button type="button" class="insp-btn" data-act="accept" data-did="${d.id}">接收</button>` : ''}
          ${d.status === 'vault' ? `<button type="button" class="insp-btn warn" data-act="gear" data-did="${d.id}">档案/装备</button>` : ''}
          ${d.status === 'vault' && (d.hp < d.maxHp * 0.95 || d.rad > 5) ? `<button type="button" class="insp-btn" data-act="heal" data-did="${d.id}">治疗</button>` : ''}
          ${d.status === 'vault' ? `<button type="button" class="insp-btn" data-act="pick" data-did="${d.id}">调派</button>` : ''}
        </div>
      </div>`;
    }).join('') || `<div class="dw-empty">当前筛选条件下暂无居民</div>`;

    body.innerHTML = `
      <div class="dw-toolbar">
        <div class="dw-filters">${fMeta.map(f => `<button type="button" class="dw-pill${dwellerFilter === f.id ? ' active' : ''}" data-dwf="${f.id}">${f.label}</button>`).join('')}</div>
        <div class="dw-sorts">${sMeta.map(s => `<button type="button" class="dw-sort-btn${dwellerSort === s.id ? ' active' : ''}" data-dws="${s.id}">${s.label}</button>`).join('')}</div>
      </div>
      <div class="dw-grid">${cardsHtml}</div>
    `;

    body.querySelectorAll('[data-dwf]').forEach(b => b.onclick = () => {
      sfx.click(); dwellerFilter = b.dataset.dwf; renderDwellerModal();
    });
    body.querySelectorAll('[data-dws]').forEach(b => b.onclick = () => {
      sfx.click(); dwellerSort = b.dataset.dws; renderDwellerModal();
    });
    body.querySelectorAll('[data-act]').forEach(b => b.onclick = () => {
      const id = Number(b.dataset.did);
      const d = state.dwellers.find(x => x.id === id);
      if (!d) return;
      const act = b.dataset.act;
      if (act === 'accept') { acceptVisitor(d); renderDwellerModal(); }
      else if (act === 'gear') { openDwellerCard(d.id); }
      else if (act === 'heal') { healDweller(d); renderDwellerModal(); }
      else if (act === 'pick') {
        selectedDwellerId = d.id; buildType = null;
        document.getElementById('buildDrawer').classList.remove('show');
        document.getElementById('dwellerModal').classList.remove('show');
        closeInspector(); toast(`已选中 ${d.name}，点击任意房间调派`); updateUI();
      }
    });
  }

  function openDwellerModal() {
    closeAllMainModals('dwellerModal');
    renderDwellerModal();
    document.getElementById('dwellerModal').classList.add('show');
  }

  let wasteTab = 'dispatch';
  let wasteSquadIds = [];
  let wasteSharedStim = 1;
  let wasteSharedRad = 1;
  let wasteZoneId = 'outskirts';
  let activeWasteSquadKey = null;
  let selectedWasteLootKey = null;

  const RARITY_LABELS = { common: '普通', rare: '稀有', legend: '传说' };
  const RARITY_ORDER = { legend: 0, rare: 1, common: 2 };

  function renderWasteMemberAvatar(m) {
    const portraitUrl = typeof captureDwellerPortrait === 'function' ? captureDwellerPortrait(m) : null;
    if (portraitUrl) {
      return `<img class="w-mem-avatar-img" src="${portraitUrl}" alt="${m.name}" />`;
    }
    return `<div class="w-mem-avatar-svg">${renderDwellerFullBodySVG(m)}</div>`;
  }

  function buildWasteLootCatalog(sq) {
    const cards = [];
    for (const entry of sq.lootItems || []) {
      const qty = Math.max(1, entry.count || 1);
      let kind = entry.kind;
      let def = null;
      if (kind === 'weapon' && entry.id) def = WEAPONS.find(w => w.id === entry.id) || null;
      else if (kind === 'outfit' && entry.id) def = OUTFITS.find(o => o.id === entry.id) || null;
      else if (kind === 'pet' && entry.id) def = PETS.find(p => p.id === entry.id) || null;
      else if (kind === 'other' && entry.id) def = OTHERS.find(o => o.id === entry.id) || null;

      if (!def && entry.name) {
        const w = WEAPONS.find(x => x.name === entry.name);
        const o = !w ? OUTFITS.find(x => x.name === entry.name) : null;
        const p = !w && !o ? PETS.find(x => x.name === entry.name) : null;
        const ot = !w && !o && !p ? OTHERS.find(x => x.name === entry.name) : null;
        if (w) { kind = 'weapon'; def = w; }
        else if (o) { kind = 'outfit'; def = o; }
        else if (p) { kind = 'pet'; def = p; }
        else if (ot) { kind = 'other'; def = ot; }
      }

      const rarity = def?.rarity || entry.rarity || 'common';
      if (kind === 'weapon' && def) {
        cards.push({
          key: `weapon:${def.id}`,
          kind: 'weapon',
          categoryLabel: '武器',
          rarity,
          name: def.name,
          count: qty,
          iconHtml: vt.gear('weapon', def.id, 'vt-ico-md'),
          quickStat: `伤害 ${def.dmg} · ${def.rangeType}`,
          details: [
            ['攻击伤害', `+${def.dmg}`],
            ['攻击方式', `${def.atkType} · ${def.rangeType}`],
            ['攻击速度', `${(def.baseAtkSpeed || 1).toFixed(2)} 次/s`],
            ['暴击 / 暴伤', `${def.crit || 0}% / +${def.cdmg || 0}%`],
          ],
          desc: `废土缴获武器，已自动存入避难所军械库，归队后可为居民配装。`,
        });
      } else if (kind === 'outfit' && def) {
        const spTxt = Object.entries(def.bonus || {}).map(([k, v]) => `${k}+${v}`).join(' ') || '无额外属性';
        cards.push({
          key: `outfit:${def.id}`,
          kind: 'outfit',
          categoryLabel: '装备',
          rarity,
          name: def.name,
          count: qty,
          iconHtml: vt.gear('outfit', def.id, 'vt-ico-md'),
          quickStat: `物防+${def.pdef} 魔防+${def.mdef}`,
          details: [
            ['物理防御', `+${def.pdef}`],
            ['能量/魔法防御', `+${def.mdef}`],
            ['SPECIAL 加成', spTxt],
          ],
          desc: `防具服装，已收录进避难所仓库，可穿戴提升防御与岗位效率。`,
        });
      } else if (kind === 'pet' && def) {
        cards.push({
          key: `pet:${def.id}`,
          kind: 'pet',
          categoryLabel: '宠物',
          rarity,
          name: def.name,
          count: qty,
          iconHtml: vt.gear('pet', def.id, 'vt-ico-md'),
          quickStat: def.desc || '随行伙伴',
          details: [
            ['伙伴增益', def.desc || '伴随加成'],
            ['战斗伤害', def.dmg ? `+${def.dmg}` : '—'],
            ['生命上限', def.hp ? `+${def.hp}` : '—'],
            ['产出 / 幸福', `${def.prod ? `+${Math.round(def.prod * 100)}%` : '—'} / ${def.happy ? `+${def.happy}%` : '—'}`],
          ],
          desc: `废土收服的伴生宠物，已送入避难所仓库，归队即可携带随行。`,
        });
      } else if (kind === 'other' && def) {
        cards.push({
          key: `other:${def.id}`,
          kind: 'other',
          categoryLabel: '饰品',
          rarity,
          name: def.name,
          count: qty,
          iconHtml: vt.gear('other', def.id, 'vt-ico-md'),
          quickStat: def.desc || '战术饰品',
          details: [
            ['饰品效果', def.desc || '战前遗物'],
            ['伤害 / 生命', `${def.dmg ? `+${def.dmg}` : '—'} / ${def.hp ? `+${def.hp}` : '—'}`],
            ['生产 / 幸福', `${def.prod ? `+${Math.round(def.prod * 100)}%` : '—'} / ${def.happy ? `+${def.happy}%` : '—'}`],
          ],
          desc: `罕见战前遗物与功能饰品，已入库可供全员配置。`,
        });
      } else {
        cards.push({
          key: `gear:${entry.name}`,
          kind: 'other',
          categoryLabel: '战利品',
          rarity,
          name: entry.name,
          count: qty,
          iconHtml: vt.icon('box', 'vt-ico-md'),
          quickStat: '废土拾获物品',
          details: [['类别', '废土缴获物资'], ['数量', `×${qty}`]],
          desc: `小队在废土搜刮获得的物资装备，已入库保存。`,
        });
      }
    }

    cards.sort((a, b) => (RARITY_ORDER[a.rarity] ?? 9) - (RARITY_ORDER[b.rarity] ?? 9));

    if ((sq.caps || 0) > 0) {
      cards.push({
        key: 'supply:caps',
        kind: 'supply',
        categoryLabel: '货币',
        rarity: 'rare',
        name: '瓶盖',
        count: sq.caps,
        iconHtml: vt.icon('coins', 'vt-ico-md'),
        quickStat: `+${sq.caps} 枚`,
        details: [['累计收获', `${sq.caps} 瓶盖`], ['结算方式', '小队返回避难所时统一入账']],
        desc: `废土通行硬通货，可用于扩建房间、无线电招募与黑市交易。`,
      });
    }
    if ((sq.stim || 0) > 0) {
      cards.push({
        key: 'supply:stim',
        kind: 'supply',
        categoryLabel: '医疗',
        rarity: 'rare',
        name: '治疗针',
        count: sq.stim,
        iconHtml: vt.icon('syringe', 'vt-ico-md'),
        quickStat: `+${sq.stim} 支`,
        details: [['搜索获得', `${sq.stim} 支`], ['结算方式', '归队后汇入避难所医疗库存']],
        desc: `即时恢复居民全部生命值的战地急救药剂。`,
      });
    }
    if ((sq.radaway || 0) > 0) {
      cards.push({
        key: 'supply:radaway',
        kind: 'supply',
        categoryLabel: '医疗',
        rarity: 'rare',
        name: '消辐宁',
        count: sq.radaway,
        iconHtml: vt.icon('radiation', 'vt-ico-md'),
        quickStat: `+${sq.radaway} 袋`,
        details: [['搜索获得', `${sq.radaway} 袋`], ['结算方式', '归队后汇入避难所医疗库存']],
        desc: `清除体内累积核辐射损伤的净血药剂。`,
      });
    }
    if ((sq.scrapMetal || 0) > 0) {
      cards.push({
        key: 'supply:scrapMetal',
        kind: 'supply',
        categoryLabel: '材料',
        rarity: 'common',
        name: '废铁',
        count: sq.scrapMetal,
        iconHtml: vt.icon('wrench', 'vt-ico-md'),
        quickStat: `+${sq.scrapMetal} 份`,
        details: [['本次回收', `${sq.scrapMetal} 份`], ['结算状态', '已实时入库']],
        desc: `工坊制造武器与维护电力设施的核心基础金属原料。`,
      });
    }
    if ((sq.recycledPlastic || 0) > 0) {
      cards.push({
        key: 'supply:recycledPlastic',
        kind: 'supply',
        categoryLabel: '材料',
        rarity: 'common',
        name: '回收塑料',
        count: sq.recycledPlastic,
        iconHtml: vt.icon('cube', 'vt-ico-md'),
        quickStat: `+${sq.recycledPlastic} 份`,
        details: [['本次回收', `${sq.recycledPlastic} 份`], ['结算状态', '已实时入库']],
        desc: `工坊制作防护服装、滤芯与轻量配件的重要工业聚合物。`,
      });
    }
    return cards;
  }

  function renderWasteModal() {
    const body = document.getElementById('wasteBody');
    const modalCard = document.querySelector('#wasteModal .modal-card');
    if (!body || !state) return;

    const prevMembersEl = body.querySelector('.w-members-scroll');
    const prevEventsEl = body.querySelector('.w-events-scroll');
    const prevLootEl = body.querySelector('.w-loot-scroll');
    const prevMembersScroll = prevMembersEl ? prevMembersEl.scrollTop : 0;
    const prevEventsScroll = prevEventsEl ? prevEventsEl.scrollTop : 0;
    const prevEventsAtBottom = prevEventsEl
      ? (prevEventsEl.scrollHeight - prevEventsEl.clientHeight - prevEventsEl.scrollTop) <= 28
      : true;
    const prevLootScroll = prevLootEl ? prevLootEl.scrollTop : 0;

    const explorers = state.dwellers.filter(d => d.status === 'wasteland');
    const squads = groupExpeditionSquads(explorers);
    const allPool = state.dwellers.filter(d => d.status === 'vault' || d.status === 'wasteland');
    const isActiveShell = wasteTab === 'active' && squads.length > 0;

    body.classList.toggle('is-active', isActiveShell);
    if (modalCard) modalCard.classList.toggle('is-active-view', isActiveShell);

    // Prune invalid selections (left vault, detained, downed)
    wasteSquadIds = wasteSquadIds.filter(id => {
      const m = state.dwellers.find(x => x.id === id);
      return m && m.status === 'vault' && !m.detained && !m.downed && m.hp > 0;
    });
    wasteSharedStim = clamp(wasteSharedStim, 0, state.stim || 0);
    wasteSharedRad = clamp(wasteSharedRad, 0, state.radaway || 0);

    const selectedMembers = wasteSquadIds
      .map(id => state.dwellers.find(x => x.id === id))
      .filter(Boolean);
    const squadCandidates = selectedMembers.map(d => {
      const cs = getCombatStats(d);
      return {
        id: d.id, name: d.name, level: d.level, hp: d.hp, maxHp: d.maxHp,
        endurance: effStat(d, 'E'), atk: cs.atk, pdef: cs.pdef, mdef: cs.mdef,
        rangeType: cs.rangeType, legend: d.legend, detained: d.detained, downed: d.downed,
      };
    });
    const st = computeSquadStats(squadCandidates);

    let activeSq = null;
    if (squads.length) {
      activeSq = squads.find(s => s.key === activeWasteSquadKey) || squads[0];
      activeWasteSquadKey = activeSq.key;
    } else {
      activeWasteSquadKey = null;
      selectedWasteLootKey = null;
    }

    const squadSwitcherHtml = (wasteTab === 'active' && squads.length > 1)
      ? `<div class="w-sq-switcher" role="tablist" aria-label="切换外勤小队">
          ${squads.map(s => `<button type="button" class="w-sq-pill${s.key === activeSq.key ? ' active' : ''}" data-wsq-select="${s.key}">${s.name} · ${s.dist.toFixed(1)}km</button>`).join('')}
        </div>`
      : '';

    let html = `
      <div class="w-tabs">
        <button type="button" class="w-tab ${wasteTab === 'dispatch' ? 'active' : ''}" data-wtab="dispatch">组建队伍 (3–5人)</button>
        <button type="button" class="w-tab ${wasteTab === 'active' ? 'active' : ''}" data-wtab="active">探索中 (${squads.length})</button>
        ${squadSwitcherHtml}
        <div class="w-stock-bar">
          <span style="display:inline-flex;align-items:center;gap:3px">库存 ${vt.icon('syringe', 'ico-danger')}<b style="color:#f87171">${state.stim || 0}</b></span>
          <span style="display:inline-flex;align-items:center;gap:3px">${vt.icon('radiation', 'ico-rad')}<b style="color:#a3e635">${state.radaway || 0}</b></span>
        </div>
      </div>`;

    if (wasteTab === 'active') {
      if (!activeSq) {
        html += `<div class="insp-desc" style="padding:18px;text-align:center;color:var(--muted)">目前没有外勤小队在废土探索，请切换到「组建队伍 (3–5人)」出发！</div>`;
      } else {
        const sq = activeSq;
        const sqMelee = sq.members.filter(m => getCombatStats(m).rangeType === '近战').length;
        const sqForm = computeFormationBonus(sqMelee, sq.members.length - sqMelee);
        const sqTotalAtk = sq.members.reduce((sum, m) => sum + getCombatStats(m).atk, 0);
        const avgAgility = sq.members.length
          ? sq.members.reduce((sum, m) => sum + effStat(m, 'A'), 0) / sq.members.length
          : 3;
        const prog = computeExpeditionProgress({
          dist: sq.dist,
          time: sq.time,
          returning: sq.returning,
          returnTime: sq.returnTime,
          avgAgility,
          eventTimer: sq.leader.waste?.eventTimer || 0,
          targetKm: 6,
        });

        const membersHtml = sq.members.map(m => {
          const cs = getCombatStats(m);
          const hp = Math.round(m.hp);
          const hpPct = clamp((m.hp / Math.max(1, m.maxHp)) * 100, 0, 100);
          const radPct = clamp(m.rad || 0, 0, 75);
          const radVal = Math.round(m.rad || 0);
          let statusLabel = '状态良好';
          let statusCls = 'ok';
          if (m.waste?.returning) { statusLabel = '返程中'; statusCls = 'ret'; }
          else if (m.waste?.pendingChoice) { statusLabel = '待抉择'; statusCls = 'warn'; }
          else if (hpPct < 40) { statusLabel = '生命危急'; statusCls = 'danger'; }
          else if (radVal >= 35) { statusLabel = `辐射 ${radVal}%`; statusCls = 'rad'; }
          else if (hpPct < 80) { statusLabel = '轻伤推进'; statusCls = 'warn'; }

          return `<button type="button" class="w-mem-card" data-wm-member="${m.id}" title="点击查看 ${m.name} 个人详细属性">
            <div class="w-mem-avatar${m.legend ? ' is-legend' : ''}">${renderWasteMemberAvatar(m)}</div>
            <div class="w-mem-info">
              <div class="w-mem-top">
                <span class="w-mem-name">${m.legend ? vt.icon('star', 'ico-amber') : ''}${m.name}</span>
                <span class="w-mem-lv">Lv.${m.level}</span>
                <span class="w-mem-range ${cs.rangeType === '近战' ? 'melee' : 'ranged'}">${cs.rangeType}</span>
                <span class="w-mem-status ${statusCls}">${statusLabel}</span>
              </div>
              <div class="w-mem-metrics">
                <span class="w-mem-hp-txt">HP <b>${hp}/${m.maxHp}</b></span>
                <span class="w-mem-atk-txt">攻击 <b style="color:var(--amber)">${cs.atk}</b></span>
                ${radVal > 0 ? `<span class="w-mem-rad-txt">辐射 <b>${radVal}%</b></span>` : ''}
              </div>
              <div class="w-mem-hpbar">
                <div class="w-hp-fill" style="width:${hpPct}%"></div>
                ${radPct > 0 ? `<div class="w-rad-fill" style="width:${radPct}%"></div>` : ''}
              </div>
            </div>
            <span class="w-mem-chevron" aria-hidden="true">›</span>
          </button>`;
        }).join('');

        const pending = sq.leader.waste?.pendingChoice || null;
        const choiceHtml = pending
          ? `<div class="w-choice-box">
              <div class="w-choice-hdr"><span>${vt.icon('alert')} 突发抉择 · ${pending.title}</span><span class="w-choice-tag">待指令</span></div>
              <div class="w-choice-desc">${pending.desc}</div>
              <div class="w-choice-opts">
                ${pending.options.map(opt => `<button type="button" class="w-choice-btn ${opt.tone}" data-sq-choice="${sq.key}" data-opt="${opt.id}"><b>${opt.id.toUpperCase()}. ${opt.label}</b><span>${opt.tag}</span></button>`).join('')}
              </div>
            </div>`
          : '';

        const timelineList = sq.timeline && sq.timeline.length
          ? sq.timeline
          : [{ t: sq.time || 0, dist: sq.dist || 0, kind: 'info', text: '小队正在警戒推进中…' }];

        const eventsHtml = timelineList.map((entry, idx) => {
          const cls = classifyWasteLogEntry(entry.text, entry.kind);
          const isLatest = idx === timelineList.length - 1;
          const timeStamp = formatClockDuration(entry.t || 0);
          const distStamp = `${Number(entry.dist ?? sq.dist ?? 0).toFixed(1)}km`;
          return `<div class="w-ev-row kind-${cls.kind}${isLatest ? ' is-latest' : ''}">
            <div class="w-ev-meta">
              <span class="w-ev-time">${timeStamp}</span>
              <span class="w-ev-dist">${distStamp}</span>
              <span class="w-ev-badge ${cls.kind}">${cls.badge}</span>
            </div>
            <div class="w-ev-text">${cls.text}</div>
          </div>`;
        }).join('');

        const lootCards = buildWasteLootCatalog(sq);
        const selectedLoot = lootCards.find(c => c.key === selectedWasteLootKey) || null;
        if (selectedWasteLootKey && !selectedLoot) selectedWasteLootKey = null;

        const gearCount = (sq.lootItems || []).reduce((sum, x) => sum + (x.count || 1), 0);
        const lootGridHtml = lootCards.length
          ? lootCards.map(item => `
              <button type="button" class="w-loot-card rarity-${item.rarity}${selectedLoot?.key === item.key ? ' selected' : ''}" data-wloot-key="${item.key}" title="点击查看 ${item.name} 详情">
                <div class="w-loot-top">
                  <span class="w-loot-ico">${item.iconHtml}</span>
                  <div class="w-loot-titles">
                    <span class="w-loot-name">${item.name}</span>
                    <span class="w-loot-cat">${item.categoryLabel} · <b class="rarity-${item.rarity}">${RARITY_LABELS[item.rarity] || '普通'}</b></span>
                  </div>
                  ${item.count > 1 || item.kind === 'supply' ? `<span class="w-loot-qty">×${item.count}</span>` : ''}
                </div>
                <div class="w-loot-stat">${item.quickStat}</div>
              </button>`).join('')
          : `<div class="w-empty-sub">小队正在搜寻废土物资与战利品…</div>`;

        const lootDetailHtml = selectedLoot
          ? `<div class="w-loot-detail rarity-${selectedLoot.rarity}">
              <div class="w-loot-detail-head">
                <span class="w-loot-detail-ico">${selectedLoot.iconHtml}</span>
                <div class="w-loot-detail-title">
                  <b>${selectedLoot.name}</b>
                  <span>${selectedLoot.categoryLabel} · <em class="rarity-${selectedLoot.rarity}">${RARITY_LABELS[selectedLoot.rarity] || '普通'}</em>${selectedLoot.count > 1 ? ` · ×${selectedLoot.count}` : ''}</span>
                </div>
                <button type="button" class="w-loot-detail-close" data-wloot-close aria-label="关闭物品详情">×</button>
              </div>
              <div class="w-loot-detail-stats">
                ${selectedLoot.details.map(([k, v]) => `<div class="w-ld-stat"><span>${k}</span><b>${v}</b></div>`).join('')}
              </div>
              <div class="w-loot-detail-desc">${selectedLoot.desc}</div>
            </div>`
          : '';

        html += `
          <div class="w-active-shell">
            <section class="w-pane w-left-pane" aria-label="小队进度">
              <div class="w-pane-head">
                <div class="w-pane-title">${vt.icon('users', 'ico-amber')} <span>小队进度</span> <em class="w-sq-sub">${sq.name} (${sq.members.length}人)</em></div>
                <span class="w-phase-tag ${sq.returning ? 'ret' : 'out'}">${prog.phaseLabel}</span>
              </div>
              <div class="w-members-scroll">${membersHtml}</div>
              <div class="w-squad-footer">
                <div class="w-sq-detail-row">
                  <span class="w-sq-chip">${vt.icon('pin')} ${sq.zone}</span>
                  <span class="w-sq-chip ok">${sqForm.label} · ${sqForm.summary}</span>
                  <span class="w-sq-chip">总攻 ${sqTotalAtk}</span>
                </div>
                <div class="w-prog-block">
                  <div class="w-prog-top">
                    <span>探索推进 <b>${Math.round(prog.progressPct)}%</b> (${prog.distKm.toFixed(1)} / ${prog.targetKm.toFixed(1)} km)</span>
                    <span class="w-prog-elapsed">已用时 ${prog.elapsedLabel}</span>
                  </div>
                  <div class="w-prog-bar" title="探索进度 ${Math.round(prog.progressPct)}%">
                    <div class="w-prog-fill${sq.returning ? ' ret' : ''}" style="width:${prog.progressPct}%"></div>
                  </div>
                  <div class="w-prog-bottom">
                    <b class="w-prog-rem">${prog.remainingLabel}</b>
                    <span>${!sq.returning ? `下次事件 ${prog.nextEventSec}s · 瓶盖 +${sq.caps}` : `携带瓶盖 +${sq.caps}`}</span>
                  </div>
                </div>
                <div class="w-sq-actions">
                  <button type="button" class="insp-btn w-sq-act-btn" data-sq-stim="${sq.key}" ${(sq.carryStim <= 0 && (state.stim || 0) <= 0) || sq.members.every(m => m.hp >= m.maxHp) ? 'disabled' : ''}>${vt.icon('syringe')} 治疗 (${sq.carryStim})</button>
                  <button type="button" class="insp-btn w-sq-act-btn" style="border-color:rgba(163,230,53,0.65);color:#bef264" data-sq-rad="${sq.key}" ${(sq.carryRad <= 0 && (state.radaway || 0) <= 0) || sq.members.every(m => (m.rad || 0) <= 0) ? 'disabled' : ''}>${vt.icon('radiation')} 消辐 (${sq.carryRad})</button>
                  <button type="button" class="insp-btn warn w-sq-act-btn recall" data-sq-recall="${sq.key}" ${sq.returning ? 'disabled' : ''}>${sq.returning ? `返程 ${Math.ceil(sq.returnTime)}s` : '召回小队'}</button>
                </div>
              </div>
            </section>

            <div class="w-right-col">
              <section class="w-pane w-events-pane" aria-label="事件记录">
                <div class="w-pane-head">
                  <div class="w-pane-title">${vt.icon('clock', 'ico-amber')} <span>事件记录</span></div>
                  <span class="w-pane-meta">按时间顺序 · ${timelineList.length} 条</span>
                </div>
                ${choiceHtml}
                <div class="w-events-scroll">${eventsHtml}</div>
              </section>

              <section class="w-pane w-loot-pane" aria-label="获得的物品">
                <div class="w-pane-head">
                  <div class="w-pane-title">${vt.icon('box', 'ico-amber')} <span>获得的物品</span></div>
                  <span class="w-pane-meta">${gearCount} 件装备 · 点击卡片查看详情</span>
                </div>
                <div class="w-loot-scroll">
                  <div class="w-loot-grid">${lootGridHtml}</div>
                </div>
                ${lootDetailHtml}
              </section>
            </div>
          </div>`;
      }
    } else {
      const slotsHtml = Array.from({ length: 5 }, (_, idx) => {
        const isReq = idx < 3;
        const m = selectedMembers[idx];
        const roleTag = `<span class="w-slot-role ${isReq ? 'req' : 'opt'}">${isReq ? '必选位' : '可选位'}</span>`;
        if (m) {
          const cs = getCombatStats(m);
          return `<button type="button" class="w-slot filled" data-wremove="${m.id}" title="点击将 ${m.name} 移出小队">
            ${roleTag}
            <span class="w-slot-name">${m.legend ? '★ ' : ''}${m.name}</span>
            <span class="w-slot-meta">${cs.rangeType} · 攻${cs.atk} ×</span>
          </button>`;
        }
        return `<div class="w-slot">
          ${roleTag}
          <span class="w-slot-name" style="color:var(--muted)">待指派居民</span>
        </div>`;
      }).join('');

      const poolCardsHtml = allPool.map(d => {
        const cs = getCombatStats(d);
        const wp = getWeapon(d.weapon);
        const rm = getRoomById(d.roomId);
        const roomLabel = d.status === 'wasteland' ? '废土探索中' : (d.detained ? '禁闭室' : (rm ? ROOM_TYPES[rm.type].name : '闲置待命'));
        const isOut = d.status === 'wasteland' || d.detained || d.downed || d.hp <= 0;
        const isPicked = wasteSquadIds.includes(d.id);
        const rCls = cs.rangeType === '近战' ? 'melee' : 'ranged';
        return `<button type="button" class="w-cand-card${isPicked ? ' is-picked' : ''}${isOut ? ' is-out' : ''}" data-wtoggle="${d.id}">
          <div class="w-cand-top">
            <span class="w-cand-name">${d.legend ? vt.icon('star', 'ico-amber') : ''}${d.name} <span style="font-size:10px;color:var(--muted);font-weight:700">Lv.${d.level}</span></span>
            <span class="w-cand-badges">
              <span class="w-badge ${rCls}">${cs.rangeType}</span>
              ${isPicked ? `<span class="w-badge picked">已入队</span>` : (d.status === 'wasteland' ? `<span class="w-badge out">探索中</span>` : '')}
            </span>
          </div>
          <div class="w-cand-stats">E${effStat(d, 'E')} · 攻${cs.atk} · 防${cs.pdef}/${cs.mdef} · HP ${Math.round(d.hp)}/${d.maxHp}</div>
          <div class="w-cand-sub">${wp.name} · ${roomLabel}</div>
        </button>`;
      }).join('');

      const selZone = getWastelandZone(wasteZoneId);
      const zoneReady = evaluateSquadZoneReadiness(st, selZone);
      const formBonus = computeFormationBonus(st.meleeCount, st.rangedCount);
      const zonesHtml = WASTELAND_ZONES.map(z => `
        <button type="button" class="w-zone-btn${z.id === selZone.id ? ' active' : ''}" data-wzone="${z.id}" title="${z.name} · ${z.lootLabel}">
          <span class="w-zone-top">${z.shortName}<span class="w-zone-risk ${z.riskTone}">${z.riskLabel}</span></span>
          <span class="w-zone-meta">盖×${z.capsMult} 伤×${z.dmgMult}</span>
        </button>`).join('');

      html += `
        <div class="w-split">
          <div class="w-squad-panel">
            <div class="w-squad-head">
              <span>当前编队 ${st.count} / 5 人</span>
              <span class="w-ready-tag ${st.isReady ? 'ok' : 'wait'}">${st.isReady ? '已就绪 · 可出发' : `还差 ${st.missingCount} 人`}</span>
            </div>
            <div class="w-zone-strip">${zonesHtml}</div>
            <div class="w-zone-preview">
              <b class="${zoneReady.tone}">${zoneReady.label}</b>
              <span>${selZone.lootLabel}</span>
            </div>
            <div class="w-slots">${slotsHtml}</div>
            <div class="w-form-badge ${formBonus.tone}">
              <b>${formBonus.label}</b>
              <span>${formBonus.summary}</span>
            </div>
            <div class="w-stat-grid">
              <div class="w-stat-box"><span>总攻击力</span><b style="color:var(--amber)">${st.totalAtk}</b></div>
              <div class="w-stat-box"><span>平均耐力 E</span><b style="color:#6ee7b7">${st.avgEndurance.toFixed(1)}</b></div>
              <div class="w-stat-box"><span>前排 / 后排</span><b style="color:#7dd3fc">${st.meleeCount} 近 / ${st.rangedCount} 远</b></div>
              <div class="w-stat-box"><span>推荐人数</span><b style="color:#cbd5e1">3–5 人</b></div>
            </div>
            <div class="w-supply-row">
              <div class="w-supply-line">
                <span class="w-sup-lbl">${vt.icon('syringe', 'ico-danger')} 团队治疗针 <span class="w-sup-stock">(余 ${state.stim || 0})</span></span>
                <span class="w-stepper"><button type="button" class="w-step-btn" data-wsh-stim="-1">−</button><b>${wasteSharedStim}</b><button type="button" class="w-step-btn" data-wsh-stim="1">+</button></span>
              </div>
              <div class="w-supply-line">
                <span class="w-sup-lbl">${vt.icon('radiation', 'ico-rad')} 团队消辐宁 <span class="w-sup-stock">(余 ${state.radaway || 0})</span></span>
                <span class="w-stepper"><button type="button" class="w-step-btn" data-wsh-rad="-1">−</button><b>${wasteSharedRad}</b><button type="button" class="w-step-btn" data-wsh-rad="1">+</button></span>
              </div>
            </div>
            <div class="w-squad-actions">
              <button type="button" class="w-btn-rec" id="btnWasteRec">一键推荐 3 人</button>
              <button type="button" class="w-btn-launch" id="btnWasteLaunch" ${st.isReady ? '' : 'disabled'}>派遣 ${st.count} 人小队出发</button>
            </div>
          </div>
          <div class="w-pool-wrap">
            <div class="w-pool-head">
              <span>待命居民池（点击卡片加入 / 移出编队）</span>
              <span style="font-family:var(--font-mono)">可派 ${state.dwellers.filter(d => d.status === 'vault' && !d.detained && !d.downed && d.hp > 0).length} 人</span>
            </div>
            <div class="w-pool-grid">${poolCardsHtml}</div>
          </div>
        </div>
      `;
    }

    body.innerHTML = html;

    const nextMembersEl = body.querySelector('.w-members-scroll');
    const nextEventsEl = body.querySelector('.w-events-scroll');
    const nextLootEl = body.querySelector('.w-loot-scroll');
    if (nextMembersEl) nextMembersEl.scrollTop = prevMembersScroll;
    if (nextEventsEl) {
      nextEventsEl.scrollTop = prevEventsAtBottom ? nextEventsEl.scrollHeight : prevEventsScroll;
    }
    if (nextLootEl) nextLootEl.scrollTop = prevLootScroll;

    body.querySelectorAll('[data-wtab]').forEach(b => b.onclick = () => {
      sfx.click(); wasteTab = b.dataset.wtab; renderWasteModal();
    });
    body.querySelectorAll('[data-wsq-select]').forEach(b => b.onclick = () => {
      sfx.click();
      activeWasteSquadKey = b.dataset.wsqSelect;
      selectedWasteLootKey = null;
      renderWasteModal();
    });
    body.querySelectorAll('[data-wm-member]').forEach(b => b.onclick = () => {
      const mId = Number(b.dataset.wmMember);
      if (!mId) return;
      sfx.click();
      openDwellerCard(mId);
    });
    body.querySelectorAll('[data-wloot-key]').forEach(b => b.onclick = () => {
      sfx.click();
      const key = b.dataset.wlootKey;
      selectedWasteLootKey = selectedWasteLootKey === key ? null : key;
      renderWasteModal();
    });
    body.querySelector('[data-wloot-close]')?.addEventListener('click', () => {
      sfx.click();
      selectedWasteLootKey = null;
      renderWasteModal();
    });

    body.querySelectorAll('[data-wremove]').forEach(b => b.onclick = () => {
      sfx.click();
      const id = Number(b.dataset.wremove);
      wasteSquadIds = wasteSquadIds.filter(x => x !== id);
      renderWasteModal();
    });
    body.querySelectorAll('[data-wtoggle]').forEach(b => b.onclick = () => {
      const id = Number(b.dataset.wtoggle);
      const d = state.dwellers.find(x => x.id === id);
      if (!d) return;
      if (d.status === 'wasteland') { toast('该居民正在废土探索中', 'warn'); return; }
      if (d.detained || d.downed || d.hp <= 0) { toast(`${d.name} 当前状态无法出勤`, 'warn'); return; }
      if (wasteSquadIds.includes(id)) {
        sfx.click();
        wasteSquadIds = wasteSquadIds.filter(x => x !== id);
      } else {
        if (wasteSquadIds.length >= 5) {
          toast('战术小队最多容纳 5 名居民', 'warn');
          return;
        }
        sfx.click();
        wasteSquadIds.push(id);
      }
      renderWasteModal();
    });
    body.querySelectorAll('[data-wsh-stim]').forEach(b => b.onclick = () => {
      sfx.click();
      wasteSharedStim = clamp(wasteSharedStim + Number(b.dataset.wshStim), 0, state.stim || 0);
      renderWasteModal();
    });
    body.querySelectorAll('[data-wsh-rad]').forEach(b => b.onclick = () => {
      sfx.click();
      wasteSharedRad = clamp(wasteSharedRad + Number(b.dataset.wshRad), 0, state.radaway || 0);
      renderWasteModal();
    });
    document.getElementById('btnWasteRec')?.addEventListener('click', () => {
      sfx.click();
      const pool = state.dwellers
        .filter(d => d.status === 'vault')
        .map(d => {
          const cs = getCombatStats(d);
          return {
            id: d.id, name: d.name, level: d.level, hp: d.hp, maxHp: d.maxHp,
            endurance: effStat(d, 'E'), atk: cs.atk, pdef: cs.pdef, mdef: cs.mdef,
            rangeType: cs.rangeType, legend: d.legend, detained: d.detained, downed: d.downed,
          };
        });
      const rec = recommendSquadIds(pool, 3);
      if (rec.length < 3) {
        toast(`当前可用居民仅 ${rec.length} 人，不足 3 人`, 'warn');
      }
      wasteSquadIds = rec;
      renderWasteModal();
    });
    body.querySelectorAll('[data-wzone]').forEach(b => b.onclick = () => {
      sfx.click();
      wasteZoneId = b.dataset.wzone;
      renderWasteModal();
    });
    document.getElementById('btnWasteLaunch')?.addEventListener('click', () => {
      const members = wasteSquadIds.map(id => state.dwellers.find(x => x.id === id)).filter(Boolean);
      if (sendSquadToWasteland(members, wasteSharedStim, wasteSharedRad, wasteZoneId)) {
        wasteSquadIds = [];
        wasteTab = 'active';
        renderWasteModal();
      }
    });

    // Active squad controls
    body.querySelectorAll('[data-sq-recall]').forEach(b => b.onclick = () => {
      const sq = squads.find(s => s.key === b.dataset.sqRecall);
      if (sq) recallSquadFromWasteland(sq.members);
    });
    body.querySelectorAll('[data-sq-stim]').forEach(b => b.onclick = () => {
      const sq = squads.find(s => s.key === b.dataset.sqStim);
      if (!sq) return;
      const target = sq.members.slice().sort((a, c) => (a.hp / a.maxHp) - (c.hp / c.maxHp))[0];
      if (!target || target.hp >= target.maxHp) return;
      if (coreRules.isStimpakBlocked(target)) {
        toast('生命值高于 90%，正在自然恢复中', 'info');
        return;
      }
      const carrier = sq.members.find(m => (m.waste?.carryStim || 0) > 0);
      if (carrier) carrier.waste.carryStim--;
      else if ((state.stim || 0) > 0) state.stim--;
      else return;
      const healAmt = coreRules.getStimpakHealAmount(target.maxHp);
      target.hp = Math.min(target.maxHp, target.hp + healAmt); sfx.collect();
      pushWasteTimeline(sq.leader, 'supply', `[现场补给] 为 ${target.name} 注射治疗针 (+${healAmt}HP)`);
      updateUI(); renderWasteModal(); saveGame();
    });
    body.querySelectorAll('[data-sq-rad]').forEach(b => b.onclick = () => {
      const sq = squads.find(s => s.key === b.dataset.sqRad);
      if (!sq) return;
      const target = sq.members.slice().sort((a, c) => (c.rad || 0) - (a.rad || 0))[0];
      if (!target || (target.rad || 0) <= 0) return;
      const carrier = sq.members.find(m => (m.waste?.carryRad || 0) > 0);
      if (carrier) carrier.waste.carryRad--;
      else if ((state.radaway || 0) > 0) state.radaway--;
      else return;
      target.rad = 0; sfx.collect();
      pushWasteTimeline(sq.leader, 'supply', `[现场补给] 为 ${target.name} 使用消辐宁`);
      updateUI(); renderWasteModal(); saveGame();
    });
    body.querySelectorAll('[data-sq-choice]').forEach(b => b.onclick = () => {
      const sq = squads.find(s => s.key === b.dataset.sqChoice);
      const pending = sq?.leader?.waste?.pendingChoice;
      if (!sq || !pending) return;
      const optId = b.dataset.opt === 'a' ? 'a' : 'b';
      const zone = getWastelandZone(sq.leader.waste.squadZoneId);
      const sqMelee = sq.members.filter(m => getCombatStats(m).rangeType === '近战').length;
      const sqForm = computeFormationBonus(sqMelee, sq.members.length - sqMelee);
      const sqAtk = sq.members.reduce((sum, m) => sum + getCombatStats(m).atk, 0);
      const sqEnd = sq.members.reduce((sum, m) => sum + effStat(m, 'E'), 0) / Math.max(1, sq.members.length);
      const out = resolveWastelandChoice(pending, optId, { zone, formation: sqForm, squadAtk: sqAtk, avgEndurance: sqEnd });

      sq.leader.waste.caps = (sq.leader.waste.caps || 0) + out.caps;
      if (out.stim) sq.leader.waste.stim = (sq.leader.waste.stim || 0) + out.stim;
      if (out.radaway) sq.leader.waste.radaway = (sq.leader.waste.radaway || 0) + out.radaway;
      sq.members.forEach(m => {
        if (out.dmg) m.hp = Math.max(10, m.hp - out.dmg);
        if (out.rad) m.rad = clamp((m.rad || 0) + out.rad, 0, 75);
      });
      let gearName = '';
      if (out.dropGear) {
        const w = pick(WEAPONS.filter(x => x.id !== 'fist' && x.id !== 'ellen_shears' && x.id !== 'seele_scythe' && x.id !== 'dark_seele_claw' && x.id !== 'logic_reason'));
        state.invWeapons.push(w.id);
        recordWasteLootItem(sq.leader, 'weapon', w);
        gearName = ` +${w.name}`;
      }
      sq.leader.waste.pendingChoice = null;
      const summary = `+${out.caps}瓶盖${out.stim ? ` +${out.stim}针` : ''}${out.radaway ? ` +${out.radaway}消辐` : ''}${gearName}${out.dmg ? ` -${out.dmg}HP/人` : ''}${out.rad ? ` +${out.rad}辐射/人` : ''}`;
      pushWasteTimeline(sq.leader, 'choice', `[${pending.title}·${out.label}] ${out.resultText}（${summary}）`);
      sfx.collect();
      toast(`${sq.name}【${pending.title}】：${summary}`, out.tone === 'warn' ? 'warn' : 'ok');
      updateUI();
      renderWasteModal();
      saveGame();
    });
  }
  function openWasteModal() {
    closeAllMainModals('wasteModal');
    renderWasteModal();
    document.getElementById('wasteModal').classList.add('show');
  }

  // ==================== INPUT ====================
  const getCanvasPos = e => {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  function toggleFullscreenLandscape() {
    const doc = document;
    const isFs = !!(doc.fullscreenElement || doc.webkitFullscreenElement);
    if (isFs) {
      try {
        const exit = doc.exitFullscreen || doc.webkitExitFullscreen;
        if (exit) Promise.resolve(exit.call(doc)).catch(() => {});
      } catch (e) {}
      try {
        const sc = screen.orientation;
        if (sc && sc.unlock) sc.unlock();
      } catch (e) {}
      return;
    }
    const el = doc.documentElement;
    const reqFs = el.requestFullscreen || el.webkitRequestFullscreen;
    const tryLock = () => {
      try {
        const sc = screen.orientation;
        if (sc && sc.lock) sc.lock('landscape').catch(() => {});
      } catch (e) {}
    };
    if (reqFs) {
      try {
        Promise.resolve(reqFs.call(el)).then(tryLock, tryLock);
      } catch (e) {
        tryLock();
      }
    } else {
      tryLock();
    }
  }

  const activePointers = new Map();
  let isPanning = false;
  let panLastPos = { x: 0, y: 0 };
  let pinchLastDist = 0;

  function getPinchInfo() {
    const pts = [...activePointers.values()];
    if (pts.length < 2) return null;
    const dx = pts[1].x - pts[0].x;
    const dy = pts[1].y - pts[0].y;
    return {
      dist: Math.hypot(dx, dy),
      cx: (pts[0].x + pts[1].x) * 0.5,
      cy: (pts[0].y + pts[1].y) * 0.5
    };
  }

  canvas.addEventListener('pointerdown', e => {
    if (!started) return;
    sfx.unlock();
    try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
    const pos = getCanvasPos(e);
    activePointers.set(e.pointerId, pos);

    if (activePointers.size === 2) {
      if (dwellerHoldTimer) { clearTimeout(dwellerHoldTimer); dwellerHoldTimer = null; }
      pendingDwellerId = null;
      const pi = getPinchInfo();
      pinchLastDist = pi ? pi.dist : 0;
      draggingDwellerId = null;
      isPanning = false;
      return;
    }

    const wpos = screenToWorld(pos.x, pos.y);
    pointerX = wpos.x; pointerY = wpos.y;
    dragStartPos = pos;
    panLastPos = pos;
    isPanning = false;
    if (dwellerHoldTimer) { clearTimeout(dwellerHoldTimer); dwellerHoldTimer = null; }
    pendingDwellerId = null;

    if (!buildType && !selectedDwellerId) {
      for (const d of state.dwellers) {
        if (d.status !== 'vault') continue;
        const hitH = getDwellerVisualHeight() * getDwellerHeightScale(d);
        if (Math.hypot(wpos.x - d.x, wpos.y - (d.y - hitH * 0.5)) < Math.max(20, hitH * 0.58)) {
          pendingDwellerId = d.id;
          const heldId = d.id;
          dwellerHoldTimer = setTimeout(() => {
            dwellerHoldTimer = null;
            if (pendingDwellerId === heldId && activePointers.size === 1 && !isPanning) {
              draggingDwellerId = heldId;
              pendingDwellerId = null;
              sfx.click();
              if (navigator.vibrate) { try { navigator.vibrate(12); } catch (err) {} }
            }
          }, 260);
          return;
        }
      }
    }
  });

  canvas.addEventListener('pointermove', e => {
    const pos = getCanvasPos(e);
    if (activePointers.has(e.pointerId)) activePointers.set(e.pointerId, pos);

    // 2-finger pinch zoom + pan
    if (activePointers.size >= 2) {
      const pi = getPinchInfo();
      if (pi && pinchLastDist > 10) {
        const ratio = pi.dist / pinchLastDist;
        setZoom(cam.zoom * ratio, pi.cx, pi.cy);
      }
      pinchLastDist = pi ? pi.dist : 0;
      return;
    }

    const wpos = screenToWorld(pos.x, pos.y);
    pointerX = wpos.x; pointerY = wpos.y;
    hoverCell = screenToCell(wpos.x, wpos.y);

    // 1-finger / mouse pan when not dragging a dweller (cancels pending long-press so pan never gets hijacked)
    if (activePointers.size === 1 && !draggingDwellerId && started) {
      const moved = Math.hypot(pos.x - dragStartPos.x, pos.y - dragStartPos.y);
      if (moved > 10) {
        if (dwellerHoldTimer) { clearTimeout(dwellerHoldTimer); dwellerHoldTimer = null; }
        pendingDwellerId = null;
        isPanning = true;
        document.getElementById('stage').classList.add('panning');
      }
      if (isPanning) {
        const dx = pos.x - panLastPos.x;
        const dy = pos.y - panLastPos.y;
        cam.x -= dx / cam.zoom;
        cam.y -= dy / cam.zoom;
        clampCam();
      }
      panLastPos = pos;
    }
  });

  function handlePointerEnd(e) {
    const pos = getCanvasPos(e);
    activePointers.delete(e.pointerId);
    if (activePointers.size < 2) pinchLastDist = 0;
    if (dwellerHoldTimer) { clearTimeout(dwellerHoldTimer); dwellerHoldTimer = null; }
    if (!started) return;

    if (isPanning) {
      pendingDwellerId = null;
      if (activePointers.size === 0) {
        isPanning = false;
        document.getElementById('stage').classList.remove('panning');
      }
      return;
    }

    const moved = Math.hypot(pos.x - dragStartPos.x, pos.y - dragStartPos.y);
    const wpos = screenToWorld(pos.x, pos.y);
    const cell = screenToCell(wpos.x, wpos.y);
    const isDoorZone = isPointInDoorZone2D(wpos.x, wpos.y, layout, state.rooms);
    const clickedRoom = isDoorZone ? state.rooms.find(r => r.type === 'door') : getRoomAt(cell.row, cell.col);

    if (draggingDwellerId && moved > 12) {
      const did = draggingDwellerId; draggingDwellerId = null; pendingDwellerId = null;
      if (clickedRoom && clickedRoom.type !== 'elevator') assignDwellerToRoom(did, clickedRoom.id);
      return;
    }
    const tappedDwellerId = draggingDwellerId || pendingDwellerId;
    draggingDwellerId = null;
    pendingDwellerId = null;

    if (moved > 12) return;
    if (tappedDwellerId && !buildType && !selectedDwellerId) {
      sfx.click();
      openDwellerCard(tappedDwellerId);
      return;
    }
    if (buildType) { tryBuildRoom(cell.row, cell.col, buildType); return; }
    if (selectedDwellerId) {
      if (clickedRoom && clickedRoom.type !== 'elevator') assignDwellerToRoom(selectedDwellerId, clickedRoom.id);
      else { selectedDwellerId = null; updateUI(); }
      return;
    }
    for (const d of state.dwellers) {
      const vHitH = getDwellerVisualHeight() * getDwellerHeightScale(d);
      if (d.status === 'door' && Math.hypot(wpos.x - d.x, wpos.y - (d.y - vHitH * 0.5)) < Math.max(28, vHitH * 0.65)) { acceptVisitor(d); return; }
    }
    if (clickedRoom) {
      if (!isAutoBankRoomType(clickedRoom.type) && clickedRoom.ready && !clickedRoom.incident) collectRoom(clickedRoom);
      else { sfx.click(); selectedRoomId = clickedRoom.id; renderInspector(); }
      return;
    }

    const fcZone = hitTestForecourtZone2D(wpos.x, wpos.y, state.rooms, layout);
    if (fcZone) {
      sfx.click();
      openForecourtModal(fcZone);
      return;
    }
    if (wpos.y < layout.groundY && wpos.x < layout.x0) {
      sfx.click();
      openWasteModal();
      return;
    }
    closeInspector();
  }

  canvas.addEventListener('pointerup', handlePointerEnd);
  canvas.addEventListener('pointercancel', handlePointerEnd);

  // Mouse wheel zoom
  canvas.addEventListener('wheel', e => {
    if (!started) return;
    e.preventDefault();
    const pos = getCanvasPos(e);
    const factor = e.deltaY < 0 ? 1.12 : 0.89;
    setZoom(cam.zoom * factor, pos.x, pos.y);
  }, { passive: false });

  // On-screen zoom buttons
  document.getElementById('btnZoomIn').addEventListener('click', () => { sfx.click(); setZoom(cam.zoom * 1.2); });
  document.getElementById('btnZoomOut').addEventListener('click', () => { sfx.click(); setZoom(cam.zoom / 1.2); });
  document.getElementById('btnZoomReset').addEventListener('click', () => { sfx.click(); resetCamera(); });

  window.addEventListener('keydown', e => {
    if (!started) return;
    if (e.key === 'Escape') {
      buildType = null; selectedDwellerId = null;
      document.getElementById('buildDrawer').classList.remove('show');
      document.getElementById('sysMenu')?.classList.remove('show');
      document.getElementById('viewMenu')?.classList.remove('show');
      activeResPopover = null;
      document.getElementById('resPopover')?.classList.remove('show');
      closeInspector(); updateUI();
    } else if (e.key === ' ') { e.preventDefault(); collectAll(); }
  });

  function formatOfflineDur(sec) {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    if (h > 0 && m > 0) return `${h} 小时 ${m} 分钟`;
    if (h > 0) return `${h} 小时`;
    return `${Math.max(1, m)} 分钟`;
  }

  function closeOfflineModal() {
    const el = document.getElementById('offlineModal');
    if (el) el.classList.remove('show');
    pendingOfflineReport = null;
    saveGame();
  }

  function showOfflineReportModal(report) {
    if (!report) return;
    const modal = document.getElementById('offlineModal');
    const title = document.getElementById('offlineTitle');
    const body = document.getElementById('offlineBody');
    if (!modal || !body) return;
    const durStr = formatOfflineDur(report.elapsedSec) + (report.capped ? '（已达 8 小时上限）' : '');
    if (title) title.innerHTML = `${vt.icon('clock')} 欢迎回来 · 离线 ${durStr}`;

    const g = report.gains;
    const pills = [];
    if (g.power !== 0) pills.push(`<span class="stat-chip" style="color:${g.power > 0 ? 'var(--amber)' : '#f87171'}">${vt.icon('bolt')} ${g.power > 0 ? '+' : ''}${g.power}</span>`);
    if (g.food !== 0) pills.push(`<span class="stat-chip" style="color:${g.food > 0 ? 'var(--food)' : '#f87171'}">${vt.icon('utensils')} ${g.food > 0 ? '+' : ''}${g.food}</span>`);
    if (g.water !== 0) pills.push(`<span class="stat-chip" style="color:${g.water > 0 ? 'var(--water)' : '#f87171'}">${vt.icon('droplet')} ${g.water > 0 ? '+' : ''}${g.water}</span>`);
    if (g.stim > 0) pills.push(`<span class="stat-chip" style="color:#f87171">${vt.icon('syringe')} +${g.stim}</span>`);
    if (g.radaway > 0) pills.push(`<span class="stat-chip" style="color:#a3e635">${vt.icon('radiation')} +${g.radaway}</span>`);
    if (g.caps > 0) pills.push(`<span class="stat-chip" style="color:var(--amber)">${vt.icon('coins')} +${g.caps}</span>`);
    if ((g.rawFood || 0) > 0) pills.push(`<span class="stat-chip" style="color:#4ade80">${vt.icon('leaf')} +${g.rawFood}</span>`);
    if ((g.computeUnit || 0) > 0) pills.push(`<span class="stat-chip" style="color:#38bdf8">${vt.icon('server')} +${g.computeUnit}</span>`);
    if ((g.scrapMetal || 0) > 0) pills.push(`<span class="stat-chip" style="color:#cbd5e1">${vt.icon('recycle')} +${g.scrapMetal}金</span>`);
    if ((g.recycledPlastic || 0) > 0) pills.push(`<span class="stat-chip" style="color:#60a5fa">${vt.icon('recycle')} +${g.recycledPlastic}塑</span>`);
    if ((g.btc || 0) > 0) pills.push(`<span class="stat-chip" style="color:#fb923c">${vt.icon('coinBtc')} +${g.btc.toFixed(4)}</span>`);

    const w = report.wasteSummary;
    const parts = [];
    if (pills.length) {
      parts.push(`<div style="display:flex;flex-wrap:wrap;gap:6px;margin:6px 0 10px">${pills.join('')}</div>`);
    } else {
      parts.push(`<div style="margin:6px 0 10px;color:var(--muted)">避难所仓库已满，未产生额外资源增量。</div>`);
    }

    const wLines = [];
    if (w.returned.length) wLines.push(`<span style="display:inline-flex;align-items:center;gap:5px">${vt.icon('home')} 平安归来：${w.returned.join('、')}</span>`);
    if (w.distanceKm > 0.05) wLines.push(`<span style="display:inline-flex;align-items:center;gap:5px">${vt.icon('compass')} 废土推进 +${w.distanceKm.toFixed(1)} km（触发 ${w.events} 次事件${w.caps > 0 ? `，探索暂存 +${w.caps} 瓶盖` : ''}）</span>`);
    if (w.gearDrops.length) wLines.push(`<span style="display:inline-flex;align-items:center;gap:5px">${vt.icon('box')} 发现装备：${w.gearDrops.slice(0, 6).join('、')}${w.gearDrops.length > 6 ? ` 等 ${w.gearDrops.length} 件` : ''}</span>`);
    if (wLines.length) {
      parts.push(`<div style="border-top:1px solid rgba(148,163,184,0.22);padding-top:8px;display:flex;flex-direction:column;gap:4px;font-size:12px;color:#e2e8f0">${wLines.map(x => `<div>${x}</div>`).join('')}</div>`);
    }
    parts.push(`<div style="margin-top:8px;font-size:11px;color:var(--muted)">离线净负增长止步于仓库 15% 安全线，不会发生突袭、饥饿或掉血。</div>`);
    body.innerHTML = parts.join('');
    modal.classList.add('show');

    const toastBits = [];
    if (g.power > 0) toastBits.push(`电力+${g.power}`);
    if (g.food > 0) toastBits.push(`食物+${g.food}`);
    if (g.water > 0) toastBits.push(`水源+${g.water}`);
    if (g.stim > 0) toastBits.push(`治疗针+${g.stim}`);
    if (g.radaway > 0) toastBits.push(`消辐宁+${g.radaway}`);
    if (g.caps > 0) toastBits.push(`瓶盖+${g.caps}`);
    if ((g.rawFood || 0) > 0) toastBits.push(`食材+${g.rawFood}`);
    if ((g.computeUnit || 0) > 0) toastBits.push(`算力+${g.computeUnit}`);
    if ((g.scrapMetal || 0) > 0) toastBits.push(`金属+${g.scrapMetal}`);
    if ((g.btc || 0) > 0) toastBits.push(`BTC+${g.btc.toFixed(4)}`);
    if (w.distanceKm > 0.05) toastBits.push(`废土+${w.distanceKm.toFixed(1)}km`);
    toast(`离线 ${formatOfflineDur(report.elapsedSec)} 结算：${toastBits.join(' ') || '已同步'}`, 'ok');
  }

  const _btnCloseOffline = document.getElementById('btnCloseOffline');
  if (_btnCloseOffline) _btnCloseOffline.addEventListener('click', () => { sfx.click(); closeOfflineModal(); });
  const _btnClaimOffline = document.getElementById('btnClaimOffline');
  if (_btnClaimOffline) _btnClaimOffline.addEventListener('click', () => { sfx.collect(); closeOfflineModal(); });

  document.getElementById('btnStart').addEventListener('click', () => {
    sfx.unlock(); sfx.upgrade(); started = true;
    document.getElementById('titleOverlay').style.display = 'none';
    if (!loadedFromSave) {
      document.getElementById('difficultyModal')?.classList.add('show');
    } else if (pendingOfflineReport) {
      showOfflineReportModal(pendingOfflineReport);
    } else if (state.lunchboxes > 0) {
      toast(`还有 ${state.lunchboxes} 个免费「午餐盒」等你开启！`, 'warn');
    }
  });
  document.getElementById('btnClosePowerGrid')?.addEventListener('click', () => document.getElementById('powerGridModal')?.classList.remove('show'));
  document.getElementById('btnCloseForecourt')?.addEventListener('click', () => document.getElementById('forecourtModal')?.classList.remove('show'));
  document.querySelectorAll('#fcTabs .fc-tab').forEach(btn => {
    btn.addEventListener('click', () => {
      activeForecourtTab = btn.dataset.fcTab || 'loading';
      sfx.click();
      renderForecourtModal();
    });
  });
  document.getElementById('btnPgShedP3')?.addEventListener('click', () => {
    let n = 0;
    for (const r of state.rooms) {
      if (coreRules.getRoomPriority(r.type) === 3 && !r.manualOff) { r.manualOff = true; n++; }
    }
    sfx.click();
    if (n > 0) { progressQuest('breaker', 1); toast(`已拉闸 ${n} 间辅助房间`, 'warn'); }
    else toast('当前没有运行中的辅助房间', 'info');
    renderPowerGridModal(); if (selectedRoomId) renderInspector(); updateUI(); saveGame();
  });
  document.getElementById('btnPgAllOn')?.addEventListener('click', () => {
    let n = 0;
    for (const r of state.rooms) {
      if (r.manualOff) { r.manualOff = false; n++; }
    }
    sfx.click();
    if (n > 0) { progressQuest('breaker', 1); toast(`已合闸恢复 ${n} 间房间`, 'ok'); }
    else toast('所有房间均已处于合闸状态', 'info');
    renderPowerGridModal(); if (selectedRoomId) renderInspector(); updateUI(); saveGame();
  });
  document.getElementById('btnPgOpenDebug')?.addEventListener('click', () => {
    document.getElementById('powerGridModal')?.classList.remove('show');
    openDebugModal();
  });
  const applyDifficultyChoice = (isHardcore) => {
    if (!state) return;
    state.pauseDrain = !isHardcore;
    if (!isHardcore) state.powerShedLevel = 0;
    document.getElementById('difficultyModal')?.classList.remove('show');
    syncPauseDrainUI();
    updateUI();
    saveGame();
    sfx.upgrade();
    toast(isHardcore ? '已开启硬核生存模式！祝你好运' : '已选择休闲建造模式（暂停资源流逝）', isHardcore ? 'warn' : 'ok');
  };
  document.getElementById('btnDiffCasual')?.addEventListener('click', () => applyDifficultyChoice(false));
  document.getElementById('btnDiffHardcore')?.addEventListener('click', () => applyDifficultyChoice(true));
  document.getElementById('btnCloseDifficulty')?.addEventListener('click', () => document.getElementById('difficultyModal')?.classList.remove('show'));
  document.getElementById('questToggle').addEventListener('click', () => {
    questCollapsed = !questCollapsed;
    document.getElementById('qmArrow').textContent = questCollapsed ? '▸' : '▾';
    renderQuests();
  });
  document.getElementById('btnBuild').addEventListener('click', () => {
    sfx.unlock(); sfx.click();
    pendingBuildCell = null;
    const d = document.getElementById('buildDrawer'), show = !d.classList.contains('show');
    if (show) closeAllMainModals('buildDrawer');
    d.classList.toggle('show', show); closeInspector();
    if (show) renderBuildGrid(); else { buildType = null; updateUI(); }
  });
  document.getElementById('btnCloseBuild').addEventListener('click', () => { buildType = null; pendingBuildCell = null; document.getElementById('buildDrawer').classList.remove('show'); updateUI(); });

  (() => {
    const grid = document.getElementById('buildGrid');
    if (!grid) return;
    let activeId = null;
    let startX = 0;
    let startScrollLeft = 0;
    let pointerType = '';
    let dragged = false;
    let suppressClickUntil = 0;

    grid.addEventListener('pointerdown', e => {
      if (e.button && e.button !== 0) return;
      activeId = e.pointerId;
      startX = e.clientX;
      startScrollLeft = grid.scrollLeft;
      pointerType = e.pointerType || '';
      dragged = false;
    });
    grid.addEventListener('pointermove', e => {
      if (e.pointerId !== activeId) return;
      const dx = e.clientX - startX;
      if (Math.abs(dx) > 8) dragged = true;
      if (dragged && pointerType === 'mouse') {
        grid.scrollLeft = startScrollLeft - dx;
      }
    });
    const endDrag = e => {
      if (e.pointerId !== activeId) return;
      if (dragged) suppressClickUntil = Date.now() + 260;
      activeId = null;
    };
    grid.addEventListener('pointerup', endDrag);
    grid.addEventListener('pointercancel', endDrag);
    grid.addEventListener('click', e => {
      if (dragged || Date.now() < suppressClickUntil) {
        dragged = false;
        suppressClickUntil = 0;
        e.preventDefault();
        e.stopPropagation();
      }
    }, true);
  })();
  document.getElementById('btnCloseInsp').addEventListener('click', closeInspector);
  document.getElementById('btnDwellers').addEventListener('click', () => {
    sfx.click();
    const m = document.getElementById('dwellerModal');
    if (m?.classList.contains('show')) { m.classList.remove('show'); return; }
    openDwellerModal();
  });
  document.getElementById('btnCloseDwellers').addEventListener('click', () => document.getElementById('dwellerModal').classList.remove('show'));
  document.getElementById('btnWaste').addEventListener('click', () => {
    sfx.click();
    const m = document.getElementById('wasteModal');
    if (m?.classList.contains('show')) { m.classList.remove('show'); return; }
    openWasteModal();
  });
  document.getElementById('btnCloseWaste').addEventListener('click', () => document.getElementById('wasteModal').classList.remove('show'));
  document.getElementById('btnCloseDC').addEventListener('click', () => {
    document.getElementById('dwellerCardModal').classList.remove('show');
    if (document.getElementById('wasteModal')?.classList.contains('show')) renderWasteModal();
  });
  document.getElementById('btnCloseGear').addEventListener('click', () => { document.getElementById('gearModal').classList.remove('show'); if (document.getElementById('dwellerCardModal').classList.contains('show') && gearTargetDwellerId) openDwellerCard(gearTargetDwellerId); });

  const _btnViewMenu = document.getElementById('btnViewMenu');
  const _viewMenu = document.getElementById('viewMenu');
  if (_btnViewMenu && _viewMenu) {
    _btnViewMenu.addEventListener('click', e => {
      e.stopPropagation();
      sfx.click();
      const open = _viewMenu.classList.toggle('show');
      _btnViewMenu.classList.toggle('active', open);
      _btnViewMenu.innerHTML = `${vt.icon('sliders')} 视角 ${open ? '▾' : '▴'}`;
      if (open) {
        const bar = document.getElementById('bottombar');
        const barW = bar ? bar.clientWidth : window.innerWidth;
        const menuW = _viewMenu.offsetWidth || 148;
        let offsetLeft = 0;
        let cur = _btnViewMenu;
        while (cur && cur !== bar) {
          offsetLeft += cur.offsetLeft || 0;
          cur = cur.offsetParent;
        }
        const scrollShift = _btnViewMenu.parentElement ? _btnViewMenu.parentElement.scrollLeft || 0 : 0;
        const rawLeft = Math.max(8, Math.round(offsetLeft - scrollShift));
        const maxLeft = Math.max(8, Math.round(barW - menuW - 8));
        _viewMenu.style.left = `${Math.min(rawLeft, maxLeft)}px`;
      }
    });
    _viewMenu.querySelectorAll('button').forEach(btn => {
      btn.addEventListener('click', () => {
        if (btn.id === 'btnCamMode' || btn.id === 'btnQualityTier' || btn.id === 'btnCharStyle') return; // allow rapid toggle inside menu
        _viewMenu.classList.remove('show');
        _btnViewMenu.classList.remove('active');
        _btnViewMenu.innerHTML = `${vt.icon('sliders')} 视角 ▴`;
      });
    });
    document.addEventListener('click', e => {
      if (_viewMenu.classList.contains('show') && !_viewMenu.contains(e.target) && e.target !== _btnViewMenu) {
        _viewMenu.classList.remove('show');
        _btnViewMenu.classList.remove('active');
        _btnViewMenu.innerHTML = `${vt.icon('sliders')} 视角 ▴`;
      }
    });
  }


  // ==================== VAULT FLOORPLAN MAP ====================
  const MAP_ROOM_COLORS = {
    door: '#243447',
    elevator: '#262b30',
    power: '#233b2e',
    water: '#173847',
    diner: '#3f2730',
    quarters: '#2d372b',
    medbay: '#1d3a3a',
    science: '#1e2e44',
    storage: '#2f3229',
    radio: '#233322',
    gym: '#3f2626',
    prison: '#282c34',
    bathhouse: '#163838',
    farm: '#1f3b26',
    armory: '#3b2d1d',
    recycling: '#183834',
    workshop: '#422c18',
    datacenter: '#122c3c',
    mining: '#3d2415',
  };

  const WORLD_REGIONS = [
    { id: 'vault42', name: '避难所 42 号', icon: '☢', wx: -255, wy: 0, dist: 0, loot: '大本营', isHub: true },
    { id: 'shop',    name: '废弃便利店',   icon: '🏪', wx: -90, wy: -68, dist: 0.8, loot: '基础补给' },
    { id: 'gas',     name: '红火箭加油站', icon: '⛽', wx: 65,  wy: 64,  dist: 1.8, loot: '宠物线索' },
    { id: 'relay',   name: '核能中继站',   icon: '📡', wx: 215, wy: -56, dist: 3.2, loot: '稀有能量' },
    { id: 'armory',  name: '旧城军火库',   icon: '🪖', wx: 350, wy: 38,  dist: 5.0, loot: '传说装备' }
  ];

  function isRegionUnlocked(r) {
    if (r.isHub) return true;
    const list = (state && Array.isArray(state.unlockedOutposts)) ? state.unlockedOutposts : [];
    return list.includes(r.id);
  }

  const mapCam = {
    x: 20,
    y: 0,
    zoom: 0.92,
    minZoom: 0.45,
    maxZoom: 2.6,
    inited: false,
    w: 640,
    h: 260,
    dpr: 1
  };

  function worldToMapScreen(wx, wy) {
    return {
      sx: mapCam.w * 0.5 + (wx - mapCam.x) * mapCam.zoom,
      sy: mapCam.h * 0.5 + (wy - mapCam.y) * mapCam.zoom
    };
  }

  function mapScreenToWorld(sx, sy) {
    return {
      wx: mapCam.x + (sx - mapCam.w * 0.5) / mapCam.zoom,
      wy: mapCam.y + (sy - mapCam.h * 0.5) / mapCam.zoom
    };
  }

  function resizeWorldMapCanvas() {
    const cvs = document.getElementById('worldMapCanvas');
    const board = document.getElementById('worldMapBoard');
    if (!cvs || !board) return false;
    // Use clientWidth/clientHeight for crisp native canvas sizing
    const w = Math.max(200, Math.round(board.clientWidth || 640));
    const h = Math.max(120, Math.round(board.clientHeight || 260));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (cvs.width !== Math.round(w * dpr) || cvs.height !== Math.round(h * dpr)) {
      cvs.width = Math.round(w * dpr);
      cvs.height = Math.round(h * dpr);
    }
    mapCam.w = w; mapCam.h = h; mapCam.dpr = dpr;
    return true;
  }

  function drawRoundRectPath(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w * 0.5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function renderMapModal() {
    if (!resizeWorldMapCanvas()) return;
    initWorldMapEvents();
    const cvs = document.getElementById('worldMapCanvas');
    const ctx = cvs.getContext('2d');
    const { w, h, dpr, zoom } = mapCam;

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Background (Dark Terminal Slate)
    ctx.fillStyle = '#08101f';
    ctx.fillRect(0, 0, w, h);

    // World-anchored pan/zoom grid
    const gridStep = 48;
    const tl = mapScreenToWorld(0, 0);
    const br = mapScreenToWorld(w, h);
    const startX = Math.floor(tl.wx / gridStep) * gridStep;
    const endX = Math.ceil(br.wx / gridStep) * gridStep;
    const startY = Math.floor(tl.wy / gridStep) * gridStep;
    const endY = Math.ceil(br.wy / gridStep) * gridStep;

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.1)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let gx = startX; gx <= endX; gx += gridStep) {
      const sx = worldToMapScreen(gx, 0).sx;
      ctx.moveTo(sx, 0); ctx.lineTo(sx, h);
    }
    for (let gy = startY; gy <= endY; gy += gridStep) {
      const sy = worldToMapScreen(0, gy).sy;
      ctx.moveTo(0, sy); ctx.lineTo(w, sy);
    }
    ctx.stroke();

    // Subtle radar range rings around Vault 42
    const origin = WORLD_REGIONS[0];
    const op = worldToMapScreen(origin.wx, origin.wy);
    const glow = ctx.createRadialGradient(op.sx, op.sy, 8, op.sx, op.sy, 220 * zoom);
    glow.addColorStop(0, 'rgba(56, 189, 248, 0.14)');
    glow.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(56, 189, 248, 0.14)';
    ctx.setLineDash([4, 6]);
    [130, 260, 420].forEach(rad => {
      ctx.beginPath();
      ctx.arc(op.sx, op.sy, rad * zoom, 0, Math.PI * 2);
      ctx.stroke();
    });
    ctx.setLineDash([]);

    // Route connections (bright green for unlocked segments, dashed muted for locked)
    for (let i = 0; i < WORLD_REGIONS.length - 1; i++) {
      const a = WORLD_REGIONS[i], b = WORLD_REGIONS[i + 1];
      const p1 = worldToMapScreen(a.wx, a.wy);
      const p2 = worldToMapScreen(b.wx, b.wy);
      const activeSeg = isRegionUnlocked(a) && isRegionUnlocked(b);
      ctx.beginPath();
      ctx.strokeStyle = activeSeg ? 'rgba(74, 222, 128, 0.72)' : 'rgba(143, 179, 150, 0.34)';
      ctx.lineWidth = Math.max(1.2, (activeSeg ? 2.4 : 1.7) * zoom);
      ctx.setLineDash(activeSeg ? [] : [6 * zoom, 5 * zoom]);
      ctx.moveTo(p1.sx, p1.sy);
      ctx.lineTo(p2.sx, p2.sy);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // Draw region nodes
    const cardW = 122 * zoom;
    const cardH = 68 * zoom;
    const radius = 10 * zoom;
    let unlockedCount = 0;
    WORLD_REGIONS.forEach(r => {
      const unlocked = isRegionUnlocked(r);
      if (unlocked) unlockedCount++;
      const p = worldToMapScreen(r.wx, r.wy);
      const x = p.sx - cardW * 0.5;
      const y = p.sy - cardH * 0.5;

      ctx.save();
      drawRoundRectPath(ctx, x, y, cardW, cardH, radius);
      if (unlocked) {
        ctx.shadowColor = r.isHub ? 'rgba(250, 204, 21, 0.38)' : 'rgba(74, 222, 128, 0.3)';
        ctx.shadowBlur = 14 * zoom;
        ctx.fillStyle = r.isHub ? 'rgba(24, 38, 22, 0.96)' : 'rgba(15, 35, 27, 0.95)';
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.lineWidth = Math.max(1.5, 2.2 * zoom);
        ctx.strokeStyle = r.isHub ? '#facc15' : '#4ade80';
        ctx.stroke();
      } else {
        ctx.fillStyle = 'rgba(12, 20, 14, 0.86)';
        ctx.fill();
        ctx.lineWidth = Math.max(1, 1.2 * zoom);
        ctx.strokeStyle = 'rgba(143, 179, 150, 0.48)';
        ctx.setLineDash([4 * zoom, 3 * zoom]);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `${Math.max(11, Math.round(17 * zoom))}px sans-serif`;
      ctx.fillStyle = unlocked ? '#fef08a' : '#8fb396';
      ctx.fillText(unlocked ? r.icon : '🔒', p.sx, p.sy - 15 * zoom);

      ctx.font = `800 ${Math.max(9, Math.round(11.5 * zoom))}px sans-serif`;
      ctx.fillStyle = unlocked ? (r.isHub ? '#facc15' : '#86efac') : '#8fb396';
      ctx.fillText(r.name, p.sx, p.sy + 5 * zoom);

      ctx.font = `600 ${Math.max(8, Math.round(9.5 * zoom))}px sans-serif`;
      ctx.fillStyle = unlocked ? '#4ade80' : 'rgba(143, 179, 150, 0.72)';
      const statusTxt = r.isHub ? '当前所在' : (unlocked ? `${r.dist}km · ${r.loot}` : `探索 ${r.dist}km 解锁`);
      ctx.fillText(statusTxt, p.sx, p.sy + 21 * zoom);
      ctx.restore();
    });

    ctx.restore();

    const zTxt = document.getElementById('mapZoomTxt');
    if (zTxt) zTxt.textContent = Math.round(mapCam.zoom * 100) + '%';
    const sumEl = document.getElementById('mapSummary');
    if (sumEl) sumEl.textContent = '派居民前往废土探险，按推进里程自动解锁新据点与宠物线索';
    const statEl = document.getElementById('mapStatsText');
    if (statEl) statEl.textContent = `已解锁据点：${unlockedCount} / ${WORLD_REGIONS.length}`;
  }

  function mapZoomBy(factor, anchorSx, anchorSy) {
    const ax = anchorSx != null ? anchorSx : mapCam.w * 0.5;
    const ay = anchorSy != null ? anchorSy : mapCam.h * 0.5;
    const before = mapScreenToWorld(ax, ay);
    mapCam.zoom = clamp(mapCam.zoom * factor, mapCam.minZoom, mapCam.maxZoom);
    mapCam.x = before.wx - (ax - mapCam.w * 0.5) / mapCam.zoom;
    mapCam.y = before.wy - (ay - mapCam.h * 0.5) / mapCam.zoom;
    renderMapModal();
  }

  function initWorldMapEvents() {
    if (mapCam.inited) return;
    mapCam.inited = true;
    const cvs = document.getElementById('worldMapCanvas');
    if (!cvs) return;

    const ptrs = new Map();
    let dragDist = 0, lastPinch = 0, downPos = null;

    const toLocalDelta = (rawDx, rawDy) => ({ dx: rawDx, dy: rawDy });

    const toLocalPoint = (clientX, clientY) => {
      const rect = cvs.getBoundingClientRect();
      return { sx: clientX - rect.left, sy: clientY - rect.top };
    };

    cvs.addEventListener('pointerdown', e => {
      e.preventDefault();
      try { cvs.setPointerCapture(e.pointerId); } catch (err) {}
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (ptrs.size === 1) {
        dragDist = 0;
        downPos = toLocalPoint(e.clientX, e.clientY);
      } else if (ptrs.size === 2) {
        const [a, b] = [...ptrs.values()];
        lastPinch = Math.hypot(b.x - a.x, b.y - a.y);
      }
    });

    cvs.addEventListener('pointermove', e => {
      if (!ptrs.has(e.pointerId)) return;
      const prev = ptrs.get(e.pointerId);
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (ptrs.size === 1) {
        const { dx, dy } = toLocalDelta(e.clientX - prev.x, e.clientY - prev.y);
        dragDist += Math.hypot(dx, dy);
        mapCam.x = clamp(mapCam.x - dx / mapCam.zoom, -650, 650);
        mapCam.y = clamp(mapCam.y - dy / mapCam.zoom, -420, 420);
        renderMapModal();
      } else if (ptrs.size === 2) {
        const [a, b] = [...ptrs.values()];
        const dist = Math.hypot(b.x - a.x, b.y - a.y);
        if (lastPinch > 8 && dist > 8) {
          const mid = toLocalPoint((a.x + b.x) * 0.5, (a.y + b.y) * 0.5);
          mapZoomBy(dist / lastPinch, mid.sx, mid.sy);
        }
        lastPinch = dist;
      }
    });

    const endPtr = e => {
      if (!ptrs.has(e.pointerId)) return;
      const wasSingleTap = ptrs.size === 1 && dragDist < 8 && downPos;
      ptrs.delete(e.pointerId);
      if (ptrs.size < 2) lastPinch = 0;
      if (wasSingleTap) {
        const wPt = mapScreenToWorld(downPos.sx, downPos.sy);
        for (const r of WORLD_REGIONS) {
          if (Math.abs(wPt.wx - r.wx) <= 62 && Math.abs(wPt.wy - r.wy) <= 35) {
            sfx.click();
            if (r.isHub) {
              closeMapModal();
              toast('当前已在避难所 42 号', 'ok');
            } else if (isRegionUnlocked(r)) {
              closeMapModal();
              toast(`${r.name} 已开放 · 掉落方向：${r.loot}`, 'ok');
              openWasteModal();
            } else {
              toast(`需在废土探险推进至 ${r.dist}km 解锁「${r.name}」（${r.loot}）`, 'warn');
            }
            break;
          }
        }
      }
      if (ptrs.size === 0) downPos = null;
    };
    cvs.addEventListener('pointerup', endPtr);
    cvs.addEventListener('pointercancel', endPtr);

    cvs.addEventListener('wheel', e => {
      e.preventDefault();
      const pt = toLocalPoint(e.clientX, e.clientY);
      mapZoomBy(e.deltaY < 0 ? 1.14 : 0.88, pt.sx, pt.sy);
    }, { passive: false });

    const btnIn = document.getElementById('mapZoomIn');
    const btnOut = document.getElementById('mapZoomOut');
    const btnReset = document.getElementById('mapZoomReset');
    if (btnIn) btnIn.onclick = () => { sfx.click(); mapZoomBy(1.22); };
    if (btnOut) btnOut.onclick = () => { sfx.click(); mapZoomBy(0.82); };
    if (btnReset) btnReset.onclick = () => {
      sfx.click();
      mapCam.x = 20; mapCam.y = 0; mapCam.zoom = 0.92;
      renderMapModal();
    };
  }

  function openMapModal() {
    closeAllMainModals('mapModal');
    renderMapModal();
    const m = document.getElementById('mapModal');
    if (m) m.classList.add('show');
  }
  function closeMapModal() {
    const m = document.getElementById('mapModal');
    if (m) m.classList.remove('show');
  }

  document.getElementById('btnMap').addEventListener('click', () => { sfx.click(); openMapModal(); });
  document.getElementById('mapCloseBtn').addEventListener('click', () => { sfx.click(); closeMapModal(); });
  document.getElementById('mapModal').addEventListener('click', e => { if (e.target.id === 'mapModal') closeMapModal(); });
  document.getElementById('mapCenterBtn').addEventListener('click', () => {
    sfx.click();
    closeMapModal();
  });

  document.getElementById('btnOpenBox').addEventListener('click', () => {
    sfx.click();
    const m = document.getElementById('lunchboxModal');
    if (m?.classList.contains('show')) { m.classList.remove('show'); return; }
    openLunchboxModal();
  });
  document.getElementById('btnCloseLB').addEventListener('click', () => document.getElementById('lunchboxModal').classList.remove('show'));
  document.getElementById('btnCollectAll').addEventListener('click', () => { sfx.unlock(); collectAll(); });
  document.getElementById('btnCancelMode').addEventListener('click', () => { buildType = null; pendingBuildCell = null; selectedDwellerId = null; document.getElementById('buildDrawer').classList.remove('show'); updateUI(); });
  document.getElementById('doorAlert').addEventListener('click', () => { const v = state.dwellers.find(d => d.status === 'door'); if (v) acceptVisitor(v); });
  document.getElementById('btnRotate')?.addEventListener('click', () => { sfx.click(); toggleFullscreenLandscape(); });
  // ==================== PAUSE DRAIN & ONI SCHEDULE MODAL ====================
  let schedBrush = 'eat';
  let schedSelectedDwellerId = null;
  let schedPaintMode = false;
  let schedPainting = false;
  let lastPaintedKey = '';

  function syncSchedModeUI() {
    const btn = document.getElementById('btnSchedModeToggle');
    const body = document.getElementById('schedBody');
    if (btn) {
      btn.classList.toggle('active', schedPaintMode);
      btn.textContent = schedPaintMode ? '涂色模式' : '滚动模式';
    }
    if (body) body.classList.toggle('is-paint-mode', schedPaintMode);
  }
  document.getElementById('btnSchedModeToggle')?.addEventListener('click', () => {
    sfx.click();
    schedPaintMode = !schedPaintMode;
    schedPainting = false;
    lastPaintedKey = '';
    syncSchedModeUI();
  });

  function syncPauseDrainUI() {
    const paused = Boolean(state && state.pauseDrain);
    const bDbg = document.getElementById('btnDbgPauseDrain');
    if (bDbg) {
      bDbg.innerHTML = paused ? `${vt.icon('snowflake')} 开启硬核消耗（当前暂停）` : `${vt.icon('play')} 暂停硬核消耗（当前运行）`;
      bDbg.classList.toggle('paused', paused);
    }
    const dayChip = document.getElementById('chipDay');
    if (dayChip) {
      dayChip.title = paused
        ? '1×=12min/天 · 资源流逝已暂停（可在 调试面板 开启硬核模式）'
        : '1×=12min/天 · 2×=6min/天 · 3×=4min/天（点击查看详情）';
    }
  }

  function renderDebugModal() {
    if (!state) return;
    const clk = dayTimeToClock(state.dayTime || 0, DAY_DURATION_SEC);
    const badge = document.getElementById('dbgClockBadge');
    if (badge) badge.innerHTML = `${vt.phase(clk.phase)} D${state.day || 1} ${clk.text} · ${clk.phaseLabel}`;
    syncPauseDrainUI();
    const statsEl = document.getElementById('dbgStats');
    if (statsEl) {
      const vaultDs = state.dwellers.filter(d => d.status === 'vault');
      const fedN = vaultDs.filter(d => (d.fedTimer || 0) > 0).length;
      const restedN = vaultDs.filter(d => (d.restedTimer || 0) > 0).length;
      const shedLv = state.powerShedLevel || 0;
      statsEl.innerHTML = `
        <div class="dbg-stat-card"><span>地下网格规模</span><b>${COLS} × ${ROWS}</b></div>
        <div class="dbg-stat-card"><span>供电限电等级</span><b style="color:${shedLv === 0 ? '#4ade80' : '#f87171'}">${state.pauseDrain ? '已暂停' : `L${shedLv}`}</b></div>
        <div class="dbg-stat-card"><span>饱腹加成居民</span><b style="color:#fdba74">${fedN} / ${vaultDs.length}</b></div>
        <div class="dbg-stat-card"><span>精力加成居民</span><b style="color:#c7d2fe">${restedN} / ${vaultDs.length}</b></div>
      `;
    }
    const popMeta = document.getElementById('dbgPopMeta');
    const vaultPop = state.dwellers.filter(d => d.status === 'vault').length;
    const totalPop = state.dwellers.filter(d => d.status !== 'door').length;
    const maxR = getMaxResources();
    if (popMeta) popMeta.textContent = `避难所 ${vaultPop} · 总人口 ${totalPop}/${maxR.pop}`;
    const btnRem = document.getElementById('btnDbgRemoveDweller');
    if (btnRem) {
      const removable = state.dwellers.filter(d => d.status === 'vault' && !d.legend && !d.detained).length;
      btnRem.disabled = totalPop <= 1 || removable <= 0;
    }
    const roomSel = document.getElementById('dbgIncidentRoom');
    if (roomSel) {
      const prev = roomSel.value || 'door';
      const opts = [
        '<option value="door">避难所大门</option>',
        '<option value="random">随机房间</option>',
      ];
      for (const r of state.rooms) {
        if (r.type === 'door' || r.type === 'elevator') continue;
        opts.push(`<option value="${r.id}">${ROOM_TYPES[r.type]?.name || r.type} (B${r.row})</option>`);
      }
      roomSel.innerHTML = opts.join('');
      if ([...roomSel.options].some(o => o.value === prev)) roomSel.value = prev;
    }
  }

  function openDebugModal() {
    closeAllMainModals('debugModal');
    renderDebugModal();
    document.getElementById('debugModal')?.classList.add('show');
  }

  function togglePauseDrain() {
    if (!state) return;
    state.pauseDrain = !state.pauseDrain;
    if (state.pauseDrain) state.powerShedLevel = 0;
    syncPauseDrainUI();
    if (document.getElementById('debugModal')?.classList.contains('show')) renderDebugModal();
    updateUI();
    saveGame();
    toast(state.pauseDrain ? '已暂停硬核资源消耗（调试模式）' : '已开启硬核资源流逝模式！', state.pauseDrain ? 'info' : 'warn');
  }

  function dispatchScheduleForGroup(scheduleId) {
    if (!state) return;
    const schedules = ensureSchedules(state.schedules);
    const clk = dayTimeToClock(state.dayTime || 0, DAY_DURATION_SEC);
    for (const d of state.dwellers) {
      if (d.status !== 'vault' || d.downed) continue;
      if (scheduleId && (d.scheduleId || schedules[0].id) !== scheduleId) continue;
      if (d.homeRoomId == null && d.roomId != null) d.homeRoomId = d.roomId;
      const dwSched = getDwellerSchedule(schedules, d.scheduleId);
      const act = getActivityAtHour(schedules, d.scheduleId, clk.hour);
      d.scheduleActivity = act;
      const wantRoomId = resolveTargetRoomForActivity(
        act,
        state.rooms,
        d.homeRoomId ?? d.roomId,
        d.roomId,
        dwSched,
        (rm, role) => canDwellerOccupyRoom(d, rm, role),
      );
      if (wantRoomId != null && d.roomId !== wantRoomId) {
        startDwellerTravel(d, wantRoomId, 'schedule');
      } else if (wantRoomId == null || d.roomId === wantRoomId) {
        d.sleeping = (act === 'sleep');
        if (act === 'eat') d.fedTimer = ROUTINE_BUFF_DURATION_SEC;
        if (act === 'sleep') d.restedTimer = ROUTINE_BUFF_DURATION_SEC;
      }
    }
  }

  function jumpGameToHour(hour) {
    if (!state) return;
    state.dayTime = clockHourToDayTime(hour, DAY_DURATION_SEC);
    for (const d of state.dwellers) { d.mealPending = false; d.mealGraceTimer = 0; }
    const clk = dayTimeToClock(state.dayTime, DAY_DURATION_SEC);
    dispatchScheduleForGroup(null);
    toast(`⏰ 时间已跳转至 第 ${state.day || 1} 天 ${clk.text}（${clk.phaseLabel}）`);
    updateUI();
    if (document.getElementById('scheduleModal')?.classList.contains('show')) {
      renderScheduleModal();
    }
    if (document.getElementById('debugModal')?.classList.contains('show')) {
      renderDebugModal();
    }
    saveGame();
  }

  function syncSchedulePlayhead(curHour) {
    document.querySelectorAll('#schedBody .sched-ruler-cell').forEach(el => {
      el.classList.toggle('now', Number(el.dataset.hour) === curHour);
    });
    document.querySelectorAll('#schedBody .sched-cell').forEach(el => {
      el.classList.toggle('now-col', Number(el.dataset.hour) === curHour);
    });
  }

  function paintScheduleCell(schedId, hour, el) {
    const schedules = ensureSchedules(state.schedules);
    state.schedules = schedules;
    const target = schedules.find(s => s.id === schedId);
    if (!target) return;
    target.blocks[hour] = schedBrush;
    const meta = SCHEDULE_ACTIVITIES[schedBrush] || SCHEDULE_ACTIVITIES.work;
    if (el) {
      el.style.background = meta.bg;
      el.textContent = meta.short;
      el.title = `${String(hour).padStart(2, '0')}:00 · ${meta.label}`;
    }
    saveGame();
  }

  function renderScheduleModal() {
    if (!state) return;
    state.schedules = ensureSchedules(state.schedules);
    const clk = dayTimeToClock(state.dayTime || 0, DAY_DURATION_SEC);
    const badge = document.getElementById('schedClockBadge');
    if (badge) badge.innerHTML = `${vt.phase(clk.phase)} D${state.day || 1} ${clk.text} · ${clk.phaseLabel}`;
    syncPauseDrainUI();

    const brushWrap = document.getElementById('schedBrushes');
    if (brushWrap) {
      brushWrap.innerHTML = '';
      for (const act of ACTIVITY_ORDER) {
        const meta = SCHEDULE_ACTIVITIES[act];
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'sched-brush-btn' + (schedBrush === act ? ' active' : '');
        btn.style.background = schedBrush === act ? meta.bg : 'rgba(9, 13, 22, 0.92)';
        btn.style.color = schedBrush === act ? '#0F172A' : meta.color;
        btn.innerHTML = `${vt.activity(act)} ${meta.label}`;
        btn.title = meta.desc;
        btn.onclick = () => {
          sfx.click();
          schedBrush = act;
          renderScheduleModal();
        };
        brushWrap.appendChild(btn);
      }
    }

    const body = document.getElementById('schedBody');
    if (!body) return;
    syncSchedModeUI();
    if (!body.dataset.paintBound) {
      body.dataset.paintBound = '1';
      body.addEventListener('pointermove', e => {
        if (!schedPainting) return;
        const target = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('.sched-cell');
        if (!target) return;
        const sid = target.dataset.schedId;
        const hr = Number(target.dataset.hour);
        if (!sid || !Number.isFinite(hr)) return;
        const k = `${sid}:${hr}`;
        if (k === lastPaintedKey) return;
        lastPaintedKey = k;
        paintScheduleCell(sid, hr, target);
      });
    }
    body.innerHTML = '';

    const wrap = document.createElement('div');
    wrap.className = 'sched-grid-wrap';

    // 24-hour clickable time ruler
    const ruler = document.createElement('div');
    ruler.className = 'sched-ruler';
    const rTitle = document.createElement('div');
    rTitle.style.fontSize = '10px';
    rTitle.style.color = 'var(--muted)';
    rTitle.textContent = '作息组 / 小时';
    ruler.appendChild(rTitle);
    for (let h = 0; h < 24; h++) {
      const hc = document.createElement('div');
      hc.className = 'sched-ruler-cell' + (h === clk.hour ? ' now' : '');
      hc.dataset.hour = String(h);
      hc.textContent = String(h);
      hc.title = `点击跳转到 ${String(h).padStart(2, '0')}:00`;
      hc.onclick = () => { sfx.click(); jumpGameToHour(h); };
      ruler.appendChild(hc);
    }
    wrap.appendChild(ruler);

    const vaultDwellers = state.dwellers.filter(d => d.status === 'vault');
    for (const sched of state.schedules) {
      const row = document.createElement('div');
      row.className = 'sched-row';

      const top = document.createElement('div');
      top.className = 'sched-row-top';
      const nameBox = document.createElement('div');
      nameBox.className = 'sched-row-name';
      const nameSpan = document.createElement('span');
      nameSpan.textContent = sched.name;
      nameBox.appendChild(nameSpan);
      if (!sched.builtin && state.schedules.length > 1) {
        const del = document.createElement('button');
        del.type = 'button';
        del.className = 'sched-del-btn';
        del.textContent = '×';
        del.title = '删除此作息组';
        del.onclick = () => {
          sfx.click();
          const fallbackId = state.schedules.find(s => s.id !== sched.id)?.id || 'default';
          for (const d of state.dwellers) {
            if (d.scheduleId === sched.id) d.scheduleId = fallbackId;
          }
          state.schedules = state.schedules.filter(s => s.id !== sched.id);
          saveGame();
          renderScheduleModal();
        };
        nameBox.appendChild(del);
      }
      top.appendChild(nameBox);

      for (let h = 0; h < 24; h++) {
        const act = sched.blocks[h] || 'work';
        const meta = SCHEDULE_ACTIVITIES[act] || SCHEDULE_ACTIVITIES.work;
        const cell = document.createElement('div');
        cell.className = 'sched-cell' + (h === clk.hour ? ' now-col' : '');
        cell.dataset.schedId = sched.id;
        cell.dataset.hour = String(h);
        cell.style.background = meta.bg;
        cell.textContent = meta.short;
        cell.title = `${String(h).padStart(2, '0')}:00 · ${meta.label}`;
        cell.addEventListener('pointerdown', e => {
          if (schedPaintMode || e.pointerType === 'mouse') {
            e.preventDefault();
            schedPainting = true;
            lastPaintedKey = `${sched.id}:${h}`;
            paintScheduleCell(sched.id, h, cell);
          }
        });
        cell.addEventListener('click', () => {
          if (schedPaintMode) return;
          const k = `${sched.id}:${h}`;
          if (k === lastPaintedKey) return;
          lastPaintedKey = '';
          paintScheduleCell(sched.id, h, cell);
        });
        top.appendChild(cell);
      }
      row.appendChild(top);

      // Assigned dwellers strip
      const dwWrap = document.createElement('div');
      dwWrap.className = 'sched-dwellers';
      const assigned = vaultDwellers.filter(d => (d.scheduleId || state.schedules[0].id) === sched.id);
      for (const d of assigned) {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'sched-dw-chip' + (schedSelectedDwellerId === d.id ? ' selected' : '');
        const actKey = d.scheduleActivity || 'work';
        chip.innerHTML = `${vt.activity(actKey)} ${d.name}`;
        chip.title = schedSelectedDwellerId === d.id ? '点击其他作息组的「移入」按钮即可换组' : '点击选中此居民以切换作息组';
        chip.onclick = () => {
          sfx.click();
          schedSelectedDwellerId = schedSelectedDwellerId === d.id ? null : d.id;
          renderScheduleModal();
        };
        dwWrap.appendChild(chip);
      }
      if (schedSelectedDwellerId != null) {
        const selDw = vaultDwellers.find(d => d.id === schedSelectedDwellerId);
        if (selDw && (selDw.scheduleId || state.schedules[0].id) !== sched.id) {
          const moveBtn = document.createElement('button');
          moveBtn.type = 'button';
          moveBtn.className = 'sched-dw-assign';
          moveBtn.textContent = `↙ 移入 ${selDw.name}`;
          moveBtn.onclick = () => {
            sfx.click();
            selDw.scheduleId = sched.id;
            schedSelectedDwellerId = null;
            saveGame();
            toast(`${selDw.name} 已切换至「${sched.name}」`);
            renderScheduleModal();
          };
          dwWrap.appendChild(moveBtn);
        }
      } else if (assigned.length === 0) {
        const emptyLbl = document.createElement('span');
        emptyLbl.style.fontSize = '10.5px';
        emptyLbl.style.color = 'var(--muted)';
        emptyLbl.textContent = '暂无分配居民（点击其他居民名片后可移入）';
        dwWrap.appendChild(emptyLbl);
      }
      row.appendChild(dwWrap);

      // Per-group designated Diner, Bathhouse & Quarters selectors
      const diners = state.rooms.filter(r => r.type === 'diner').sort((a, b) => a.row - b.row || a.col - b.col);
      const bathhouses = state.rooms.filter(r => r.type === 'bathhouse').sort((a, b) => a.row - b.row || a.col - b.col);
      const quarters = state.rooms.filter(r => r.type === 'quarters').sort((a, b) => a.row - b.row || a.col - b.col);
      const prefsBar = document.createElement('div');
      prefsBar.className = 'sched-prefs';

      const makePrefSelect = (labelHtml, roomsList, curVal, onPick) => {
        const wrapItem = document.createElement('label');
        wrapItem.className = 'sched-pref-item';
        const span = document.createElement('span');
        span.innerHTML = labelHtml;
        span.style.display = 'inline-flex';
        span.style.alignItems = 'center';
        span.style.gap = '4px';
        wrapItem.appendChild(span);
        const sel = document.createElement('select');
        sel.className = 'sched-pref-select';
        const optAuto = document.createElement('option');
        optAuto.value = '';
        optAuto.textContent = roomsList.length ? '自动选择' : '暂无该类房间';
        sel.appendChild(optAuto);
        roomsList.forEach((rm, idx) => {
          const opt = document.createElement('option');
          opt.value = String(rm.id);
          opt.textContent = `B${rm.row} · ${ROOM_TYPES[rm.type]?.name || rm.type} ${idx + 1}`;
          if (curVal === rm.id) opt.selected = true;
          sel.appendChild(opt);
        });
        sel.disabled = roomsList.length === 0;
        sel.addEventListener('change', () => {
          sfx.click();
          onPick(sel.value ? Number(sel.value) : null);
        });
        wrapItem.appendChild(sel);
        return wrapItem;
      };

      prefsBar.appendChild(makePrefSelect(`${vt.icon('utensils')} 专属餐厅`, diners, sched.preferredDinerId ?? null, id => {
        sched.preferredDinerId = id;
        dispatchScheduleForGroup(sched.id);
        saveGame();
        toast(id ? `已为「${sched.name}」指定专属餐厅` : `「${sched.name}」已恢复自动选择餐厅`);
      }));
      prefsBar.appendChild(makePrefSelect(`${vt.icon('bath')} 专属浴室`, bathhouses, sched.preferredBathhouseId ?? null, id => {
        sched.preferredBathhouseId = id;
        dispatchScheduleForGroup(sched.id);
        saveGame();
        toast(id ? `已为「${sched.name}」指定专属浴室` : `「${sched.name}」已恢复自动选择浴室`);
      }));
      prefsBar.appendChild(makePrefSelect(`${vt.icon('bed')} 专属宿舍`, quarters, sched.preferredQuartersId ?? null, id => {
        sched.preferredQuartersId = id;
        dispatchScheduleForGroup(sched.id);
        saveGame();
        toast(id ? `已为「${sched.name}」指定专属宿舍` : `「${sched.name}」已恢复自动选择宿舍`);
      }));

      row.appendChild(prefsBar);
      wrap.appendChild(row);
    }

    body.appendChild(wrap);
  }

  function openScheduleModal() {
    closeAllMainModals('scheduleModal');
    schedSelectedDwellerId = null;
    renderScheduleModal();
    document.getElementById('scheduleModal')?.classList.add('show');
  }

  window.addEventListener('pointerup', () => { schedPainting = false; lastPaintedKey = ''; });
  window.addEventListener('pointercancel', () => { schedPainting = false; lastPaintedKey = ''; });

  document.getElementById('btnOpenDebug')?.addEventListener('click', () => { sfx.click(); openDebugModal(); });
  document.getElementById('btnCloseDebug')?.addEventListener('click', () => {
    document.getElementById('debugModal')?.classList.remove('show');
  });
  document.getElementById('btnDbgPauseDrain')?.addEventListener('click', () => { sfx.click(); togglePauseDrain(); });
  document.querySelectorAll('[data-dbg-caps]').forEach(btn => {
    btn.addEventListener('click', () => {
      if (!state) return;
      const amt = Math.max(0, Number(btn.dataset.dbgCaps) || 0);
      state.caps = (state.caps || 0) + amt;
      sfx.collect();
      toast(`调试：已增加 +${amt} 瓶盖`, 'ok');
      updateUI();
      if (document.getElementById('debugModal')?.classList.contains('show')) renderDebugModal();
      saveGame();
    });
  });
  document.getElementById('btnDbgTriggerIncident')?.addEventListener('click', () => {
    if (!state) return;
    const typeSel = document.getElementById('dbgIncidentType');
    const roomSel = document.getElementById('dbgIncidentRoom');
    const kind = typeSel?.value || 'raider';
    const targetVal = roomSel?.value || 'door';
    let targetRoom = null;
    if (targetVal === 'door') {
      targetRoom = state.rooms.find(r => r.type === 'door') || state.rooms[0];
    } else if (targetVal === 'random') {
      const pool = state.rooms.filter(r => r.type !== 'elevator' && !r.incident);
      targetRoom = pool.length ? pick(pool) : (state.rooms.find(r => r.type === 'door') || state.rooms[0]);
    } else {
      targetRoom = getRoomById(Number(targetVal)) || state.rooms[0];
    }
    if (!targetRoom) return;
    if (targetRoom.incident) {
      toast(`${ROOM_TYPES[targetRoom.type]?.name || '目标房间'} 已有灾害进行中`, 'warn');
      return;
    }
    triggerIncident(targetRoom, kind);
    updateUI();
    saveGame();
  });
  document.getElementById('btnDbgAddDweller')?.addEventListener('click', () => {
    if (!state) return;
    const door = state.rooms.find(r => r.type === 'door') || state.rooms[0];
    const dw = makeDweller({
      status: 'vault',
      roomId: door ? door.id : null,
      weapon: 'pistol',
      outfit: 'vault',
    });
    const spawnX = getDoorAcceptSpawnX2D(state.rooms, layout);
    dw.x = spawnX;
    dw.targetX = spawnX;
    dw.y = layout.groundY - 6;
    const openWork = state.rooms.find(r => r.type !== 'door' && r.type !== 'elevator' && getReservedWorkersInRoom(r.id).length < getRoomMaxWorkers(r));
    dw.homeRoomId = openWork ? openWork.id : (door ? door.id : null);
    state.dwellers.push(dw);
    if (typeof backfillCodex === 'function') backfillCodex(state);
    if (openWork) startDwellerTravel(dw, openWork.id, 'schedule');
    const maxR = getMaxResources();
    const curPop = state.dwellers.filter(d => d.status !== 'door').length;
    sfx.upgrade();
    toast(curPop > maxR.pop ? `调试：已生成 ${dw.name}（超员 ${curPop}/${maxR.pop}）` : `调试：已生成新居民 ${dw.name}`, 'ok');
    updateUI();
    renderDebugModal();
    saveGame();
  });
  document.getElementById('btnDbgRemoveDweller')?.addEventListener('click', () => {
    if (!state) return;
    const totalPop = state.dwellers.filter(d => d.status !== 'door').length;
    if (totalPop <= 1) {
      toast('至少保留 1 名居民', 'warn');
      return;
    }
    const candidates = state.dwellers.filter(d => d.status === 'vault' && !d.legend && !d.detained);
    const victim = candidates.find(d => !d.travelState && !d.medbayPatient) || candidates[0];
    if (!victim) {
      toast('当前无可移除的普通在所居民', 'warn');
      return;
    }
    const idx = state.dwellers.findIndex(d => d.id === victim.id);
    if (idx >= 0) state.dwellers.splice(idx, 1);
    if (selectedDwellerId === victim.id) selectedDwellerId = null;
    if (draggingDwellerId === victim.id) draggingDwellerId = null;
    if (gearTargetDwellerId === victim.id) gearTargetDwellerId = null;
    if (state.prisonState && state.prisonState[victim.id]) delete state.prisonState[victim.id];
    sfx.click();
    toast(`调试：已移除居民 ${victim.name}`, 'info');
    updateUI();
    renderDebugModal();
    if (selectedRoomId) renderInspector();
    saveGame();
  });
  document.getElementById('btnSchedule')?.addEventListener('click', () => {
    sfx.click();
    const m = document.getElementById('scheduleModal');
    if (m?.classList.contains('show')) { m.classList.remove('show'); return; }
    openScheduleModal();
  });
  document.getElementById('btnDwellerToSchedule')?.addEventListener('click', () => { sfx.click(); openScheduleModal(); });
  document.getElementById('btnCloseSchedule')?.addEventListener('click', () => {
    document.getElementById('scheduleModal')?.classList.remove('show');
  });
  for (const backdropId of [
    'dwellerModal',
    'scheduleModal',
    'wasteModal',
    'lunchboxModal',
    'backpackModal',
    'controlPanelModal',
    'powerGridModal',
    'debugModal',
    'dwellerCardModal',
    'gearModal',
    'confirmModal',
    'difficultyModal',
    'iosInstallModal',
  ]) {
    document.getElementById(backdropId)?.addEventListener('click', e => {
      if (e.target && e.target.id === backdropId) {
        document.getElementById(backdropId)?.classList.remove('show');
      }
    });
  }

  // ==================== UI-10: BACKPACK & 24H CONTROL PANEL ====================
  let bpLastSig = '';
  let cpLastSig = '';
  let cpTab = 'overview';
  let cpSelectedHour = null;
  let cpSimPower = false;
  let cpSimMiningOff = false;

  function openBackpackModal() {
    closeAllMainModals('backpackModal');
    bpLastSig = '';
    renderBackpackModal(true);
    document.getElementById('backpackModal')?.classList.add('show');
  }

  function closeBackpackModal() {
    document.getElementById('backpackModal')?.classList.remove('show');
  }

  function renderBackpackModal(force = false) {
    const body = document.getElementById('backpackBody');
    if (!body || !state) return;
    const mat = coreRules.ensureMaterials(state);
    const maxM = coreRules.getMaxMaterials(state);
    const invW = (state.invWeapons || []).filter(id => id && id !== 'fist');
    const invO = (state.invOutfits || []).filter(id => id && id !== 'vault');
    const invP = (state.invPets || []).filter(id => id && id !== 'none');
    const invOt = (state.invOthers || []).filter(id => id && id !== 'none');
    const sig = [
      Math.floor(mat.rawFood * 10), Math.floor(mat.ammo9mm), Math.floor(mat.ammo556),
      Math.floor(mat.computeUnit * 10), Math.floor(mat.scrapMetal * 10), Math.floor(mat.recycledPlastic * 10),
      Math.floor((mat.wasteScrap || 0) * 10), maxM.rawFood, maxM.scrapMetal,
      Math.floor(state.caps || 0), (Number(state.btc || 0)).toFixed(6), state.stim || 0, state.radaway || 0,
      invW.length, invO.length, invP.length, invOt.length,
    ].join('|');
    if (!force && sig === bpLastSig) return;
    bpLastSig = sig;

    const matDefs = [
      { key: 'rawFood', label: '初级食材', icon: 'leaf', cur: Math.floor(mat.rawFood), max: maxM.rawFood, unit: '份', rawAct: true, note: '菜园水培 · 加工或生食' },
      { key: 'ammo9mm', label: '9mm 弹药', icon: 'crosshair', cur: Math.floor(mat.ammo9mm), max: maxM.ammo9mm, unit: '发', note: '手枪 / 霰弹枪弹药' },
      { key: 'ammo556', label: '5.56mm 弹药', icon: 'crosshair', cur: Math.floor(mat.ammo556), max: maxM.ammo556, unit: '发', note: '步枪 / 精锐武器弹药' },
      { key: 'computeUnit', label: '算力单元', icon: 'cpu', cur: Number(mat.computeUnit.toFixed(1)), max: maxM.computeUnit, unit: 'U', note: '无线电降噪 / 矿场协同' },
      { key: 'scrapMetal', label: '再生金属锭', icon: 'hammer', cur: Number(mat.scrapMetal.toFixed(1)), max: maxM.scrapMetal, unit: '', note: '回收站转化 · 制造原料' },
      { key: 'recycledPlastic', label: '再生塑料', icon: 'recycle', cur: Number(mat.recycledPlastic.toFixed(1)), max: maxM.recycledPlastic, unit: '', note: '回收站转化 · 弹药辅料' },
      { key: 'wasteScrap', label: '待回收废料', icon: 'trash', cur: Number((mat.wasteScrap || 0).toFixed(1)), max: maxM.wasteScrap, unit: '', note: '回收站磁选拆解原料' },
    ];
    const hasRecycler = state.rooms.some(r => r.type === 'recycling');
    const firstDweller = state.dwellers.find(d => d.status === 'vault') || state.dwellers[0] || null;

    body.innerHTML = `
      <div class="sec-bar"><span>核心资源与弹药库存</span><span style="font-size:10px;color:var(--muted);font-weight:600">扩建仓库可提升存储上限</span></div>
      <div class="bp-mat-grid">
        ${matDefs.map(m => {
          const st = evaluateMaterialStatus({ key: m.key, cur: m.cur, max: m.max });
          const cls = st.level === 'empty' ? ' is-empty' : (st.level === 'low' ? ' is-low' : '');
          return `<div class="bp-mat-card${cls}">
            <div class="bp-mat-top">
              <div style="min-width:0;flex:1">
                <div class="bp-mat-title">${vt.icon(m.icon)} <span>${m.label}</span></div>
                <div class="bp-mat-note">${m.note}</div>
              </div>
              <span class="bp-mat-status">${st.badge}</span>
            </div>
            <div class="bp-prog"><div class="bp-prog-fill" style="width:${st.pct}%"></div></div>
            <div class="bp-mat-foot">
              <span><b>${m.cur}</b>${m.unit} / ${m.max}${m.unit}</span>
              ${m.rawAct ? `<button type="button" class="bp-mini-btn" id="btnBpEatRaw" ${mat.rawFood < 1 ? 'disabled' : ''}>应急生食</button>` : ''}
            </div>
          </div>`;
        }).join('')}
      </div>

      <div class="sec-bar"><span>货币与应急补给</span></div>
      <div class="bp-supply-grid">
        <div class="bp-supply-card">
          <div class="bp-mini-left">
            <span class="bp-mini-ico" style="color:var(--amber)">${vt.icon('coins')}</span>
            <div style="min-width:0"><div class="bp-supply-lbl">瓶盖</div></div>
          </div>
          <div class="bp-supply-val" style="color:var(--amber)">${Math.floor(state.caps || 0)}</div>
        </div>
        <div class="bp-supply-card">
          <div class="bp-mini-left">
            <span class="bp-mini-ico" style="color:#fb923c">${vt.icon('coinBtc')}</span>
            <div style="min-width:0">
              <div class="bp-supply-lbl">BTC</div>
              <button type="button" class="bp-mini-btn" id="btnBpBtcTrade" style="margin-top:2px;padding:1px 5px;font-size:9px">交易所</button>
            </div>
          </div>
          <div class="bp-supply-val" style="color:#fb923c;font-size:12px">${Number(state.btc || 0).toFixed(4)}</div>
        </div>
        <div class="bp-supply-card">
          <div class="bp-mini-left">
            <span class="bp-mini-ico" style="color:#f87171">${vt.icon('syringe')}</span>
            <div style="min-width:0"><div class="bp-supply-lbl">治疗针</div></div>
          </div>
          <div class="bp-supply-val" style="color:#fca5a5">${state.stim || 0}</div>
        </div>
        <div class="bp-supply-card">
          <div class="bp-mini-left">
            <span class="bp-mini-ico" style="color:#a3e635">${vt.icon('radiation')}</span>
            <div style="min-width:0"><div class="bp-supply-lbl">消辐宁</div></div>
          </div>
          <div class="bp-supply-val" style="color:#bef264">${state.radaway || 0}</div>
        </div>
      </div>

      <div class="sec-bar"><span>仓库闲置装备统计</span><span style="font-size:10px;color:var(--muted);font-weight:600">点击快捷前往配装或拆解</span></div>
      <div class="bp-gear-grid">
        <button type="button" class="bp-gear-card" data-bp-jump="recycle">
          <div class="bp-mini-left">
            <span class="bp-mini-ico" style="color:var(--amber)">${vt.icon('sword')}</span>
            <div style="min-width:0"><div class="bp-supply-lbl">闲置武器</div><div class="bp-mini-sub">${hasRecycler ? '回收/配装 ›' : '配装 ›'}</div></div>
          </div>
          <div class="bp-supply-val">${invW.length}</div>
        </button>
        <button type="button" class="bp-gear-card" data-bp-jump="recycle">
          <div class="bp-mini-left">
            <span class="bp-mini-ico" style="color:#34d399">${vt.icon('shirt')}</span>
            <div style="min-width:0"><div class="bp-supply-lbl">闲置服装</div><div class="bp-mini-sub">${hasRecycler ? '回收/配装 ›' : '配装 ›'}</div></div>
          </div>
          <div class="bp-supply-val">${invO.length}</div>
        </button>
        <button type="button" class="bp-gear-card" data-bp-jump="dwellers">
          <div class="bp-mini-left">
            <span class="bp-mini-ico" style="color:#f472b6">${vt.icon('paw')}</span>
            <div style="min-width:0"><div class="bp-supply-lbl">宠物</div><div class="bp-mini-sub">居民配装 ›</div></div>
          </div>
          <div class="bp-supply-val">${invP.length}</div>
        </button>
        <button type="button" class="bp-gear-card" data-bp-jump="dwellers">
          <div class="bp-mini-left">
            <span class="bp-mini-ico" style="color:#38bdf8">${vt.icon('tag')}</span>
            <div style="min-width:0"><div class="bp-supply-lbl">饰品</div><div class="bp-mini-sub">居民配装 ›</div></div>
          </div>
          <div class="bp-supply-val">${invOt.length}</div>
        </button>
      </div>
    `;

    document.getElementById('btnBpEatRaw')?.addEventListener('click', () => {
      eatRawFoodEmergency();
      renderBackpackModal(true);
    });
    document.getElementById('btnBpBtcTrade')?.addEventListener('click', () => {
      sfx.click();
      closeBackpackModal();
      activeResPopover = 'materials';
      renderResPopover('materials');
      document.getElementById('resPopover')?.classList.add('show');
    });
    body.querySelectorAll('[data-bp-jump]').forEach(btn => {
      btn.addEventListener('click', () => {
        sfx.click();
        const target = btn.getAttribute('data-bp-jump');
        closeBackpackModal();
        if (target === 'recycle') {
          const recRoom = state.rooms.find(r => r.type === 'recycling');
          if (recRoom) {
            focusRoomInView(recRoom);
            return;
          }
          if (firstDweller) {
            openDwellerCard(firstDweller.id);
            return;
          }
        }
        openDwellerModal();
      });
    });
  }

  function openControlPanelModal() {
    closeAllMainModals('controlPanelModal');
    const clk = dayTimeToClock(state.dayTime || 0, DAY_DURATION_SEC);
    if (cpSelectedHour == null) cpSelectedHour = clk.hour;
    cpLastSig = '';
    renderControlPanelModal(true);
    document.getElementById('controlPanelModal')?.classList.add('show');
  }

  function closeControlPanelModal() {
    document.getElementById('controlPanelModal')?.classList.remove('show');
  }

  function renderControlPanelModal(force = false) {
    const body = document.getElementById('controlPanelBody');
    if (!body || !state) return;
    const clk = dayTimeToClock(state.dayTime || 0, DAY_DURATION_SEC);
    const prof = coreRules.computeHourlyResourceProfile(state);
    const schedSig = (state.schedules || []).map(s => `${s.id}:${(s.hours || []).join('')}`).join(';');
    const roomSig = state.rooms.map(r => `${r.id}:${r.type}:${r.level}:${r.width}:${r.manualOff ? 1 : 0}:${r.mode || ''}:${r.computeBoost ? 1 : 0}`).join(';');
    const dwSig = state.dwellers.filter(d => d.status === 'vault').map(d => `${d.id}:${d.roomId}:${d.scheduleId}:${d.downed ? 1 : 0}:${d.detained ? 1 : 0}`).join(';');
    const sig = `${clk.hour}|${cpTab}|${cpSelectedHour ?? ''}|${cpSimPower ? 1 : 0}|${cpSimMiningOff ? 1 : 0}|${state.powerShedLevel || 0}|${state.pauseDrain ? 1 : 0}|${schedSig}|${roomSig}|${dwSig}`;
    if (!force && sig === cpLastSig) return;
    cpLastSig = sig;

    const miningRooms = state.rooms.filter(r => r.type === 'mining');
    const realMiningActive = miningRooms.some(r => !r.manualOff);
    const simHours = applyControlPanelSimulation(prof.hours, {
      addPowerPlant: cpSimPower,
      simPowerPlantOutput: 18,
      shutDownMining: cpSimMiningOff,
      miningRoomCount: miningRooms.length,
    });
    const kpi = computeControlPanelKpis(simHours, cpTab, {
      miningRoomCount: miningRooms.length,
      shutDownMining: cpSimMiningOff,
      realMiningActive,
    });

    const tabs = [
      { id: 'overview', label: '全部总览', icon: 'bars' },
      { id: 'power', label: '电力', icon: 'bolt' },
      { id: 'food', label: '食物', icon: 'utensils' },
      { id: 'water', label: '水源', icon: 'droplet' },
      { id: 'tech', label: 'BTC · 算力', icon: 'cpu' },
    ];

    const maxAbsPower = Math.max(4, ...simHours.map(h => Math.abs(h.powerNet)));
    const maxAbsFood = Math.max(4, ...simHours.map(h => Math.abs(h.foodNet)));
    const maxAbsWater = Math.max(4, ...simHours.map(h => Math.abs(h.waterNet)));
    const maxAbsCompute = Math.max(1, ...simHours.map(h => Math.abs(h.computeNet)));
    const maxBtc = Math.max(0.0001, ...simHours.map(h => h.btcRatePerH));
    const riskSet = new Set(simHours.filter(h => h.powerNet < 0).map(h => h.hour));

    const barHtml = (net, maxAbs, clsPos = 'pos') => {
      const hPct = Math.abs(net) < 0.01 ? 0 : Math.min(94, Math.max(6, Math.round((Math.abs(net) / maxAbs) * 92)));
      if (net >= 0) {
        return { pos: hPct > 0 ? `<div class="cp-bar ${clsPos}" style="height:${hPct}%"></div>` : '', neg: '' };
      }
      return { pos: '', neg: `<div class="cp-bar neg" style="height:${hPct}%"></div>` };
    };

    const colsHtml = simHours.map(hb => {
      const isNow = hb.hour === clk.hour;
      const isSel = hb.hour === (cpSelectedHour ?? clk.hour);
      const isRisk = riskSet.has(hb.hour);
      let posBars = '';
      let negBars = '';
      if (cpTab === 'overview') {
        const p = barHtml(hb.powerNet, maxAbsPower);
        const f = barHtml(hb.foodNet, maxAbsFood);
        const w = barHtml(hb.waterNet, maxAbsWater);
        posBars = p.pos + f.pos + w.pos;
        negBars = p.neg + f.neg + w.neg;
      } else if (cpTab === 'power') {
        const p = barHtml(hb.powerNet, maxAbsPower);
        posBars = p.pos; negBars = p.neg;
      } else if (cpTab === 'food') {
        const f = barHtml(hb.foodNet, maxAbsFood);
        posBars = f.pos; negBars = f.neg;
      } else if (cpTab === 'water') {
        const w = barHtml(hb.waterNet, maxAbsWater);
        posBars = w.pos; negBars = w.neg;
      } else {
        const c = barHtml(hb.computeNet, maxAbsCompute, 'tech-pos');
        const bPct = hb.btcRatePerH > 0 ? Math.min(94, Math.max(6, Math.round((hb.btcRatePerH / maxBtc) * 92))) : 0;
        const bPos = bPct > 0 ? `<div class="cp-bar pos" style="height:${bPct}%"></div>` : '';
        posBars = c.pos + bPos;
        negBars = c.neg;
      }
      const lbl = String(hb.hour).padStart(2, '0');
      const tip = `${lbl}:00 净电${hb.powerNet >= 0 ? '+' : ''}${hb.powerNet.toFixed(1)} 净粮${hb.foodNet >= 0 ? '+' : ''}${hb.foodNet.toFixed(1)} 净水${hb.waterNet >= 0 ? '+' : ''}${hb.waterNet.toFixed(1)}`;
      return `<button type="button" class="cp-hour-col${isNow ? ' is-now' : ''}${isSel ? ' is-selected' : ''}${isRisk ? ' is-risk' : ''}" data-cp-hour="${hb.hour}" title="${tip}">
        <div class="cp-pos-half">${posBars}</div>
        <div class="cp-neg-half">${negBars}</div>
        <div class="cp-hour-lbl">${lbl}</div>
      </button>`;
    }).join('');

    const selH = clamp(cpSelectedHour ?? clk.hour, 0, 23);
    const det = simHours[selH];
    const detRisk = riskSet.has(det.hour);
    const isDayPhase = det.hour >= 6 && det.hour < 19;
    const fmtNet = (v, digits = 1) => {
      const color = v > 0.05 ? '#34d399' : (v < -0.05 ? '#f87171' : '#cbd5e1');
      return `<b style="color:${color}">${v >= 0 ? '+' : ''}${v.toFixed(digits)}</b>`;
    };
    const netColor = kpi.netDay > 0.05 ? '#34d399' : (kpi.netDay < -0.05 ? '#f87171' : '#e2e8f0');
    const miningColor = kpi.miningTone === 'ok' ? '#34d399' : (kpi.miningTone === 'warn' ? '#fcd34d' : '#94a3b8');

    const qa = coreRules.getControlPanelQuickActionState(state);
    const strataT = coreRules.computeStrataTemps(state, clk.phase);
    const maxRcp = getMaxResources();
    const wBufCp = coreRules.getHardcoreWaterBufferMult(state.day, maxRcp.water > 0 ? state.water / maxRcp.water : 1, state.waterSavingMode);

    body.innerHTML = `
      <div class="cp-toolbar">
        <div class="cp-tabs">
          ${tabs.map(t => `<button type="button" class="cp-tab ${cpTab === t.id ? 'active' : ''}" data-cp-tab="${t.id}">${vt.icon(t.icon)} ${t.label}</button>`).join('')}
        </div>
        <div class="cp-sim-actions">
          <button type="button" class="cp-sim-btn${cpSimPower ? ' active' : ''}" id="btnCpSimPower">${cpSimPower ? '✓ 已加 1 座模拟发电厂' : '+1 模拟发电厂'}</button>
          <button type="button" class="cp-sim-btn warn${cpSimMiningOff ? ' active' : ''}" id="btnCpSimMining" ${miningRooms.length === 0 ? 'disabled title="当前避难所暂无 BTC 矿场"' : ''}>${cpSimMiningOff ? '恢复 BTC 矿场' : '关停 BTC 矿场'}</button>
        </div>
      </div>

      <div class="cp-strata-strip">
        <span>🌡 地层温差：${strataT.summaryText}${strataT.heatIslands > 0 ? `（${strataT.heatIslands} 处热岛）` : ''}</span>
        <div style="display:flex;align-items:center;gap:6px">
          <span class="cp-water-badge${wBufCp.inGrace ? ' grace' : ''}">${wBufCp.label}</span>
          <button type="button" class="cp-quick-btn" id="btnCpToggleWaterSave">${state.waterSavingMode ? '✓ 自动节水已开' : '开启自动节水'}</button>
        </div>
      </div>

      <div class="cp-quick-bar">
        <button type="button" class="cp-quick-btn" id="btnCpAddWater" ${qa.canAddWater ? '' : `disabled title="${qa.waterReason}"`}>一键增派净水岗</button>
        <button type="button" class="cp-quick-btn" id="btnCpAddDiner" ${qa.canAddDiner ? '' : `disabled title="${qa.dinerReason}"`}>一键增派食堂岗</button>
        <button type="button" class="cp-quick-btn warn" id="btnCpShutIndustry" ${qa.canShutIndustry ? '' : `disabled title="${qa.industryReason}"`}>一键拉闸非关键工业房</button>
        <button type="button" class="cp-quick-btn" id="btnCpRecallIdle" ${qa.canRecallIdle ? '' : `disabled title="${qa.idleReason}"`}>一键召回闲置人员</button>
      </div>

      <div class="cp-kpi-row">
        <div class="cp-kpi-card">
          <span>24h 净波动${cpSimPower || cpSimMiningOff ? '（模拟）' : ''}</span>
          <b style="color:${netColor}">${kpi.netDay >= 0 ? '+' : ''}${kpi.netDay.toFixed(cpTab === 'tech' ? 2 : 1)}${kpi.netUnit}</b>
        </div>
        <div class="cp-kpi-card">
          <span>峰值时段</span>
          <b style="color:#34d399">${String(kpi.peakHour).padStart(2, '0')}:00 · ${kpi.peakVal >= 0 ? '+' : ''}${kpi.peakVal.toFixed(cpTab === 'tech' ? 2 : 1)}</b>
        </div>
        <div class="cp-kpi-card">
          <span>低谷时段</span>
          <b style="color:${kpi.troughVal < -0.05 ? '#f87171' : '#cbd5e1'}">${String(kpi.troughHour).padStart(2, '0')}:00 · ${kpi.troughVal >= 0 ? '+' : ''}${kpi.troughVal.toFixed(cpTab === 'tech' ? 2 : 1)}</b>
        </div>
        <div class="cp-kpi-card">
          <span>矿场状态</span>
          <b style="color:${miningColor}">${kpi.miningLabel}</b>
        </div>
      </div>

      <div class="cp-legend">
        <div class="cp-legend-items">
          <span><i class="cp-swatch" style="background:#34d399"></i>净盈余 (产 &gt; 耗)</span>
          <span><i class="cp-swatch" style="background:#f87171"></i>净亏空 (耗 &gt; 产)</span>
          <span><i class="cp-swatch" style="background:rgba(252,211,77,0.45);border:1px solid #fcd34d"></i>当前时刻 (${String(clk.hour).padStart(2, '0')}:00)</span>
          <span><i class="cp-swatch" style="background:rgba(56,189,248,0.45);border:1px solid #38bdf8"></i>选中时段 (${String(selH).padStart(2, '0')}:00)</span>
        </div>
        <span>点击任意柱条查看明细</span>
      </div>

      <div class="cp-chart-scroll">
        <div class="cp-chart">
          <div class="cp-zero-line"></div>
          ${colsHtml}
        </div>
      </div>

      <div class="cp-detail-2col">
        <div class="cp-detail-pane">
          <div class="cp-detail-head">
            <span>${String(det.hour).padStart(2, '0')}:00 · ${isDayPhase ? '白昼时段' : '夜间时段'}${detRisk ? ' · 缺电预警' : ''}</span>
            <span style="font-size:10px;color:#cbd5e1;font-weight:600">在岗 ${det.workingCount} · 用餐 ${det.eatingCount} · 睡眠 ${det.sleepingCount}</span>
          </div>
          <div class="cp-detail-row">
            <span>电力净变化 (产 ${det.powerProd.toFixed(1)} / 耗 ${det.powerDrain.toFixed(1)})</span>
            ${fmtNet(det.powerNet)}
          </div>
          <div class="cp-detail-row">
            <span>食物净变化 (产 ${det.foodProd.toFixed(1)} / 耗 ${det.foodDrain.toFixed(1)})</span>
            ${fmtNet(det.foodNet)}
          </div>
        </div>
        <div class="cp-detail-pane">
          <div class="cp-detail-head">
            <span>水源与算力产出明细</span>
            <span style="font-size:10px;color:#fb923c;font-weight:700">全日 BTC +${kpi.btcDayTotal.toFixed(5)}</span>
          </div>
          <div class="cp-detail-row">
            <span>水源净变化 (产 ${det.waterProd.toFixed(1)} / 耗 ${det.waterDrain.toFixed(1)})</span>
            ${fmtNet(det.waterNet)}
          </div>
          <div class="cp-detail-row">
            <span>BTC / 算力产出 (产 ${det.computeProd.toFixed(2)} / 耗 ${det.computeDrain.toFixed(2)})</span>
            <b style="color:#38bdf8">${det.computeNet >= 0 ? '+' : ''}${det.computeNet.toFixed(2)} U · +${det.btcRatePerH.toFixed(5)} BTC/h</b>
          </div>
        </div>
      </div>
    `;

    body.querySelectorAll('[data-cp-tab]').forEach(btn => {
      btn.addEventListener('click', () => {
        sfx.click();
        cpTab = btn.getAttribute('data-cp-tab') || 'overview';
        renderControlPanelModal(true);
      });
    });
    body.querySelectorAll('[data-cp-hour]').forEach(btn => {
      btn.addEventListener('click', () => {
        sfx.click();
        cpSelectedHour = Number(btn.getAttribute('data-cp-hour'));
        renderControlPanelModal(true);
      });
    });
    document.getElementById('btnCpSimPower')?.addEventListener('click', () => {
      sfx.click();
      cpSimPower = !cpSimPower;
      renderControlPanelModal(true);
    });
    document.getElementById('btnCpSimMining')?.addEventListener('click', () => {
      if (miningRooms.length === 0) return;
      sfx.click();
      cpSimMiningOff = !cpSimMiningOff;
      renderControlPanelModal(true);
    });
    document.getElementById('btnCpToggleWaterSave')?.addEventListener('click', () => {
      sfx.click();
      state.waterSavingMode = !state.waterSavingMode;
      toast(state.waterSavingMode ? '已开启低水位自动节水模式（水量 <35% 生效）' : '已关闭自动节水模式', 'ok');
      saveGame(); updateUI(); renderControlPanelModal(true);
    });
    const quickAssignRole = (roomType, statKey, label) => {
      const targetRm = state.rooms.find(r => r.type === roomType && !r.manualOff && state.dwellers.filter(d => d.status === 'vault' && (d.homeRoomId === r.id || d.roomId === r.id)).length < (r.width || 1) * 2);
      if (!targetRm) { toast(`暂无可用的${label}空位`, 'warn'); return; }
      const cands = state.dwellers
        .filter(d => d.status === 'vault' && !d.downed && !d.detained && !d.medbayPatient)
        .filter(d => {
          const hr = getRoomById(d.homeRoomId);
          return !hr || (hr.type !== roomType && hr.type !== 'power' && hr.type !== 'medbay');
        })
        .sort((a, b) => effStat(b, statKey) - effStat(a, statKey));
      if (!cands.length) { toast('没有可调派的空闲人手', 'warn'); return; }
      const pickD = cands[0];
      pickD.homeRoomId = targetRm.id;
      startDwellerTravel(pickD, targetRm.id, 'manual');
      sfx.click();
      toast(`已将 ${pickD.name}（${statKey}:${effStat(pickD, statKey)}）派往${label}`, 'ok');
      saveGame(); updateUI(); renderControlPanelModal(true);
    };
    document.getElementById('btnCpAddWater')?.addEventListener('click', () => quickAssignRole('water', 'P', '净水站'));
    document.getElementById('btnCpAddDiner')?.addEventListener('click', () => quickAssignRole('diner', 'A', '餐厅'));
    document.getElementById('btnCpShutIndustry')?.addEventListener('click', () => {
      const list = state.rooms.filter(r => (r.type === 'mining' || r.type === 'datacenter') && !r.manualOff);
      if (!list.length) { toast('当前无运行中的非关键工业房', 'info'); return; }
      list.forEach(r => { r.manualOff = true; });
      sfx.click();
      toast(`已一键拉闸 ${list.length} 间高耗工业房（矿场/数据中心）`, 'warn');
      saveGame(); updateUI(); renderControlPanelModal(true);
    });
    document.getElementById('btnCpRecallIdle')?.addEventListener('click', () => {
      const idle = state.dwellers.filter(d => {
        if (d.status !== 'vault' || d.downed || d.detained || d.medbayPatient) return false;
        const hr = getRoomById(d.homeRoomId);
        return !hr || hr.type === 'quarters' || hr.type === 'storage' || hr.type === 'door';
      });
      const pri = ['water', 'power', 'diner', 'farm'];
      let moved = 0;
      for (const d of idle) {
        const dst = state.rooms.find(r => pri.includes(r.type) && !r.manualOff && state.dwellers.filter(x => x.status === 'vault' && (x.homeRoomId === r.id || x.roomId === r.id)).length < (r.width || 1) * 2);
        if (!dst) break;
        d.homeRoomId = dst.id;
        startDwellerTravel(d, dst.id, 'manual');
        moved += 1;
      }
      sfx.click();
      toast(moved > 0 ? `已召回并调派 ${moved} 名闲置居民至基础岗位` : '基础岗位已满或无闲置居民', moved > 0 ? 'ok' : 'info');
      saveGame(); updateUI(); renderControlPanelModal(true);
    });
  }

  document.getElementById('btnBackpack')?.addEventListener('click', () => {
    sfx.click();
    const m = document.getElementById('backpackModal');
    if (m?.classList.contains('show')) { closeBackpackModal(); return; }
    openBackpackModal();
  });
  document.getElementById('btnCloseBackpack')?.addEventListener('click', closeBackpackModal);
  document.getElementById('btnControlPanel')?.addEventListener('click', () => {
    sfx.click();
    const m = document.getElementById('controlPanelModal');
    if (m?.classList.contains('show')) { closeControlPanelModal(); return; }
    openControlPanelModal();
  });
  document.getElementById('btnCloseControlPanel')?.addEventListener('click', closeControlPanelModal);
  document.getElementById('btnSchedAddRow')?.addEventListener('click', () => {
    sfx.click();
    state.schedules = ensureSchedules(state.schedules);
    const created = createCustomSchedule(state.schedules);
    state.schedules.push(created);
    saveGame();
    renderScheduleModal();
  });
  document.querySelectorAll('#dbgJumpBar .sched-jump-btn[data-hour]').forEach(btn => {
    btn.addEventListener('click', () => {
      sfx.click();
      jumpGameToHour(Number(btn.dataset.hour));
    });
  });
  document.getElementById('btnDbgPlusHour')?.addEventListener('click', () => {
    sfx.click();
    const cur = dayTimeToClock(state.dayTime || 0, DAY_DURATION_SEC).hour;
    jumpGameToHour((cur + 1) % 24);
  });
  document.getElementById('btnDbgHelicopter')?.addEventListener('click', () => {
    sfx.click();
    const ok = triggerVaultHelicopter('debug', true);
    toast(ok ? '已呼叫避难所直升机飞临停机坪！' : '直升机正在执行任务中', ok ? 'ok' : 'warn');
  });
  document.getElementById('btnDbgTempCold')?.addEventListener('click', () => {
    sfx.click();
    state.tempC = 13.0;
    updateUI();
    toast('已模拟寒潮环境 (13.0°C)', 'warn');
  });
  document.getElementById('btnDbgTempHot')?.addEventListener('click', () => {
    sfx.click();
    state.tempC = 31.0;
    updateUI();
    toast('已模拟热浪环境 (31.0°C)', 'danger');
  });
  document.getElementById('btnDbgTempComfort')?.addEventListener('click', () => {
    sfx.click();
    state.tempC = 22.0;
    updateUI();
    toast('已恢复舒适恒温 (22.0°C)', 'ok');
  });
  document.getElementById('btnDbgTriggerAged')?.addEventListener('click', () => {
    sfx.click();
    const target = state.rooms.find(r => r.id === selectedRoomId && r.type !== 'elevator' && r.type !== 'door')
      || state.rooms.find(r => r.type !== 'elevator' && r.type !== 'door' && !r.aged && !r.damaged);
    if (!target) { toast('暂无可触发老化的房间', 'warn'); return; }
    target.aged = true;
    target.agedProg = 0;
    selectedRoomId = target.id;
    renderInspector(); updateUI(); saveGame();
    toast(`已触发「${ROOM_TYPES[target.type]?.name || '房间'}」设备老化（效率 -20%）`, 'warn');
  });
  document.getElementById('btnDbgTriggerTrash')?.addEventListener('click', () => {
    sfx.click();
    const target = state.rooms.find(r => r.id === selectedRoomId && r.type !== 'elevator' && r.type !== 'door')
      || state.rooms.find(r => r.type !== 'elevator' && r.type !== 'door');
    if (!target) { toast('暂无可生成垃圾的房间', 'warn'); return; }
    target.trashCount = Math.min(OPS_MAINT_CONFIG.maxTrashPerRoom, Math.max(2, (target.trashCount || 0) + 1));
    selectedRoomId = target.id;
    renderInspector(); updateUI(); saveGame();
    toast(`已在「${ROOM_TYPES[target.type]?.name || '房间'}」生成生活垃圾 (${target.trashCount}/3)`, 'warn');
  });

  document.getElementById('btnTitleRotate')?.addEventListener('click', () => { sfx.click(); toggleFullscreenLandscape(); });
  document.getElementById('btnSpeed').addEventListener('click', e => {
    speed = speed === 1 ? 2 : speed === 2 ? 3 : speed === 3 ? 0 : 1;
    const btn = e.currentTarget;
    btn.innerHTML = speed === 0 ? vt.icon('pause') : speed + 'x';
    btn.title = speed === 0 ? '已暂停（点击恢复 1×=12min/天）' : `${speed}× 速（${12 / speed} 分钟/天）`;
    btn.classList.toggle('active', speed >= 2); sfx.click();
  });
  document.getElementById('btnMute').addEventListener('click', e => {
    sfx.muted = !sfx.muted;
    const btn = e.currentTarget;
    btn.innerHTML = `${vt.icon(sfx.muted ? 'volumeOff' : 'volume')} ${sfx.muted ? '静音' : '音效'}`;
    const cur = saveRepo.loadSettings();
    saveRepo.saveSettings({ ...cur, muted: sfx.muted });
  });
  document.getElementById('btnIncidentAlert')?.addEventListener('click', () => {
    const incRoom = state.rooms.find(r => r.incident);
    if (incRoom) { sfx.click(); focusRoomInView(incRoom); }
  });
  document.getElementById('btnObserver')?.addEventListener('click', () => { sfx.click(); setObserverMode(!observerMode); });
  document.getElementById('btnExitObserver')?.addEventListener('click', () => { sfx.click(); setObserverMode(false); });

  const _btnSysMenu = document.getElementById('btnSysMenu');
  const _sysMenu = document.getElementById('sysMenu');
  const _resPopover = document.getElementById('resPopover');
  if (_btnSysMenu && _sysMenu) {
    _btnSysMenu.addEventListener('click', e => {
      e.stopPropagation();
      sfx.click();
      activeResPopover = null;
      if (_resPopover) _resPopover.classList.remove('show');
      _sysMenu.classList.toggle('show');
    });
    _sysMenu.querySelectorAll('button').forEach(btn => {
      btn.addEventListener('click', () => _sysMenu.classList.remove('show'));
    });
  }
  [
    { id: 'pillFood', kind: 'food' },
    { id: 'pillWater', kind: 'water' },
    { id: 'chipSupplies', kind: 'supplies' },
    { id: 'chipBtc', kind: 'materials' },
    { id: 'chipDay', kind: 'overview' },
  ].forEach(({ id, kind }) => {
    const el = document.getElementById(id);
    if (!el || !_resPopover) return;
    const togglePop = e => {
      e.stopPropagation();
      sfx.click();
      if (_sysMenu) _sysMenu.classList.remove('show');
      if (activeResPopover === kind && _resPopover.classList.contains('show')) {
        activeResPopover = null;
        _resPopover.classList.remove('show');
      } else {
        activeResPopover = kind;
        renderResPopover(kind);
        _resPopover.classList.add('show');
      }
    };
    el.addEventListener('click', togglePop);
    el.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); togglePop(e); } });
  });
  document.addEventListener('click', e => {
    if (_sysMenu && _sysMenu.classList.contains('show') && !_sysMenu.contains(e.target) && e.target !== _btnSysMenu) {
      _sysMenu.classList.remove('show');
    }
    if (_resPopover && _resPopover.classList.contains('show') && !_resPopover.contains(e.target) && !e.target.closest?.('.res-pill, #chipSupplies, #chipBtc, #chipDay')) {
      activeResPopover = null;
      _resPopover.classList.remove('show');
    }
  });
  document.getElementById('chipTemp')?.addEventListener('click', () => setOverlayMode('temp'));
  document.getElementById('pillPower')?.addEventListener('click', () => setOverlayMode('power'));
  document.getElementById('pillPower')?.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setOverlayMode('power'); } });
  document.getElementById('btnOverlayExit')?.addEventListener('click', () => { overlayMode = 'none'; sfx.click(); updateOverlayLegendUI(); });
  document.getElementById('heliBanner')?.addEventListener('click', () => {
    const door = state?.rooms?.find(r => r.type === 'door');
    if (door) { sfx.click(); focusRoomInView(door); }
  });
  document.getElementById('btnEnterPortraitView')?.addEventListener('click', () => {
    sfx.click();
    portraitViewEnabled = true;
    try { localStorage.setItem(PORTRAIT_VIEW_KEY, '1'); } catch (e) {}
    document.body.classList.add('portrait-view-active');
    resize();
    toast('已进入竖屏观赏模式 · 旋转横屏可恢复完整操作', 'ok');
  });
  document.getElementById('btnPortraitOverlay')?.addEventListener('click', () => {
    const next = overlayMode === 'none' ? 'temp' : (overlayMode === 'temp' ? 'power' : 'none');
    overlayMode = next;
    sfx.click();
    updateOverlayLegendUI();
  });
  document.getElementById('btnPortraitCollect')?.addEventListener('click', () => { sfx.unlock(); collectAll(); });
  document.getElementById('btnPortraitPan')?.addEventListener('click', () => { document.getElementById('btnZoomReset')?.click(); });
  document.getElementById('btnPortraitCam')?.addEventListener('click', () => { document.getElementById('btnCamMode')?.click(); });
  document.getElementById('btnPortraitExit')?.addEventListener('click', () => {
    sfx.click();
    portraitViewEnabled = false;
    try { localStorage.removeItem(PORTRAIT_VIEW_KEY); } catch (e) {}
    document.body.classList.remove('portrait-view-active');
  });
  document.getElementById('btnReset').addEventListener('click', () => document.getElementById('confirmModal').classList.add('show'));
  document.getElementById('btnCloseConfirm').addEventListener('click', () => document.getElementById('confirmModal').classList.remove('show'));
  document.getElementById('btnCancelReset').addEventListener('click', () => document.getElementById('confirmModal').classList.remove('show'));
  document.getElementById('btnConfirmReset').addEventListener('click', () => {
    try { saveRepo.clearAll(); } catch (e) {}
    createInitialState(); selectedRoomId = null; selectedDwellerId = null; buildType = null;
    closeInspector(); document.getElementById('confirmModal').classList.remove('show');
    document.getElementById('difficultyModal')?.classList.add('show');
    toast('已重置避难所 42 号！请选择游戏模式'); updateUI();
  });


  // ==================== LOOP ====================
  let lastT = 0, rafId = null, swTimerId = null;
  function scheduleNextFrame() {
    if (elev3d?.qualityProfile?.useAfterDraw && elev3d?.renderer) {
      swTimerId = afterDraw(elev3d.renderer.getContext(), () => loop(performance.now()));
    } else {
      rafId = requestAnimationFrame(loop);
    }
  }
  function loop(t) {
    const dt = Math.min(0.05, Math.max(0, (t - lastT) / 1000 || 0.016));
    lastT = t;
    fixedLoop.advance(dt, stepDt => stepSim(stepDt), 1);
    if (fpsState.open) {
      renderFPSFrame(dt);
    } else {
      render();
      stepAndDrawTempParticles(dt);
    }
    scheduleNextFrame();
  }
  function handleViewportChange() {
    syncViewportVars();
    resize();
    updateUI();
  }
  window.addEventListener('resize', handleViewportChange);
  window.addEventListener('orientationchange', () => {
    setTimeout(handleViewportChange, 120);
  });
  window.addEventListener('pageshow', () => {
    setTimeout(handleViewportChange, 80);
  });
  window.visualViewport?.addEventListener('resize', () => {
    if (_isIOSDevice && isStandalonePWA()) {
      handleViewportChange();
    }
  });

  // ==================== CODEX / 图鉴系统 ====================
  let codexTab = 'weapon';
  function ensureCodex() {
    if (!state.codex) {
      state.codex = { weapon: [], outfit: [], pet: [], other: [], room: [], dweller: [], enemy: [] };
    }
    if (!Array.isArray(state.codex.dweller)) state.codex.dweller = [];
    if (!Array.isArray(state.codex.enemy)) state.codex.enemy = [];
    const add = (cat, id) => {
      if (!id || id === 'none') return;
      if (!state.codex[cat].includes(id)) state.codex[cat].push(id);
    };
    // Sync from built rooms, mounted door weapons, equipped dwellers, and inventory
    state.rooms.forEach(r => {
      add('room', r.type);
      if (Array.isArray(r.doorWeapons)) r.doorWeapons.forEach(wid => add('weapon', wid));
    });
    state.dwellers.forEach(d => {
      add('dweller', d.name);
      add('weapon', d.weapon);
      add('outfit', d.outfit);
      add('pet', d.pet);
      add('other', d.other);
    });
    (state.invWeapons || []).forEach(id => add('weapon', id));
    (state.invOutfits || []).forEach(id => add('outfit', id));
    (state.invPets || []).forEach(id => add('pet', id));
    (state.invOthers || []).forEach(id => add('other', id));
    if (state.inventory) {
      (state.inventory.weapons || []).forEach(id => add('weapon', id));
      (state.inventory.outfits || []).forEach(id => add('outfit', id));
      (state.inventory.pets || []).forEach(id => add('pet', id));
      (state.inventory.others || []).forEach(id => add('other', id));
    }
    return state.codex;
  }

  function unlockEnemyCodexEntry(enemyId) {
    ensureCodex();
    return coreRules.unlockEnemyCodex(state, enemyId);
  }

  function getCodexCatalogs() {
    return {
      weapon: { label: '武器', items: WEAPONS },
      outfit: { label: '服装', items: OUTFITS },
      pet:    { label: '宠物', items: PETS.filter(x => x.id !== 'none') },
      other:  { label: '其他', items: OTHERS.filter(x => x.id !== 'none') },
      room:   { label: '房间', items: Object.values(ROOM_TYPES) },
      dweller:{
        label: '角色',
        items: [
          ...LEGEND_NAMES.map(n => ({ id: n, name: n, gender: '传说', rarity: 'legend', isLegend: true })),
          ...MALE_NAMES.map(n => ({ id: n, name: n, gender: '男', rarity: 'common', isLegend: false })),
          ...FEMALE_NAMES.map(n => ({ id: n, name: n, gender: '女', rarity: 'common', isLegend: false }))
        ]
      },
      enemy: { label: '敌人', items: ENEMY_CODEX }
    };
  }

  function updateCodexBadge() {
    const cdx = ensureCodex();
    const cats = getCodexCatalogs();
    let got = 0, total = 0;
    Object.keys(cats).forEach(k => {
      total += cats[k].items.length;
      got += cats[k].items.filter(it => (cdx[k] || []).includes(it.id)).length;
    });
    const el = document.getElementById('codexBadge');
    if (el) el.textContent = `${got}/${total}`;
  }

  function openCodexModal() {
    closeAllMainModals('codexModal');
    ensureCodex();
    document.getElementById('codexModal').classList.add('show');
    renderCodexModal();
  }

  function closeCodexModal() {
    document.getElementById('codexModal').classList.remove('show');
  }

  function renderCodexModal() {
    const cdx = ensureCodex();
    const cats = getCodexCatalogs();
    let totalGot = 0, totalAll = 0;
    Object.keys(cats).forEach(k => {
      totalAll += cats[k].items.length;
      totalGot += cats[k].items.filter(it => (cdx[k] || []).includes(it.id)).length;
    });
    const pct = totalAll ? Math.round((totalGot / totalAll) * 100) : 0;
    document.getElementById('codexProgFill').style.width = `${pct}%`;
    document.getElementById('codexProgTxt').textContent = `总收集进度：${totalGot} / ${totalAll} (${pct}%)`;

    const tabsEl = document.getElementById('codexTabs');
    tabsEl.innerHTML = '';
    Object.keys(cats).forEach(k => {
      const got = cats[k].items.filter(it => (cdx[k] || []).includes(it.id)).length;
      const btn = document.createElement('button');
      btn.className = 'codex-tab' + (codexTab === k ? ' active' : '');
      btn.textContent = `${cats[k].label} ${got}/${cats[k].items.length}`;
      btn.onclick = () => { sfx.click(); codexTab = k; renderCodexModal(); };
      tabsEl.appendChild(btn);
    });

    const grid = document.getElementById('codexGrid');
    grid.innerHTML = '';
    const rarityLabel = { common: '普通', rare: '稀有', legend: '传说' };
    cats[codexTab].items.forEach(item => {
      const unlocked = (cdx[codexTab] || []).includes(item.id);
      const card = document.createElement('div');
      card.className = 'cdx-card' + (unlocked ? ` rarity-${item.rarity || 'common'}` : ' locked');

      let meta = '';
      let dwellerCur = null;
      if (!unlocked) {
        if (codexTab === 'room') meta = '在避难所中建造后解锁';
        else if (codexTab === 'dweller') meta = item.isLegend ? '无线电传说招募或活动解锁' : '无线电招募或门口接收解锁';
        else if (codexTab === 'enemy') meta = item.unlockHint || '击退灾害或废土遭遇解锁';
        else meta = '废土探险、车间制造或开启午餐盒解锁';
      } else if (codexTab === 'weapon') {
        meta = `攻击 ${item.dmg} · ${item.atkType || '物理'} · ${item.rangeType || '近战'}<br>攻速 ${(item.baseAtkSpeed || 1).toFixed(2)}/s · 暴击 ${item.crit || 0}%`;
      } else if (codexTab === 'outfit') {
        const b = Object.entries(item.bonus || {}).map(([k, v]) => `${k}+${v}`).join(' ');
        meta = `物防 ${item.pdef || 0} · 魔防 ${item.mdef || 0}` + (b ? `<br>${b}` : '');
      } else if (codexTab === 'pet' || codexTab === 'other') {
        meta = item.desc || '特殊加成装备';
      } else if (codexTab === 'room') {
        meta = `造价 ${item.cost || 0} 瓶盖 · ${renderDrainChip('power', item.powerUse || 0)}` + (item.stat ? `<br>主属性：${item.stat}` : '');
      } else if (codexTab === 'enemy') {
        meta = `<span class="cdx-enemy-badge">${item.category} · 危险 ${item.danger}</span><br>克制：${item.counterTip}<br>${item.desc}`;
      } else if (codexTab === 'dweller') {
        dwellerCur = state.dwellers.find(d => d.name === item.name) || null;
        if (dwellerCur) {
          const rm = getRoomById(dwellerCur.roomId);
          const loc = dwellerCur.status === 'door' ? '门口等待' : dwellerCur.status === 'wasteland' ? '废土探险' : (rm ? ROOM_TYPES[rm.type].name : '避难所内');
          meta = `${item.gender} · Lv.${dwellerCur.level || 1} · ${loc}<br>HP ${Math.round(dwellerCur.hp)}/${dwellerCur.maxHp} · 开心 ${Math.round(dwellerCur.happy)}%`;
        } else {
          meta = `${item.gender} · 已收录档案`;
        }
      }

      const cdxSvg = !unlocked
        ? vt.icon('question', 'vt-ico-md')
        : (codexTab === 'room'
            ? vt.room(item.id, 'vt-ico-md')
            : (codexTab === 'enemy'
                ? vt.icon(item.id === 'fire' ? 'flame' : (item.id === 'ghoul' ? 'radiation' : 'alert'), 'vt-ico-md')
                : (codexTab === 'dweller'
                    ? vt.icon(item.isLegend ? 'star' : 'user', item.isLegend ? 'vt-ico-md ico-amber' : 'vt-ico-md')
                    : vt.gear(codexTab, item.id, 'vt-ico-md'))));
      let avatarHtml = `<span class="cdx-icon">${cdxSvg}</span>`;
      if (unlocked && codexTab === 'dweller') {
        const isDarkItem = item.id === '黑希儿';
        const isSeeleItem = item.id === '希儿';
        const isYuukaItem = item.id === '优香';
        const portraitUrl = captureDwellerPortrait(dwellerCur || {
          name: item.name,
          gender: (item.gender === '女' || item.id === '艾莲' || isSeeleItem || isDarkItem || isYuukaItem) ? 'F' : 'M',
          uniqueLook: item.id === '艾莲' ? 'ellen' : (isDarkItem ? 'dark_seele' : (isSeeleItem ? 'seele' : (isYuukaItem ? 'yuuka' : undefined))),
          seeleForm: isSeeleItem ? '01' : undefined,
          outfit: item.id === '艾莲' ? 'maid' : 'vault',
          weapon: item.id === '艾莲' ? 'ellen_shears' : (isDarkItem ? 'dark_seele_claw' : (isSeeleItem ? 'seele_scythe' : (isYuukaItem ? 'logic_reason' : 'fist'))),
        });
        if (portraitUrl) {
          avatarHtml = `<img class="cdx-portrait-img" src="${portraitUrl}" alt="${item.name}" />`;
        } else if (item.id === '艾莲') {
          avatarHtml = `<div class="cdx-ellen-thumb">${renderEllenFullBodySVG({})}</div>`;
        } else if (isDarkItem) {
          avatarHtml = `<div class="cdx-ellen-thumb">${renderSeeleFullBodySVG({ uniqueLook: 'dark_seele', name: '黑希儿' })}</div>`;
        } else if (isSeeleItem) {
          avatarHtml = `<div class="cdx-ellen-thumb">${renderSeeleFullBodySVG(dwellerCur || { uniqueLook: 'seele', name: '希儿', seeleForm: '01' })}</div>`;
        } else if (isYuukaItem) {
          avatarHtml = `<div class="cdx-ellen-thumb">${renderYuukaFullBodySVG()}</div>`;
        }
      }

      const rKey = item.rarity || 'common';
      const clickHintHtml = (unlocked && codexTab === 'dweller')
        ? `<div class="cdx-card-hint">${dwellerCur ? '点击打开居民档案 ›' : '点击查看驻留状态'}</div>`
        : '';
      card.innerHTML = `
        <div class="cdx-top">
          ${avatarHtml}
          <span>${unlocked ? item.name : '未发现'}</span>
          <span class="cdx-rarity ${rKey}">${codexTab === 'enemy' ? (item.danger || '威胁') : (rarityLabel[rKey] || '普通')}</span>
        </div>
        <div class="cdx-meta">${meta}</div>
        ${clickHintHtml}
      `;
      if (unlocked && codexTab === 'dweller') {
        card.classList.add('cdx-clickable');
        card.setAttribute('role', 'button');
        card.setAttribute('tabindex', '0');
        const onOpenFromCodex = () => {
          sfx.click();
          if (dwellerCur) {
            closeCodexModal();
            openDwellerCard(dwellerCur.id);
          } else {
            toast('该角色暂未在避难所内', 'warn');
          }
        };
        card.addEventListener('click', onOpenFromCodex);
        card.addEventListener('keydown', e => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onOpenFromCodex();
          }
        });
      }
      grid.appendChild(card);
    });
    grid.scrollTop = 0;
    requestAnimationFrame(updateCodexScrollbar);
  }

  function updateCodexScrollbar() {
    const grid = document.getElementById('codexGrid');
    const rail = document.getElementById('codexScrollRail');
    const thumb = document.getElementById('codexScrollThumb');
    if (!grid || !rail || !thumb) return;
    const maxScroll = Math.max(0, grid.scrollHeight - grid.clientHeight);
    if (maxScroll <= 1) {
      thumb.style.height = '100%';
      thumb.style.top = '0px';
      rail.style.opacity = '0.35';
      return;
    }
    rail.style.opacity = '1';
    const railH = rail.clientHeight;
    const thumbH = Math.max(28, Math.round(railH * (grid.clientHeight / grid.scrollHeight)));
    const maxTop = Math.max(0, railH - thumbH - 2);
    thumb.style.height = `${thumbH}px`;
    thumb.style.top = `${Math.round((grid.scrollTop / maxScroll) * maxTop)}px`;
  }

  (function wireCodexScrollbar() {
    const grid = document.getElementById('codexGrid');
    const rail = document.getElementById('codexScrollRail');
    const thumb = document.getElementById('codexScrollThumb');
    if (!grid || !rail || !thumb) return;
    grid.addEventListener('scroll', updateCodexScrollbar, { passive: true });
    let dragging = false;
    let activePtrId = null;
    let grabOffsetY = 0;

    const applyByClientY = clientY => {
      const maxScroll = Math.max(0, grid.scrollHeight - grid.clientHeight);
      if (maxScroll <= 0) return;
      const railRect = rail.getBoundingClientRect();
      const thumbH = thumb.getBoundingClientRect().height || 28;
      const maxTop = Math.max(1, railRect.height - thumbH - 2);
      const nextTop = clamp((clientY - railRect.top) - grabOffsetY, 0, maxTop);
      grid.scrollTop = (nextTop / maxTop) * maxScroll;
      updateCodexScrollbar();
    };

    rail.addEventListener('pointerdown', e => {
      if (e.button && e.button !== 0) return;
      e.preventDefault();
      const maxScroll = Math.max(0, grid.scrollHeight - grid.clientHeight);
      if (maxScroll <= 0) return;
      dragging = true;
      activePtrId = e.pointerId;
      const thumbRect = thumb.getBoundingClientRect();
      const hitThumb = e.clientY >= thumbRect.top && e.clientY <= thumbRect.bottom;
      if (hitThumb) {
        // Keep exact grab position inside thumb so dragging never jumps on press
        grabOffsetY = e.clientY - thumbRect.top;
      } else {
        // Tapping track centers the thumb around the touch point and drags smoothly from there
        grabOffsetY = thumbRect.height * 0.5;
        applyByClientY(e.clientY);
      }
      try { rail.setPointerCapture(e.pointerId); } catch (err) {}
    });
    rail.addEventListener('pointermove', e => {
      if (!dragging || e.pointerId !== activePtrId) return;
      applyByClientY(e.clientY);
    });
    const stop = e => {
      if (activePtrId !== null && e.pointerId !== activePtrId) return;
      dragging = false;
      activePtrId = null;
    };
    rail.addEventListener('pointerup', stop);
    rail.addEventListener('pointercancel', stop);
  })();

  document.getElementById('btnCodex').onclick = () => {
    sfx.click();
    const m = document.getElementById('codexModal');
    if (m?.classList.contains('show')) { closeCodexModal(); return; }
    openCodexModal();
  };
  const _btnGLB = document.getElementById('btnImportGLB');
  if (_btnGLB) _btnGLB.onclick = () => { sfx.click(); triggerGLBFilePicker(); };
  const _btnCamMode = document.getElementById('btnCamMode');
  if (_btnCamMode) {
    _btnCamMode.onclick = () => {
      sfx.click();
      elev3d.orthoMode = !elev3d.orthoMode;
      _btnCamMode.innerHTML = `${vt.icon('video')} ${elev3d.orthoMode ? '正交' : '透视'}`;
      _btnCamMode.classList.toggle('active', elev3d.orthoMode);
      toast(elev3d.orthoMode ? '已切换：正交 3D 剖面视角（无透视变形）' : '已切换：透视 3D 视角（强化地面与纵深）', 'ok');
    };
    _btnCamMode.innerHTML = `${vt.icon('video')} ${elev3d.orthoMode ? '正交' : '透视'}`;
    _btnCamMode.classList.toggle('active', elev3d.orthoMode);
  }
  const _btnFPS = document.getElementById('btnFPS');
  if (_btnFPS) _btnFPS.onclick = () => { sfx.click(); openFPSMode(); };
  window.addEventListener('dragover', e => e.preventDefault());
  window.addEventListener('drop', e => {
    e.preventDefault();
    const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (f && /\.(glb|gltf)$/i.test(f.name)) loadCustomGLBFromFile(f);
  });
  document.getElementById('codexCloseBtn').onclick = closeCodexModal;
  document.getElementById('codexModal').addEventListener('click', e => { if (e.target.id === 'codexModal') closeCodexModal(); });


  // === SPRITE-STRIP BAKED MULTI-FORM SPINE 4.1.24 CHARACTERS: 希儿 (01/02/04) & 黑希儿 (03) ===
  // Eliminates live Canvas2D MeshAttachment triangle clipping (~3,500 calls/frame -> 1 drawImage blit/char)
  const spineSpriteCache = createSpineSpriteCache(
    () => (typeof spine !== 'undefined' ? spine : null),
    {
      frameSize: 192,
      bakeIntervalMs: 16,
      maxCachedForms: 2,
      isLowTier: () => elev3d?.qualityProfile?.effectiveTier === 'low',
    }
  );

  function getActiveSeeleFormKey() {
    const seele = state.dwellers.find(d => d.uniqueLook === 'seele' || d.name === '希儿');
    const f = seele && seele.seeleForm;
    return f === '02' || f === '04' ? f : '01';
  }

  function initSeeleSpine() {
    const activeForm = getActiveSeeleFormKey();
    const keep = [activeForm, '03'];
    spineSpriteCache.ensureForm(activeForm, keep);
    spineSpriteCache.ensureForm('03', keep);
  }

  function setSeeleForm(formId) {
    if (!['01', '02', '04'].includes(formId)) return;
    const seele = state.dwellers.find(d => d.uniqueLook === 'seele' || d.name === '希儿');
    if (!seele) return;
    seele.seeleForm = formId;
    spineSpriteCache.ensureForm(formId, [formId, '03']);
    clearPortraitCache();
    syncVault3DDwellers();
    saveGame();
    const meta = SEELE_FORM_META[formId];
    toast(`希儿已切换为：${meta ? meta.label : formId}`);
    if (document.getElementById('dwellerCardModal')?.classList.contains('show')) {
      openDwellerCard(seele.id);
    }
    if (document.getElementById('codexModal')?.classList.contains('show')) {
      renderCodexModal();
    }
  }

  function drawSeeleDweller(d, x, y, highlight = false) {
    const isDark = d && (d.uniqueLook === 'dark_seele' || d.name === '黑希儿');
    const formKey = isDark ? '03' : (d && (d.seeleForm === '02' || d.seeleForm === '04') ? d.seeleForm : '01');
    const rm = d ? getRoomById(d.roomId) : null;
    const animSlot = (rm && rm.incident)
      ? 'attack'
      : (d && !d.downed && Math.abs((d.targetX || d.x) - d.x) > 1.5 ? 'walk' : 'idle');
    const activeForm = getActiveSeeleFormKey();
    const frame = spineSpriteCache.getFrame(formKey, animSlot, globalT + ((d && d.id) || 0) * 0.37, [activeForm, '03']);
    ctx.save();
    const dh = getDwellerVisualHeight() * 1.18;
    const bob = d.isMoving ? Math.abs(Math.sin(d.walkPhase || 0)) * 1.4 : 0;
    const py = y - bob;

    ctx.fillStyle = highlight
      ? (isDark ? 'rgba(244,63,94,0.52)' : 'rgba(96,165,250,0.48)')
      : 'rgba(0,0,0,0.45)';
    ctx.beginPath(); ctx.ellipse(x, y + 1, 14, 4.2, 0, 0, Math.PI * 2); ctx.fill();

    if (frame) {
      ctx.save();
      ctx.translate(x, py + 4);
      if (d.dir && d.dir < 0) ctx.scale(-1, 1);
      ctx.drawImage(frame.canvas, frame.sx, frame.sy, frame.sw, frame.sh, -dh * 0.62, -dh, dh * 1.24, dh * 1.12);
      ctx.restore();
    } else {
      ctx.save();
      ctx.translate(x, py);
      ctx.fillStyle = isDark ? '#18181b' : '#1e293b'; ctx.fillRect(-5, -dh * 0.55, 10, dh * 0.55);
      ctx.fillStyle = isDark ? '#ef4444' : (formKey === '02' ? '#60a5fa' : '#38bdf8');
      ctx.fillRect(-7, -dh * 0.42, 14, dh * 0.14);
      ctx.fillStyle = '#f5e1d0'; ctx.beginPath(); ctx.arc(0, -dh * 0.68, 7.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = isDark ? '#1f1722' : '#312e81';
      ctx.beginPath(); ctx.arc(0, -dh * 0.72, 7.6, Math.PI * 0.9, Math.PI * 2.1); ctx.fill();
      ctx.restore();
    }

    const headTop = py - dh * 0.96;
    if (d.downed) {
      drawDwellerDownedLabel(ctx, x, headTop - 10);
    } else if (d.hp < 95 || d.rad > 2) {
      const bw = 24;
      ctx.fillStyle = '#1f2937'; ctx.fillRect(x - bw * 0.5, headTop - 9, bw, 3.8);
      ctx.fillStyle = '#4ade80'; ctx.fillRect(x - bw * 0.5, headTop - 9, bw * clamp(d.hp / d.maxHp, 0, 1), 3.8);
    }
    if (d.sleeping && !(d.sayTimer > 0 && d.say)) {
      drawSleepZzzVector(ctx, x + 7, headTop - 8, globalT, d.id || 0);
    }
    if (d.sayTimer > 0 && d.say) {
      drawSpeechBubbleVaultTec(ctx, x, headTop - 7, d.say, { legend: true, accentColor: isDark ? '#f87171' : '#60a5fa', elapsed: d._sayElapsed, remain: d.sayTimer });
    }
    ctx.restore();
  }

  function ensureSeeleInVault() {
    const existing = state.dwellers.find(d => d.uniqueLook === 'seele' || d.name === '希儿');
    if (existing) {
      if (!existing.seeleForm) existing.seeleForm = '01';
      return;
    }
    const room = state.rooms.find(r => r.type === 'science') || state.rooms.find(r => r.type === 'power') || state.rooms.find(r => r.type !== 'elevator' && r.type !== 'door') || state.rooms[0];
    const seele = makeDweller({
      name: '希儿',
      gender: 'F',
      legend: true,
      uniqueLook: 'seele',
      roomId: room ? room.id : null,
      special: { S:8, P:7, E:6, C:6, I:7, A:9, L:8 },
      weapon: 'seele_scythe',
      outfit: 'vault'
    });
    seele.uniqueLook = 'seele';
    seele.seeleForm = '01';
    seele.weapon = 'seele_scythe';
    seele.special = { S:8, P:7, E:6, C:6, I:7, A:9, L:8 };
    seele.say = '随蝴蝶一起消散吧…';
    seele.sayTimer = 5.5;
    state.dwellers.push(seele);
    if (state.codex && state.codex.dweller && !state.codex.dweller.includes('希儿')) {
      state.codex.dweller.push('希儿');
    }
    if (state.codex && state.codex.weapon && !state.codex.weapon.includes('seele_scythe')) {
      state.codex.weapon.push('seele_scythe');
    }
  }

  function ensureDarkSeeleInVault() {
    if (state.dwellers.some(d => d.uniqueLook === 'dark_seele' || d.name === '黑希儿')) return;
    const room = state.rooms.find(r => r.type === 'gym') || state.rooms.find(r => r.type === 'power') || state.rooms.find(r => r.type !== 'elevator' && r.type !== 'door') || state.rooms[0];
    const dark = makeDweller({
      name: '黑希儿',
      gender: 'F',
      legend: true,
      uniqueLook: 'dark_seele',
      roomId: room ? room.id : null,
      special: { S:9, P:7, E:7, C:5, I:6, A:9, L:7 },
      weapon: 'dark_seele_claw',
      outfit: 'vault'
    });
    dark.uniqueLook = 'dark_seele';
    dark.weapon = 'dark_seele_claw';
    dark.special = { S:9, P:7, E:7, C:5, I:6, A:9, L:7 };
    dark.say = '终于轮到我出来活动了！';
    dark.sayTimer = 5.5;
    state.dwellers.push(dark);
    if (state.codex && state.codex.dweller && !state.codex.dweller.includes('黑希儿')) {
      state.codex.dweller.push('黑希儿');
    }
    if (state.codex && state.codex.weapon && !state.codex.weapon.includes('dark_seele_claw')) {
      state.codex.weapon.push('dark_seele_claw');
    }
  }

  function ensureYuukaInVault() {
    if (state.dwellers.some(d => d.uniqueLook === 'yuuka' || d.name === '优香')) return;
    const room = state.rooms.find(r => r.type === 'radio') || state.rooms.find(r => r.type === 'science') || state.rooms.find(r => r.type === 'power') || state.rooms.find(r => r.type !== 'elevator' && r.type !== 'door') || state.rooms[0];
    const yuuka = makeDweller({
      name: '优香',
      gender: 'F',
      legend: true,
      uniqueLook: 'yuuka',
      roomId: room ? room.id : null,
      special: { S:6, P:8, E:6, C:8, I:10, A:7, L:7 },
      weapon: 'logic_reason',
      outfit: 'vault'
    });
    yuuka.uniqueLook = 'yuuka';
    yuuka.weapon = 'logic_reason';
    yuuka.special = { S:6, P:8, E:6, C:8, I:10, A:7, L:7 };
    yuuka.say = '计算完毕！一切都在计划之中。';
    yuuka.sayTimer = 5.5;
    state.dwellers.push(yuuka);
    if (state.codex && state.codex.dweller && !state.codex.dweller.includes('优香')) {
      state.codex.dweller.push('优香');
    }
    if (state.codex && state.codex.weapon && !state.codex.weapon.includes('logic_reason')) {
      state.codex.weapon.push('logic_reason');
    }
  }

  function ensureEllenInVault() {
    if (state.dwellers.some(d => d.uniqueLook === 'ellen' || d.name === '艾莲')) return;
    const room = state.rooms.find(r => r.type === 'diner') || state.rooms.find(r => r.type === 'quarters') || state.rooms.find(r => r.type !== 'elevator' && r.type !== 'door') || state.rooms[0];
    const ellen = makeDweller({
      name: '艾莲',
      gender: 'F',
      legend: true,
      uniqueLook: 'ellen',
      roomId: room ? room.id : null,
      special: { S:7, P:6, E:5, C:6, I:5, A:9, L:7 },
      weapon: 'ellen_shears',
      outfit: 'vault'
    });
    ellen.uniqueLook = 'ellen';
    ellen.weapon = 'ellen_shears';
    ellen.special = { S:7, P:6, E:5, C:6, I:5, A:9, L:7 };
    ellen.say = '真麻烦…快点收工吧';
    ellen.sayTimer = 5;
    state.dwellers.push(ellen);
    if (state.codex && state.codex.dweller && !state.codex.dweller.includes('艾莲')) {
      state.codex.dweller.push('艾莲');
    }
  }

  function bootNow() {
    if (!loadGame()) createInitialState();
    ensureEllenInVault();
    ensureSeeleInVault();
    ensureDarkSeeleInVault();
    ensureYuukaInVault();
    if (typeof runOfflineProgressIfNeeded === 'function') runOfflineProgressIfNeeded();
    ensureCodex(); updateCodexBadge();
    initElev3D();
    resize(); updateUI(); render();
    // Re-settle viewport metrics shortly after boot on iOS standalone PWAs
    if (_isIOSDevice && isStandalonePWA()) {
      setTimeout(() => { syncViewportVars(); resize(); updateUI(); }, 180);
      setTimeout(() => { syncViewportVars(); resize(); updateUI(); }, 500);
    }
    if (rafId) cancelAnimationFrame(rafId);
    lastT = performance.now();
    rafId = requestAnimationFrame(loop);
    // Lazy-load Spine & GLB assets after first frame paints so initial boot stays instantaneous
    setTimeout(initSeeleSpine, 60);
    setTimeout(() => { if (!isYuukaGLBReady?.()) loadYuukaGLB?.(); }, 120);
    setTimeout(() => { if (!isZombieGLBReady?.()) loadZombieGLB?.(); }, 180);
    const initSettings = saveRepo.loadSettings();
    sfx.muted = Boolean(initSettings.muted);
    const muteBtn = document.getElementById('btnMute');
    if (muteBtn) muteBtn.innerHTML = `${vt.icon(sfx.muted ? 'volumeOff' : 'volume')} ${sfx.muted ? '静音' : '音效'}`;
    document.body.dataset.hudMode = 'management';
  }
  if (document.readyState === 'complete' || document.readyState === 'interactive') {
    setTimeout(bootNow, 0);
  } else {
    window.addEventListener('load', bootNow);
  }


  return {
    getState: () => state,
    applyState(nextState) {
      if (!nextState) return;
      state = nextState;
      state.lunchboxes = state.lunchboxes ?? 1;
      state.invWeapons = state.invWeapons || [];
      state.invOutfits = state.invOutfits || [];
      state.invPets = state.invPets || ["dog", "cat"];
      state.invOthers = state.invOthers || ["coin", "watch"];
      state.unlockedOutposts = state.unlockedOutposts || [];
      state.quests = state.quests || makeQuests();
      if (typeof state.radaway !== "number") state.radaway = 3;
      nextId = state.nextId || (Math.max(10, ...state.rooms.map(r => r.id), ...state.dwellers.map(d => d.id)) + 1);
      computeCaps();
      powerOnline = state.power > 0.5;
      ensureEllenInVault();
      ensureSeeleInVault();
      ensureDarkSeeleInVault();
      ensureYuukaInVault();
      ensureCodex();
      updateCodexBadge();
      if (elev3d) elev3d.roomSig = "";
      selectedRoomId = null;
      selectedDwellerId = null;
      closeInspector();
      syncVault3DRooms();
      syncVault3DDwellers();
      updateUI();
      render();
    },
    requestReset() {
      document.getElementById("confirmModal")?.classList.add("show");
    },
    applyQualityTier(tier) {
      return applyQualityTier(tier);
    },
    setCharacterStyle(style) {
      const next = setCharacterStyle(style);
      if (document.getElementById('codexModal')?.classList.contains('show')) {
        renderCodexModal();
      }
      return next;
    },
    closeAllMainModals(exceptId) {
      closeAllMainModals(exceptId);
    },
  };
}
