import type {
  EnemyCodexConfig,
  OtherConfig,
  OutfitConfig,
  OutpostConfig,
  PetConfig,
  RoomTypeConfig,
  WasteEventConfig,
  WeaponConfig,
  WorkshopRecipeConfig,
} from '../types/game';

export const APP_VERSION = '2.0.0';
export const SCHEMA_VERSION = 5;

export const LEGACY_SAVE_KEY = 'vault42_landscape_v3';
export const SAVE_KEY = 'vault42_save_v4';
export const BACKUP_KEYS = ['vault42_bak_0', 'vault42_bak_1'] as const;
export const PRE_MIGRATION_KEY = 'vault42_pre_migrate_v3';
export const SETTINGS_KEY = 'vault42_settings_v1';

export const COLS = 10;
export const ROWS = 12;
export const VISIBLE_ROWS = 4;

export interface StrataStyle {
  zone: 'loam' | 'shale' | 'basalt';
  label: string;
  bgTop: string;
  bgBot: string;
  facet: string;
  border: string;
  speck: string;
}

/** Returns depth-graded underground soil styling for rows 1..ROWS (loam -> shale -> basalt). */
export function getStrataForRow(row: number): StrataStyle {
  const r = Math.max(1, Math.min(ROWS, Math.floor(row)));
  if (r <= 3) {
    return {
      zone: 'loam',
      label: '浅土层',
      bgTop: '#3a2b1e',
      bgBot: '#2c2017',
      facet: 'rgba(170,130,90,0.12)',
      border: 'rgba(168,132,96,0.18)',
      speck: 'rgba(214,180,140,0.12)',
    };
  }
  if (r <= 7) {
    return {
      zone: 'shale',
      label: '页岩层',
      bgTop: '#261e19',
      bgBot: '#1c1816',
      facet: 'rgba(138,124,112,0.11)',
      border: 'rgba(136,128,120,0.17)',
      speck: 'rgba(182,174,166,0.11)',
    };
  }
  return {
    zone: 'basalt',
    label: '玄武岩层',
    bgTop: '#18181b',
    bgBot: '#121316',
    facet: 'rgba(110,126,144,0.12)',
    border: 'rgba(120,136,154,0.18)',
    speck: 'rgba(148,184,212,0.14)',
  };
}
export const OFFLINE_MIN_SEC = 60;
export const OFFLINE_MAX_SEC = 8 * 3600;
export const POWER_RECOVER_RATIO = 0.08;
export const DOWNED_AUTO_STABILIZE_SEC = 60;
export const OFFLINE_SAFETY_FLOOR_RATIO = 0.15;

export const STIMPAK_HEAL_RATIO = 0.20;
export const AUTO_MEDBAY_HP_RATIO = 0.75;
export const NO_STIMPAK_HP_RATIO = 0.90;
export const MEDBAY_REGEN_MULT = 2.0;
export const BASE_HP_REGEN_PER_SEC = 0.5;
export const STIMPAK_COOLDOWN_SEC = 3.0;

/** Non-linear dining occupant capacity by room width (1/2/3 cells). */
export const DINER_OCCUPANT_CAP: Record<number, number> = {
  1: 4,
  2: 8,
  3: 16,
};

export type PowerPriority = 0 | 1 | 2 | 3;

export interface HardcoreRoomEnergyCfg {
  /** Base hourly power drain per cell at [Lv1, Lv2, Lv3] */
  perCell: readonly [number, number, number];
  /** Drain multiplier when unoccupied (standby) */
  standbyMult: number;
  /** Shedding priority: P0 critical, P3 shed first */
  priority: PowerPriority;
}

