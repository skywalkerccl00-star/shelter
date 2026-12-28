import type {
  OtherConfig,
  OutfitConfig,
  OutpostConfig,
  PetConfig,
  RoomTypeConfig,
  WasteEventConfig,
  WeaponConfig,
} from '../types/game';

export const APP_VERSION = '2.0.0';
export const SCHEMA_VERSION = 4;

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
export const DOWNED_AUTO_STABILIZE_SEC = 35;

export const ROOM_TYPES: Record<string, RoomTypeConfig> = {
  door:     { id:'door', name:'避难所大门', icon:'🚪', color:'#64748b', cost:0, powerUse:0, stat:'E', buildable:false, desc:'抵御掠夺者入侵的第一道防线，新幸存者在此等候。' },
  elevator: { id:'elevator', name:'电梯井', icon:'🛗', color:'#64748b', cost:40, powerUse:0.2, stat:null, buildable:true, desc:'连接上下楼层，让居民快速通行并向更深地层扩建。' },
  power:    { id:'power', name:'发电厂', icon:'⚡', color:'#eab308', cost:100, powerUse:0, stat:'S', buildable:true, desc:'产出电力（主属性：力量 S）。缺电会使房间停摆。', produces:'power', baseYield:20, baseTime:9.5 },
  water:    { id:'water', name:'净水站', icon:'💧', color:'#0ea5e9', cost:100, powerUse:0.9, stat:'P', buildable:true, desc:'产出水源（主属性：感知 P）。缺水会导致居民受辐射。', produces:'water', baseYield:18, baseTime:10 },
  diner:    { id:'diner', name:'餐厅', icon:'🍖', color:'#f97316', cost:100, powerUse:0.9, stat:'A', buildable:true, desc:'产出食物（主属性：敏捷 A）。缺粮会导致居民掉血。', produces:'food', baseYield:18, baseTime:10 },
  quarters: { id:'quarters', name:'宿舍', icon:'🛏️', color:'#a855f7', cost:120, powerUse:0.7, stat:'C', buildable:true, desc:'提升人口上限 +4/格，为居民提供休息空间与舒适度。', popBonus:4 },
  medbay:   { id:'medbay', name:'医务室', icon:'💉', color:'#10b981', cost:160, powerUse:1.0, stat:'I', buildable:true, desc:'合成治疗针（主属性：智力 I），快速恢复受伤居民。', produces:'stim', baseYield:1, baseTime:20 },
  science:  { id:'science', name:'科学实验室', icon:'☢', color:'#60a5fa', cost:175, powerUse:1.0, stat:'I', buildable:true, desc:'合成消辐宁（主属性：智力 I），清除居民体内辐射。', produces:'radaway', baseYield:1, baseTime:22 },
  gym:      { id:'gym', name:'健身房', icon:'🏋️', color:'#ec4899', cost:180, powerUse:0.8, stat:'S', buildable:true, desc:'居民进驻后自动锻炼并永久提升力量 S / 耐力 E 等级！' },
  radio:    { id:'radio', name:'无线电室', icon:'📻', color:'#06b6d4', cost:200, powerUse:1.1, stat:'C', buildable:true, desc:'提升全避难所幸福度，并持续吸引新幸存者上门！' },
  storage:  { id:'storage', name:'仓库', icon:'📦', color:'#b45309', cost:130, powerUse:0.4, stat:'E', buildable:true, desc:'每格提升电力/食物/水源存储上限 +50。', capBonus:50 },
};

export const WEAPONS: WeaponConfig[] = [
  { id:'ellen_shears', name:'巨型剪刀刃', dmg:22, atkType:'物理', crit:22, cdmg:65, icon:'✂️', rarity:'legend' },
  { id:'seele_scythe', name:'蓝蝴蝶镰刀', dmg:24, atkType:'量子', crit:24, cdmg:70, icon:'🦋', rarity:'legend' },
  { id:'fist',    name:'徒手',       dmg:3,  atkType:'物理', crit:0,  cdmg:0,  icon:'👊', rarity:'common' },
  { id:'pistol',  name:'10mm手枪',   dmg:6,  atkType:'物理', crit:5,  cdmg:10, icon:'🔫', rarity:'common' },
  { id:'shotgun', name:'霰弹枪',     dmg:10, atkType:'物理', crit:8,  cdmg:25, icon:'💥', rarity:'rare' },
  { id:'laser',   name:'激光步枪',   dmg:14, atkType:'能量', crit:12, cdmg:20, icon:'🔦', rarity:'rare' },
  { id:'plasma',  name:'等离子炮',   dmg:20, atkType:'能量', crit:16, cdmg:40, icon:'⚡', rarity:'legend' },
  { id:'hammer',  name:'动力重锤',   dmg:17, atkType:'物理', crit:10, cdmg:45, icon:'🔨', rarity:'legend' },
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
  { txt:'在废弃便利店撬开收银机！', caps:[30,70], dmg:[0,0] },
  { txt:'搜刮旧加油站，捡到瓶盖和罐头。', caps:[22,50], dmg:[2,6] },
  { txt:'击退野生发光尸鬼，收获满满！', caps:[48,105], dmg:[7,14], gearChance:0.35 },
  { txt:'在废墟诊所找到一支完好的治疗针！', caps:[12,28], dmg:[0,3], stim:1 },
  { txt:'遇见废土神秘商人，低价淘到好东西！', caps:[25,55], dmg:[0,0], gearChance:0.45 },
  { txt:'误入辐射风暴，赶紧躲进报废公交。', caps:[8,20], dmg:[9,16] },
  { txt:'端掉小型掠夺者营地！', caps:[65,130], dmg:[10,18], gearChance:0.6 },
];
