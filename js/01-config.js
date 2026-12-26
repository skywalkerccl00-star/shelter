  'use strict';

  // ==================== CONFIG ====================
  const COLS = 8;
  const ROWS = 4;
  const SAVE_KEY = 'vault42_landscape_v3';

  const ROOM_TYPES = {
    door:     { id:'door', name:'避难所大门', icon:'🚪', color:'#64748b', cost:0, powerUse:0, stat:'E', buildable:false, desc:'抵御掠夺者入侵的第一道防线，新幸存者在此等候。' },
    elevator: { id:'elevator', name:'电梯井', icon:'🛗', color:'#64748b', cost:40, powerUse:0.2, stat:null, buildable:true, desc:'连接上下楼层，让居民快速通行并向更深地层扩建。' },
    power:    { id:'power', name:'发电厂', icon:'⚡', color:'#eab308', cost:100, powerUse:0, stat:'S', buildable:true, desc:'产出电力（主属性：力量 S）。缺电会使房间停摆。', produces:'power', baseYield:20, baseTime:9.5 },
    water:    { id:'water', name:'净水站', icon:'💧', color:'#0ea5e9', cost:100, powerUse:0.9, stat:'P', buildable:true, desc:'产出水源（主属性：感知 P）。缺水会导致居民受辐射。', produces:'water', baseYield:18, baseTime:10 },
    diner:    { id:'diner', name:'餐厅', icon:'🍖', color:'#f97316', cost:100, powerUse:0.9, stat:'A', buildable:true, desc:'产出食物（主属性：敏捷 A）。缺粮会导致居民掉血。', produces:'food', baseYield:18, baseTime:10 },
    quarters: { id:'quarters', name:'宿舍', icon:'🛏️', color:'#a855f7', cost:120, powerUse:0.7, stat:'C', buildable:true, desc:'提升人口上限 +4/格；男女同住可提升幸福度并孕育新居民。', popBonus:4 },
    medbay:   { id:'medbay', name:'医务室', icon:'💉', color:'#10b981', cost:160, powerUse:1.0, stat:'I', buildable:true, desc:'合成治疗针（主属性：智力 I），快速恢复受伤居民。', produces:'stim', baseYield:1, baseTime:20 },
    science:  { id:'science', name:'科学实验室', icon:'☢', color:'#60a5fa', cost:175, powerUse:1.0, stat:'I', buildable:true, desc:'合成消辐宁（主属性：智力 I），清除居民体内辐射。', produces:'radaway', baseYield:1, baseTime:22 },
    gym:      { id:'gym', name:'健身房', icon:'🏋️', color:'#ec4899', cost:180, powerUse:0.8, stat:'S', buildable:true, desc:'居民进驻后自动锻炼并永久提升力量 S / 耐力 E 等级！' },
    radio:    { id:'radio', name:'无线电室', icon:'📻', color:'#06b6d4', cost:200, powerUse:1.1, stat:'C', buildable:true, desc:'提升全避难所幸福度，并持续吸引新幸存者上门！' },
    storage:  { id:'storage', name:'仓库', icon:'📦', color:'#b45309', cost:130, powerUse:0.4, stat:'E', buildable:true, desc:'每格提升电力/食物/水源存储上限 +50。', capBonus:50 }
  };

  const WEAPONS = [
    { id:'ellen_shears', name:'巨型剪刀刃', dmg:22, atkType:'物理', crit:22, cdmg:65, icon:'✂️', rarity:'legend' },
    { id:'seele_scythe', name:'蓝蝴蝶镰刀', dmg:24, atkType:'量子', crit:24, cdmg:70, icon:'🦋', rarity:'legend' },
    { id:'fist',    name:'徒手',       dmg:3,  atkType:'物理', crit:0,  cdmg:0,  icon:'👊', rarity:'common' },
    { id:'pistol',  name:'10mm手枪',   dmg:6,  atkType:'物理', crit:5,  cdmg:10, icon:'🔫', rarity:'common' },
    { id:'shotgun', name:'霰弹枪',     dmg:10, atkType:'物理', crit:8,  cdmg:25, icon:'💥', rarity:'rare' },
    { id:'laser',   name:'激光步枪',   dmg:14, atkType:'能量', crit:12, cdmg:20, icon:'🔦', rarity:'rare' },
    { id:'plasma',  name:'等离子炮',   dmg:20, atkType:'能量', crit:16, cdmg:40, icon:'⚡', rarity:'legend' },
    { id:'hammer',  name:'动力重锤',   dmg:17, atkType:'物理', crit:10, cdmg:45, icon:'🔨', rarity:'legend' }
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
  const LEGEND_NAMES = ['艾莲','希儿','核爆老兵·凯撒','蓝衣博士·艾琳','废土传奇·零号','辐射猎手·诺拉'];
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
    incident: ['快拿灭火器！','开火！开火！','顶住！','别让它们跑了！']
  };

  const WASTE_EVENTS = [
    { txt:'在废弃便利店撬开收银机！', caps:[30,70], dmg:[0,0] },
    { txt:'搜刮旧加油站，捡到瓶盖和罐头。', caps:[22,50], dmg:[2,6] },
    { txt:'击退野生发光尸鬼，收获满满！', caps:[48,105], dmg:[7,14], gearChance:0.35 },
    { txt:'在废墟诊所找到一支完好的治疗针！', caps:[12,28], dmg:[0,3], stim:1 },
    { txt:'遇见废土神秘商人，低价淘到好东西！', caps:[25,55], dmg:[0,0], gearChance:0.45 },
    { txt:'误入辐射风暴，赶紧躲进报废公交。', caps:[8,20], dmg:[9,16] },
    { txt:'端掉小型掠夺者营地！', caps:[65,130], dmg:[10,18], gearChance:0.6 }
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