export const HARDCORE_ROOM_ENERGY: Record<string, HardcoreRoomEnergyCfg> = {
  door:     { perCell: [1.5, 2.5, 3.8], standbyMult: 0.00, priority: 0 },
  elevator: { perCell: [0.4, 0.7, 1.1], standbyMult: 0.50, priority: 1 },
  power:    { perCell: [0.0, 0.0, 0.0], standbyMult: 0.00, priority: 0 },
  water:    { perCell: [1.8, 3.0, 4.6], standbyMult: 0.00, priority: 0 },
  diner:    { perCell: [1.5, 2.5, 3.8], standbyMult: 0.40, priority: 1 },
  quarters: { perCell: [0.8, 1.4, 2.2], standbyMult: 0.70, priority: 2 },
  medbay:   { perCell: [2.2, 3.8, 5.8], standbyMult: 0.40, priority: 0 },
  science:  { perCell: [2.5, 4.2, 6.5], standbyMult: 0.45, priority: 2 },
  gym:      { perCell: [1.2, 2.1, 3.3], standbyMult: 0.25, priority: 3 },
  radio:     { perCell: [2.0, 3.4, 5.2], standbyMult: 0.50, priority: 3 },
  storage:   { perCell: [0.5, 0.9, 1.5], standbyMult: 0.80, priority: 2 },
  prison:    { perCell: [1.2, 2.0, 3.0], standbyMult: 0.85, priority: 0 },
  bathhouse: { perCell: [1.4, 2.3, 3.5], standbyMult: 0.35, priority: 2 },
  farm:      { perCell: [1.6, 2.8, 4.4], standbyMult: 0.65, priority: 1 },
  armory:    { perCell: [1.1, 1.9, 2.9], standbyMult: 0.30, priority: 3 },
  workshop:  { perCell: [2.4, 4.0, 6.2], standbyMult: 0.35, priority: 2 },
  datacenter:{ perCell: [4.0, 6.8, 10.5], standbyMult: 0.75, priority: 2 },
  mining:    { perCell: [5.5, 9.2, 14.0], standbyMult: 0.60, priority: 3 },
  recycling: { perCell: [1.8, 3.0, 4.6], standbyMult: 0.30, priority: 2 },
  emergency: { perCell: [1.6, 2.7, 4.1], standbyMult: 0.30, priority: 0 },
  repair:    { perCell: [1.5, 2.5, 3.8], standbyMult: 0.30, priority: 1 },
  hvac:      { perCell: [2.0, 3.4, 5.2], standbyMult: 0.35, priority: 1 },
};

export const HARDCORE_ROOM_WATER_IND: Record<string, number> = {
  diner: 1.2,
  medbay: 1.0,
  science: 1.4,
  gym: 0.6,
  prison: 0.4,
  bathhouse: 2.2,
  farm: 1.8,
  armory: 0.2,
  workshop: 0.8,
  datacenter: 1.6,
  mining: 1.2,
  recycling: 0.6,
  hvac: 0.8,
};

export const VAULT_TEMP_CONFIG = {
  initialTempC: 22,
  comfortMinC: 18,
  comfortMaxC: 26,
  targetTempC: 22,
  minTempC: 6,
  maxTempC: 42,
  quickRepairCapsCost: 25,
  emergencyDmgReduction: 0.25,
  emergencyDpsMult: 1.35,
} as const;

export const RADIO_GACHA_CONFIG = {
  singleCost: 120,
  multiCount: 5,
  multiCost: 540,
  baseFail: 0.40,
  minFail: 0.15,
  baseCommon: 0.44,
  baseRare: 0.13,
  baseLegend: 0.03,
  failStreakPity: 3,
  rarePityLimit: 20,
  baseCooldownSec: 15,
  computeBoostCost: 2,
  computeBoostFailDrop: 0.10,
} as const;

export const EXPANSION_CONFIG = {
  farmBaseRawFoodPerCellPerHour: 1.2,
  farmSpectrumMult: { 1: 1.00, 2: 1.55, 3: 2.25 } as Record<number, number>,
  rawFoodDirectEatFood: 3.0,
  rawFoodDirectEatHappyPenalty: 2,
  dinerRawFoodToFoodByLevel: { 1: 9.0, 2: 10.5, 3: 12.0 } as Record<number, number>,
  dinerNoRawFoodMult: 0.35,
  bathHappyPerHourByLevel: { 1: 8, 2: 12, 3: 18 } as Record<number, number>,
  bathExtraWaterPerBatherPerHour: 0.9,
  bathCleanBonusTimerSec: 4 * 30, // 4 game hours
  bathCleanEfficiencyBonus: 0.06,
  bathCleanDurationSec: 30, // 1 game hour
  prisonDetainHappyPerHour: -4,
  prisonLockdownPowerMult: 1.25,
  prisonEscapeUnpoweredSec: 60, // 2 game hours
  armoryLiveFireAmmoPerHour: 2,
  armoryLiveFirePMult: 1.8,
  armoryAlertDefBonus: 0.15,
  doorUpgradeCostByLevel: { 2: 240, 3: 520 } as Record<number, number>,
} as const;

export const WEAPON_AMMO_KIND: Record<string, 'ammo9mm' | 'ammo556' | null> = {
  fist: null,
  pistol: 'ammo9mm',
  shotgun: 'ammo556',
  laser: null,
  plasma: null,
  hammer: null,
  ellen_shears: null,
  seele_scythe: null,
};

export const WORKSHOP_RECIPES: WorkshopRecipeConfig[] = [
  {
    id: 'ammo9mm',
    name: '9mm 弹药箱',
    minLevel: 1,
    hours: 1.0,
    cost: { scrapMetal: 1, caps: 20 },
    output: { kind: 'ammo9mm', amount: 12 },
  },
  {
    id: 'ammo556',
    name: '5.56mm 弹药箱',
    minLevel: 2,
    hours: 1.4,
    cost: { scrapMetal: 2, recycledPlastic: 1 },
    output: { kind: 'ammo556', amount: 10 },
  },
  {
    id: 'pistol',
    name: '10mm手枪',
    minLevel: 1,
    hours: 2.5,
    cost: { scrapMetal: 2, recycledPlastic: 1 },
    output: { kind: 'weapon', weaponId: 'pistol' },
  },
  {
    id: 'shotgun',
    name: '霰弹枪',
    minLevel: 2,
    hours: 4.0,
    cost: { scrapMetal: 4, recycledPlastic: 2 },
    output: { kind: 'weapon', weaponId: 'shotgun' },
  },
  {
    id: 'laser',
    name: '激光步枪',
    minLevel: 3,
    hours: 6.0,
    cost: { scrapMetal: 5, recycledPlastic: 3, computeUnit: 2 },
    output: { kind: 'weapon', weaponId: 'laser' },
  },
  {
    id: 'plasma',
    name: '等离子炮',
    minLevel: 3,
    minCells: 3,
    hours: 10.0,
    cost: { scrapMetal: 8, computeUnit: 4, btc: 0.005 },
    output: { kind: 'weapon', weaponId: 'plasma' },
  },
];

export const PHASE3_CONFIG = {
  workshopOverdriveSpeedMult: 2.6,
  workshopOverdrivePowerMult: 1.6,
  noAmmoDamageMult: 0.55,
  recyclingBaseWastePerHour: 1.4,
  recyclingMetalPerWaste: 0.55,
  recyclingPlasticPerWaste: 0.45,
  recyclingJamChancePerHour: 0.035,
  datacenterComputeByLevel: { 1: 0.35, 2: 0.60, 3: 0.95 } as Record<number, number>,
  miningBtcByLevel: { 1: 0.0002, 2: 0.00038, 3: 0.00065 } as Record<number, number>,
  miningComputeBoostCostPerHour: 1.0,
  miningComputeBoostMult: 1.35,
  miningOverheatProdMult: 0.45,
  miningOverheatPowerMult: 1.15,
  btcRateMinPerMbtc: 80,
  btcRateMaxPerMbtc: 160,
  btcShopItems: [
    { id: 'lunchbox', name: '豪华午餐盒', costBtc: 0.0025, desc: '立即获得 +1 午餐盒' },
    { id: 'compute_pack', name: '算力数据组 x4', costBtc: 0.0015, desc: '补充 4 个算力单元' },
    { id: 'ammo_bundle', name: '特种弹药包', costBtc: 0.0012, desc: '+24 9mm / +16 5.56mm' },
    { id: 'plasma_bp', name: '等离子炮', costBtc: 0.0065, desc: '直接配发传说能量武器' },
    { id: 'power_armor', name: 'T-45动力甲', costBtc: 0.0070, desc: '直接配发传说防具' },
  ],
} as const;

export const HARDCORE_WIDTH_DRAIN_MULT: Record<number, number> = {
  1: 1.00,
  2: 1.85,
  3: 2.65,
};

export const HARDCORE_WIDTH_PROD_MULT: Record<number, number> = {
  1: 1.00,
  2: 1.80,
  3: 2.55,
};

export const HARDCORE_LEVEL_PROD_MULT: Record<number, number> = {
  1: 1.00,
  2: 1.45,
  3: 2.00,
};

export const STRATA_POWER_MULT: Record<'loam' | 'shale' | 'basalt', number> = {
  loam: 1.00,
  shale: 1.08,
  basalt: 1.18,
};

export const DINER_EFFICIENCY_BY_LEVEL: Record<number, { food: number; water: number }> = {
  1: { food: 1.10, water: 1.15 },
  2: { food: 1.00, water: 1.00 },
  3: { food: 0.88, water: 0.85 },
};

export const DW_CONSUMPTION = {
  baseWaterPerHour: 0.75,
  mealFoodBase: 12.0,
  mealWaterBase: 3.0,
  heavyWaterMult: 1.30,
  basaltWaterMult: 1.15,
  sleepWaterMult: 0.60,
  heavyMealMult: 1.25,
  lightMealMult: 0.75,
  powerArmorMealMult: 1.10,
  starveHpPerHourTier2: 3.0,
  starveHpPerHourTier3: 8.0,
  waterZeroRadPerHour: 4.0,
  waterLowThreshold: 0.10,
  waterLowProdMult: 0.60,
} as const;

export const POWER_SHED_THRESHOLDS = {
  p3Off: 0.15,
  p3On: 0.20,
  p2Off: 0.05,
  p2On: 0.12,
  p1Off: 0.005,
  p1On: 0.08,
} as const;

export const CARAVAN_COST_CAPS = 100;
export const CARAVAN_SUPPLY_AMOUNT = 30;
export const CARAVAN_COOLDOWN_SEC = 720;

export const FORECOURT_CONFIG = {
  summonCapsCost: 80,
  loading: {
    upgradeCost: { 2: 260, 3: 560 } as Record<number, number>,
    staySecByLevel: { 1: 45, 2: 60, 3: 75 } as Record<number, number>,
    etaSecByLevel: { 1: 90, 2: 65, 3: 45 } as Record<number, number>,
    discountByLevel: { 1: 1.00, 2: 0.85, 3: 0.72 } as Record<number, number>,
    amountMultByLevel: { 1: 1.00, 2: 1.35, 3: 1.75 } as Record<number, number>,
  },
  defense: {
    upgradeCost: { 2: 240, 3: 500 } as Record<number, number>,
    raiderDmgReductionByLevel: { 1: 0.15, 2: 0.25, 3: 0.35 } as Record<number, number>,
    autoInterceptDpsByLevel: { 1: 1.8, 2: 3.4, 3: 5.5 } as Record<number, number>,
  },
  vehicle: {
    upgradeCost: { 2: 280, 3: 600 } as Record<number, number>,
    speedMultByLevel: { 1: 1.15, 2: 1.30, 3: 1.45 } as Record<number, number>,
    returnSpeedMultByLevel: { 1: 1.15, 2: 1.30, 3: 1.50 } as Record<number, number>,
    capsBonusMultByLevel: { 1: 1.10, 2: 1.22, 3: 1.38 } as Record<number, number>,
  },
  offers: [
    { id: 'food' as const, label: '压缩口粮箱', baseAmount: 30, baseCost: 55, target: 'resource' as const, key: 'food' as const },
    { id: 'water' as const, label: '净化水桶组', baseAmount: 30, baseCost: 55, target: 'resource' as const, key: 'water' as const },
    { id: 'rawFood' as const, label: '鲜蔬原料箱', baseAmount: 10, baseCost: 48, target: 'material' as const, key: 'rawFood' as const },
    { id: 'ammo9mm' as const, label: '9mm 弹药箱', baseAmount: 14, baseCost: 45, target: 'material' as const, key: 'ammo9mm' as const },
    { id: 'ammo556' as const, label: '5.56mm 弹药箱', baseAmount: 10, baseCost: 65, target: 'material' as const, key: 'ammo556' as const },
    { id: 'stim' as const, label: '军用治疗针', baseAmount: 2, baseCost: 85, target: 'item' as const, key: 'stim' as const },
  ],
} as const;

export const ROOM_TYPES: Record<string, RoomTypeConfig> = {
  door:     { id:'door', name:'避难所大门', icon:'🚪', color:'#64748b', cost:0, powerUse:1.5, stat:'E', buildable:false, desc:'配备自动防护炮塔（Lv.1-2 单武器 / Lv.3 双武器），遇敌时自动开火并满载耗电，也是新幸存者入口。' },
  elevator: { id:'elevator', name:'电梯井', icon:'🛗', color:'#64748b', cost:40, powerUse:0.4, stat:null, buildable:true, desc:'连接上下楼层，让居民快速通行并向更深地层扩建。' },
  power:    { id:'power', name:'发电厂', icon:'⚡', color:'#eab308', cost:100, powerUse:0, stat:'S', buildable:true, desc:'全自动实时流式产电（无需驻守即可发电，派驻力量 S 居民额外增产）。满电自动待机，停电可冷启动。', produces:'power', baseYield:9, baseTime:30 },
  water:    { id:'water', name:'净水站', icon:'💧', color:'#0ea5e9', cost:100, powerUse:1.8, stat:'P', buildable:true, desc:'全自动实时流式产水（无需驻守即可产水，派驻感知 P 居民额外增产）。满水自动拉闸断电保压。', produces:'water', baseYield:9, baseTime:30 },
  diner:    { id:'diner', name:'餐厅', icon:'🍖', color:'#f97316', cost:100, powerUse:1.5, stat:'A', buildable:true, desc:'每小时自动烹饪入仓（主属性：敏捷 A）。等级越高用餐越省粮。', produces:'food', baseYield:8, baseTime:30 },
  quarters: { id:'quarters', name:'宿舍', icon:'🛏️', color:'#a855f7', cost:120, powerUse:0.8, stat:'C', buildable:true, desc:'提升人口上限 +4/格，为居民提供休息空间与舒适度。', popBonus:4 },
  medbay:   { id:'medbay', name:'医务室', icon:'💉', color:'#10b981', cost:160, powerUse:2.2, stat:'I', buildable:true, desc:'合成治疗针（主属性：智力 I），快速恢复受伤居民。', produces:'stim', baseYield:1, baseTime:20 },
  science:  { id:'science', name:'科学实验室', icon:'☢', color:'#60a5fa', cost:175, powerUse:2.5, stat:'I', buildable:true, desc:'合成消辐宁（主属性：智力 I），清除居民体内辐射。', produces:'radaway', baseYield:1, baseTime:22 },
  gym:      { id:'gym', name:'健身房', icon:'🏋️', color:'#ec4899', cost:180, powerUse:1.2, stat:'S', buildable:true, desc:'居民进驻后自动锻炼并永久提升力量 S / 耐力 E 等级！' },
  radio:    { id:'radio', name:'无线电室', icon:'📻', color:'#06b6d4', cost:200, powerUse:2.0, stat:'C', buildable:true, desc:'消耗瓶盖发射招募广播（唯一新居民来源），也可呼叫商队空投。' },
  storage:  { id:'storage', name:'仓库', icon:'📦', color:'#b45309', cost:130, powerUse:0.5, stat:'E', buildable:true, desc:'每格提升电力/食物/水源与食材上限，并降低每日自然损耗。', capBonus:50 },
  prison:   { id:'prison', name:'监狱/禁闭室', icon:'🔒', color:'#64748b', cost:180, powerUse:1.2, stat:'S', buildable:true, desc:'关押骚动或待审居民（豁免 24 小时日程），3 格支持审讯情报。' },
  bathhouse:{ id:'bathhouse', name:'公共浴室', icon:'♨', color:'#14b8a6', cost:160, powerUse:1.4, stat:'E', buildable:true, desc:'仅在使用或消毒时通电。大幅恢复心情与精力，并附带清爽增效。' },
  farm:     { id:'farm', name:'垂直水培菜园', icon:'🌱', color:'#22c55e', cost:150, powerUse:1.6, stat:'P', buildable:true, desc:'全自动耗水培育初级食材（无需专人值守，驻守可提速），三级光谱增产。' },
  armory:   { id:'armory', name:'枪械武器库', icon:'⌖', color:'#f59e0b', cost:210, powerUse:1.1, stat:'P', buildable:true, desc:'训练感知 P / 敏捷 A（互补健身房），战备模式提升防线防御。' },
  recycling:{ id:'recycling', name:'回收站', icon:'♻', color:'#14b8a6', cost:190, powerUse:1.8, stat:'S', buildable:true, desc:'自动将废料转化为再生金属锭与塑料颗粒，并支持多余装备拆解。' },
  workshop: { id:'workshop', name:'武器弹药车间', icon:'⚒', color:'#d97706', cost:240, powerUse:2.4, stat:'I', buildable:true, desc:'消耗金属与塑料制造 9mm/5.56mm 弹药与各阶武器，支持赶工模式。' },
  datacenter:{ id:'datacenter', name:'数据中心', icon:'▤', color:'#06b6d4', cost:320, powerUse:4.0, stat:'I', buildable:true, desc:'液冷高耗电算力阵列，产出算力单元赋能抽卡、矿场与高端武器。' },
  mining:   { id:'mining', name:'BTC 矿场', icon:'₿', color:'#f97316', cost:360, powerUse:5.5, stat:'I', buildable:true, desc:'高耗电挖矿设施持续产出 BTC，可兑换瓶盖或稀缺装备。' },
  emergency:{ id:'emergency', name:'应急中心', icon:'🚨', color:'#ef4444', cost:220, powerUse:1.6, stat:'A', buildable:true, desc:'常驻巡防小队定时跨层巡逻；任意房间发生危机时自动驰援并降低全员受击伤害。' },
  repair:   { id:'repair', name:'维修中心', icon:'🔧', color:'#f59e0b', cost:200, powerUse:1.5, stat:'S', buildable:true, desc:'灾后自动跨层赶往受损房间抢修设备，恢复 100% 生产效率与结构耐久。' },
  hvac:     { id:'hvac', name:'温控室', icon:'🌡️', color:'#38bdf8', cost:210, powerUse:2.0, stat:'I', buildable:true, desc:'监测并自动调节全所室内温度（18–26°C 舒适区间），过冷自动供暖、过热自动通风散热。' },
};

export const WEAPONS: WeaponConfig[] = [
  { id:'ellen_shears', name:'巨型剪刀刃', dmg:22, atkType:'物理', rangeType:'近战', baseAtkSpeed:0.95, crit:22, cdmg:65, icon:'✂️', rarity:'legend' },
  { id:'seele_scythe', name:'蓝蝴蝶镰刀', dmg:24, atkType:'量子', rangeType:'近战', baseAtkSpeed:1.05, crit:24, cdmg:70, icon:'🦋', rarity:'legend' },
  { id:'fist',    name:'徒手',       dmg:3,  atkType:'物理', rangeType:'近战', baseAtkSpeed:1.20, crit:0,  cdmg:0,  icon:'👊', rarity:'common' },
  { id:'pistol',  name:'10mm手枪',   dmg:6,  atkType:'物理', rangeType:'远程', baseAtkSpeed:1.15, crit:5,  cdmg:10, icon:'🔫', rarity:'common' },
  { id:'shotgun', name:'霰弹枪',     dmg:10, atkType:'物理', rangeType:'远程', baseAtkSpeed:0.70, crit:8,  cdmg:25, icon:'💥', rarity:'rare' },
  { id:'laser',   name:'激光步枪',   dmg:14, atkType:'能量', rangeType:'远程', baseAtkSpeed:1.35, crit:12, cdmg:20, icon:'🔦', rarity:'rare' },
  { id:'plasma',  name:'等离子炮',   dmg:20, atkType:'能量', rangeType:'远程', baseAtkSpeed:0.85, crit:16, cdmg:40, icon:'⚡', rarity:'legend' },
  { id:'hammer',  name:'动力重锤',   dmg:17, atkType:'物理', rangeType:'近战', baseAtkSpeed:0.65, crit:10, cdmg:45, icon:'🔨', rarity:'legend' },
];

export const ENEMY_CODEX: EnemyCodexConfig[] = [
  { id: 'raider', name: '废土掠夺者', category: '入侵者', counterHint: '量子 1.35× / 能量 1.25×', unlockHint: '击退掠夺者解锁', rarity: 'common', danger: '中等' },
  { id: 'raider_elite', name: '精英掠夺者', category: '精英入侵', counterHint: '量子 1.35× / 能量 1.25×', unlockHint: '击退精英掠夺者解锁', rarity: 'legend', danger: '极高' },
  { id: 'roach', name: '辐射巨蟑', category: '变异生物', counterHint: '量子 1.25× / 物理 1.20×', unlockHint: '消灭虫灾解锁', rarity: 'common', danger: '较低' },
  { id: 'fire', name: '电气火灾', category: '房间灾害', counterHint: '量子 1.30× / 能量 1.15×', unlockHint: '扑灭火灾解锁', rarity: 'rare', danger: '较高' },
  { id: 'ghoul', name: '发光尸鬼', category: '废土怪物', counterHint: '能量 / 量子高伤', unlockHint: '废土探索遭遇解锁', rarity: 'rare', danger: '高' },
];

export const OUTFITS: OutfitConfig[] = [
  { id:'vault',   name:'42号连体衣', bonus:{},        pdef:2,  mdef:2,  color:'#1d4ed8', stripe:'#facc15', icon:'👕', rarity:'common' },
  { id:'eng',     name:'重型工程服', bonus:{ S:2, E:1 }, pdef:8,  mdef:4,  color:'#b45309', stripe:'#fef08a', icon:'🦺', rarity:'rare' },
  { id:'lab',     name:'科研白大褂', bonus:{ I:2, P:1 }, pdef:3,  mdef:10, color:'#cbd5e1', stripe:'#38bdf8', icon:'🥼', rarity:'rare' },
  { id:'chef',    name:'复古厨师装', bonus:{ A:2, C:1 }, pdef:4,  mdef:5,  color:'#e2e8f0', stripe:'#fb923c', icon:'🧑‍🍳', rarity:'rare' },
  { id:'ranger',  name:'废土游骑甲', bonus:{ E:2, A:2, P:1 }, pdef:12, mdef:9,  color:'#44403c', stripe:'#ef4444', icon:'🧥', rarity:'legend' },
  { id:'power',   name:'T-45动力甲', bonus:{ S:3, E:3 }, pdef:18, mdef:14, color:'#64748b', stripe:'#facc15', icon:'🤖', rarity:'legend' },
];

export const PETS: PetConfig[] = [
  { id:'none',    name:'无宠物',       icon:'🐾', desc:'尚未携带宠物',       rarity:'common', dmg:0, happy:0, hp:0, prod:0 },
  { id:'dog',     name:'废土牧羊犬',   icon:'🐕', desc:'战斗伤害 +4',        rarity:'common', dmg:4, happy:0, hp:0, prod:0 },
  { id:'cat',     name:'避难所三花猫', icon:'🐈', desc:'幸福度 +10%',        rarity:'common', dmg:0, happy:10, hp:0, prod:0 },
  { id:'parrot',  name:'辐射鹦鹉',     icon:'🦜', desc:'产出/瓶盖 +18%',     rarity:'rare',   dmg:0, happy:5, hp:0, prod:0.18 },
  { id:'golden',  name:'金毛救援犬',   icon:'🦮', desc:'生命上限 +25',       rarity:'rare',   dmg:2, happy:4, hp:25, prod:0 },
  { id:'wolf',    name:'雪原冰狼',     icon:'🐺', desc:'伤害 +8 · 生命 +20', rarity:'legend', dmg:8, happy:0, hp:20, prod:0 },
  { id:'bcat',    name:'暗影黑猫',     icon:'🐈‍⬛', desc:'生产 +25% · 幸+8%', rarity:'legend', dmg:2, happy:8, hp:10, prod:0.25 },
];

export const OTHERS: OtherConfig[] = [
  { id:'none',      name:'无饰品',     icon:'🎒', desc:'尚未佩戴其他饰品',   rarity:'common', dmg:0, happy:0, hp:0, prod:0 },
  { id:'coin',      name:'幸运硬币',   icon:'🪙', desc:'产出/瓶盖 +10%',     rarity:'common', dmg:0, happy:3, hp:0, prod:0.10 },
  { id:'goggles',   name:'战术护目镜', icon:'🥽', desc:'战斗伤害 +3',        rarity:'rare',   dmg:3, happy:0, hp:0, prod:0 },
  { id:'watch',     name:'复古怀表',   icon:'⌚', desc:'生产速度 +15%',      rarity:'rare',   dmg:0, happy:4, hp:0, prod:0.15 },
  { id:'charm',     name:'核子护符',   icon:'☢️', desc:'生命 +20 · 幸+6%',   rarity:'legend', dmg:2, happy:6, hp:20, prod:0.08 },
  { id:'harmonica', name:'老式口琴',   icon:'🎵', desc:'幸福度 +12%',        rarity:'rare',   dmg:0, happy:12, hp:0, prod:0.06 },
];

export const WASTELAND_OUTPOSTS: OutpostConfig[] = [
  { id: 'shop',   name: '废弃便利店',   dist: 0.8, icon: '🏪', loot: '瓶盖与基础物资' },
  { id: 'gas',    name: '红火箭加油站', dist: 1.8, icon: '⛽', loot: '宠物与补给线索' },
  { id: 'relay',  name: '核能中继站',   dist: 3.2, icon: '📡', loot: '稀有能量武器' },
  { id: 'armory', name: '旧城军火库',   dist: 5.0, icon: '🪖', loot: '传说级装备掉落' },
];

export const WASTE_EVENTS: WasteEventConfig[] = [
  { txt:'在废弃便利店撬开收银机，顺手搬出战前罐头！', caps:[30,70], dmg:[0,0], food:[15,35] },
  { txt:'搜刮旧加油站，捡到瓶盖和密封罐头。', caps:[22,50], dmg:[2,6], food:[15,28] },
  { txt:'击退野生发光尸鬼，搜出净水滤芯与战利品！', caps:[48,105], dmg:[7,14], gearChance:0.35, water:[15,30] },
  { txt:'在废墟诊所找到一支完好的治疗针和瓶装水！', caps:[12,28], dmg:[0,3], stim:1, water:[15,25] },
  { txt:'遇见废土神秘商人，顺手换到一颗核子电池！', caps:[25,55], dmg:[0,0], gearChance:0.45, power:[20,40] },
  { txt:'误入辐射风暴，赶紧躲进报废公交。', caps:[8,20], dmg:[9,16] },
  { txt:'端掉小型掠夺者营地，缴获能源与口粮！', caps:[65,130], dmg:[10,18], gearChance:0.6, food:[20,35], power:[20,40] },
];

export const ZOMBIE_VARIANTS = {
  walker: { id: 'walker', label: '行尸', scale: 1.0, speedMult: 1.0, armSwingMult: 1.0, hpMult: 1.0, skinHex: '#5a8c45', shirtHex: '#149cb8' },
  runner: { id: 'runner', label: '疾跑尸', scale: 0.78, speedMult: 1.45, armSwingMult: 1.4, hpMult: 0.82, skinHex: '#84cc16', shirtHex: '#0ea5e9' },
  brute:  { id: 'brute',  label: '矿工重尸', scale: 1.25, speedMult: 0.82, armSwingMult: 0.9, hpMult: 1.38, skinHex: '#4f7a6d', shirtHex: '#334155', helmet: true },
  alpha:  { id: 'alpha',  label: '阿尔法头目', scale: 1.38, speedMult: 1.08, armSwingMult: 1.25, hpMult: 1.75, skinHex: '#7e2249', shirtHex: '#3b0764', glowEyes: true },
} as const;

export const BUILD_CATEGORIES = [
  { id: 'all', label: '全部' },
  { id: 'survival', label: '生存基础' },
  { id: 'comfort', label: '舒适培养' },
  { id: 'ops', label: '安保运维' },
  { id: 'industry', label: '工业BTC' },
] as const;

export type BuildCategoryId = (typeof BUILD_CATEGORIES)[number]['id'];

export const ROOM_BUILD_CATEGORY: Record<string, Exclude<BuildCategoryId, 'all'>> = {
  power: 'survival',
  diner: 'survival',
  water: 'survival',
  farm: 'survival',
  quarters: 'comfort',
  medbay: 'comfort',
  science: 'comfort',
  gym: 'comfort',
  bathhouse: 'comfort',
  storage: 'ops',
  radio: 'ops',
  prison: 'ops',
  armory: 'ops',
  emergency: 'ops',
  repair: 'ops',
  hvac: 'ops',
  workshop: 'industry',
  recycling: 'industry',
  datacenter: 'industry',
  mining: 'industry',
};

export const STRATA_MILESTONES = [
  { id: 'shale', zone: 'shale' as const, minRow: 4, label: '页岩层开拓先锋', caps: 120, lunchboxes: 1, scrapMetal: 6 },
  { id: 'basalt', zone: 'basalt' as const, minRow: 8, label: '玄武岩深层先驱', caps: 240, lunchboxes: 1, scrapMetal: 12 },
] as const;

export const WATER_BUFFER_CONFIG = {
  graceDays: 2,
  graceDrainMult: 0.68,
  autoSaveRatio: 0.35,
  saveModeDrainMult: 0.78,
} as const;

export const CARAVAN_ESCORT_CONFIG = {
  bonusCaps: 120,
  discountPct: 20,
  discountDurationSec: 180,
  failStayPenaltySec: 18,
} as const;

export const MOTION_LIGHT_CONFIG = {
  offDelaySec: 5.0,
  fadeSec: 0.25,
  standbyDimOpacity2D: 0.30,
  standbyDimOpacity3D: 0.28,
} as const;

export const OPS_MAINT_CONFIG = {
  agedEffMult: 0.80,
  maxConcurrentAged: 2,
  agedSpawnChancePerRoomSec: 0.0022,
  agedSpawnChanceNoCenterMult: 0.45,
  agedRepairBasePerSec: 14,
  agedRepairPerStatSec: 1.8,
  manualMaintStepProg: 35,
  manualMaintCooldownSec: 1.2,
  maxTrashPerRoom: 3,
  maxTrashRooms: 3,
  trashSpawnChancePerOccupiedSec: 0.0032,
  trashSpawnChanceNoCenterMult: 0.5,
  trashHappyPenaltyThreshold: 2,
  trashHappyPenalty: 4,
  scrapPerTrash: 1.5,
  manualCleanScrapMult: 0.6,
  manualCleanCooldownSec: 0.8,
  cleanupSecPerUnit: 1.6,
} as const;

export const TEMP_OVERLAY_CONFIG = {
  snowThresholdC: 14,
  emberThresholdC: 29,
  maxParticles: 28,
} as const;

export const HELICOPTER_CONFIG = {
  cooldownSec: 20,
} as const;

