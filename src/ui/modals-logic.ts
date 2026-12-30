export interface MaterialAlertInput {
  key: string;
  cur: number;
  max: number;
}

export interface MaterialStatus {
  pct: number;
  level: 'ok' | 'low' | 'empty';
  badge: string;
}

export function evaluateMaterialStatus(input: MaterialAlertInput): MaterialStatus {
  const max = Math.max(1, input.max || 1);
  const cur = Math.max(0, input.cur || 0);
  const pct = Math.min(100, Math.max(0, (cur / max) * 100));

  if (cur <= 0) {
    return { pct, level: 'empty', badge: '已耗尽' };
  }

  const absThresholds: Record<string, number> = {
    ammo9mm: 20,
    ammo556: 15,
    rawFood: 4,
    computeUnit: 2,
    scrapMetal: 3,
    recycledPlastic: 3,
  };
  const threshold = absThresholds[input.key];
  if (input.key === 'wasteScrap') {
    return pct >= 85
      ? { pct, level: 'low', badge: '即将满仓' }
      : { pct, level: 'ok', badge: `${Math.round(pct)}%` };
  }
  if ((threshold !== undefined && cur < threshold) || pct < 18) {
    return { pct, level: 'low', badge: '余量不足' };
  }
  return { pct, level: 'ok', badge: `${Math.round(pct)}%` };
}

export interface HourlyBucketLite {
  hour: number;
  powerProd: number;
  powerDrain: number;
  powerNet: number;
  foodProd: number;
  foodDrain: number;
  foodNet: number;
  waterProd: number;
  waterDrain: number;
  waterNet: number;
  computeProd: number;
  computeDrain: number;
  computeNet: number;
  btcRatePerH: number;
  workingCount?: number;
  eatingCount?: number;
  bathingCount?: number;
  sleepingCount?: number;
}

export interface ControlPanelSimOpts {
  addPowerPlant?: boolean;
  shutDownMining?: boolean;
  /** Assumed power draw per mining room when simulating mining shutdown (default 14/h). */
  miningPowerPerHour?: number;
  /** Assumed compute draw per mining room when simulating mining shutdown (default 0.6/h). */
  miningComputePerHour?: number;
  miningRoomCount?: number;
  /** Assumed extra power production from +1 simulated power plant (default 18/h). */
  simPowerPlantOutput?: number;
}

export type ControlPanelTab = 'overview' | 'power' | 'food' | 'water' | 'tech';

export interface ControlPanelKpis {
  netDay: number;
  netUnit: string;
  peakHour: number;
  peakVal: number;
  troughHour: number;
  troughVal: number;
  miningLabel: string;
  miningTone: 'ok' | 'warn' | 'muted';
  btcDayTotal: number;
}

export function applyControlPanelSimulation(
  hours: HourlyBucketLite[],
  opts: ControlPanelSimOpts = {},
): HourlyBucketLite[] {
  const addPower = opts.addPowerPlant ? (opts.simPowerPlantOutput ?? 18) : 0;
  const miningCount = Math.max(0, opts.miningRoomCount ?? 0);
  const shutMining = Boolean(opts.shutDownMining && miningCount > 0);
  const savedPowerPerH = shutMining ? miningCount * (opts.miningPowerPerHour ?? 14) : 0;
  const savedComputePerH = shutMining ? miningCount * (opts.miningComputePerHour ?? 0.6) : 0;

  return hours.map((hb) => {
    const powerProd = hb.powerProd + addPower;
    const powerDrain = Math.max(0, hb.powerDrain - (shutMining ? Math.min(hb.powerDrain, savedPowerPerH) : 0));
    const powerNet = powerProd - powerDrain;
    const computeDrain = Math.max(0, hb.computeDrain - (shutMining ? Math.min(hb.computeDrain, savedComputePerH) : 0));
    const computeNet = hb.computeProd - computeDrain;
    const btcRatePerH = shutMining ? 0 : hb.btcRatePerH;
    return {
      ...hb,
      powerProd,
      powerDrain,
      powerNet,
      computeDrain,
      computeNet,
      btcRatePerH,
    };
  });
}

export function getHourlyMetricValue(hb: HourlyBucketLite, tab: ControlPanelTab): number {
  if (tab === 'power') return hb.powerNet;
  if (tab === 'food') return hb.foodNet;
  if (tab === 'water') return hb.waterNet;
  if (tab === 'tech') return hb.computeNet;
  return hb.powerNet;
}

export function computeControlPanelKpis(
  hours: HourlyBucketLite[],
  tab: ControlPanelTab,
  opts: { miningRoomCount: number; shutDownMining: boolean; realMiningActive: boolean },
): ControlPanelKpis {
  const safeHours = hours.length > 0 ? hours : [];
  let netDay = 0;
  let btcDayTotal = 0;
  let peakHour = 0;
  let peakVal = -Infinity;
  let troughHour = 0;
  let troughVal = Infinity;

  for (const hb of safeHours) {
    const v = getHourlyMetricValue(hb, tab);
    netDay += v;
    btcDayTotal += hb.btcRatePerH;
    if (v > peakVal) {
      peakVal = v;
      peakHour = hb.hour;
    }
    if (v < troughVal) {
      troughVal = v;
      troughHour = hb.hour;
    }
  }

  if (safeHours.length === 0) {
    peakVal = 0;
    troughVal = 0;
  }

  let miningLabel = '未建造';
  let miningTone: 'ok' | 'warn' | 'muted' = 'muted';
  if (opts.miningRoomCount > 0) {
    if (opts.shutDownMining) {
      miningLabel = '模拟关停';
      miningTone = 'warn';
    } else if (!opts.realMiningActive) {
      miningLabel = '已关停';
      miningTone = 'warn';
    } else {
      miningLabel = `运行中 (${opts.miningRoomCount}座)`;
      miningTone = 'ok';
    }
  }

  const netUnit = tab === 'tech' ? ' U' : '';
  return {
    netDay,
    netUnit,
    peakHour,
    peakVal,
    troughHour,
    troughVal,
    miningLabel,
    miningTone,
    btcDayTotal,
  };
}

export interface SquadCandidateLite {
  id: number;
  name: string;
  level: number;
  hp: number;
  maxHp: number;
  endurance: number;
  atk: number;
  pdef: number;
  mdef: number;
  rangeType: '近战' | '远程';
  legend?: boolean;
  detained?: boolean;
  downed?: boolean;
}

export interface SquadStats {
  count: number;
  totalAtk: number;
  avgEndurance: number;
  meleeCount: number;
  rangedCount: number;
  isReady: boolean;
  missingCount: number;
}

export function computeSquadStats(members: SquadCandidateLite[]): SquadStats {
  const count = members.length;
  const totalAtk = members.reduce((acc, m) => acc + (m.atk || 0), 0);
  const avgEndurance = count > 0
    ? Math.round((members.reduce((acc, m) => acc + (m.endurance || 1), 0) / count) * 10) / 10
    : 0;
  const meleeCount = members.filter((m) => m.rangeType === '近战').length;
  const rangedCount = count - meleeCount;
  return {
    count,
    totalAtk,
    avgEndurance,
    meleeCount,
    rangedCount,
    isReady: count >= 3 && count <= 5,
    missingCount: Math.max(0, 3 - count),
  };
}

export function recommendSquadIds(candidates: SquadCandidateLite[], targetCount = 3): number[] {
  const eligible = candidates.filter((c) => !c.detained && !c.downed && c.hp > 0);
  const ranked = [...eligible].sort((a, b) => {
    const scoreA = a.atk * 1.4 + a.endurance * 4 + (a.pdef + a.mdef) * 0.6 + (a.legend ? 10 : 0) + (a.hp / Math.max(1, a.maxHp)) * 8;
    const scoreB = b.atk * 1.4 + b.endurance * 4 + (b.pdef + b.mdef) * 0.6 + (b.legend ? 10 : 0) + (b.hp / Math.max(1, b.maxHp)) * 8;
    return scoreB - scoreA;
  });
  return ranked.slice(0, Math.min(targetCount, 5)).map((c) => c.id);
}

export interface WasteLootRecord {
  kind: 'weapon' | 'outfit' | 'pet' | 'other';
  id: string;
  name: string;
  rarity?: 'common' | 'rare' | 'legend';
  count?: number;
}

export interface WasteTimelineRecord {
  t: number;
  dist: number;
  actor?: string;
  kind?: 'start' | 'combat' | 'loot' | 'choice' | 'supply' | 'hazard' | 'recall' | 'info';
  text: string;
}

export interface ExplorerLike {
  id: number;
  name: string;
  hp: number;
  maxHp: number;
  rad?: number;
  waste?: {
    squadId?: string;
    squadName?: string;
    squadZone?: string;
    eventTimer?: number;
    dist?: number;
    time?: number;
    caps?: number;
    stim?: number;
    radaway?: number;
    scrapMetal?: number;
    recycledPlastic?: number;
    carryStim?: number;
    carryRad?: number;
    gear?: string[];
    lootItems?: WasteLootRecord[];
    timeline?: WasteTimelineRecord[];
    returning?: boolean;
    returnTime?: number;
    logs?: string[];
    isSquadLeader?: boolean;
  } | null;
}

export interface GroupedSquad<T extends ExplorerLike = ExplorerLike> {
  key: string;
  name: string;
  zone: string;
  members: T[];
  leader: T;
  dist: number;
  time: number;
  caps: number;
  stim: number;
  radaway: number;
  scrapMetal: number;
  recycledPlastic: number;
  carryStim: number;
  carryRad: number;
  gear: string[];
  lootItems: WasteLootRecord[];
  returning: boolean;
  returnTime: number;
  logs: string[];
  timeline: WasteTimelineRecord[];
}

export function groupExpeditionSquads<T extends ExplorerLike>(explorers: T[]): GroupedSquad<T>[] {
  const map = new Map<string, T[]>();
  for (const d of explorers) {
    const key = d.waste?.squadId ? String(d.waste.squadId) : `solo_${d.id}`;
    const list = map.get(key);
    if (list) list.push(d);
    else map.set(key, [d]);
  }

  const squads: GroupedSquad<T>[] = [];
  for (const [key, members] of map.entries()) {
    const leader = members.find((m) => m.waste?.isSquadLeader) || members[0];
    const dist = Math.max(...members.map((m) => m.waste?.dist || 0));
    const time = Math.max(...members.map((m) => m.waste?.time || 0));
    const caps = members.reduce((sum, m) => sum + (m.waste?.caps || 0), 0);
    const stim = members.reduce((sum, m) => sum + (m.waste?.stim || 0), 0);
    const radaway = members.reduce((sum, m) => sum + (m.waste?.radaway || 0), 0);
    const scrapMetal = members.reduce((sum, m) => sum + (m.waste?.scrapMetal || 0), 0);
    const recycledPlastic = members.reduce((sum, m) => sum + (m.waste?.recycledPlastic || 0), 0);
    const carryStim = members.reduce((sum, m) => sum + (m.waste?.carryStim || 0), 0);
    const carryRad = members.reduce((sum, m) => sum + (m.waste?.carryRad || 0), 0);
    const gear = members.flatMap((m) => m.waste?.gear || []);

    const lootMap = new Map<string, WasteLootRecord>();
    for (const m of members) {
      const items = m.waste?.lootItems;
      if (items && items.length > 0) {
        for (const item of items) {
          const k = `${item.kind}:${item.id || item.name}`;
          const prev = lootMap.get(k);
          const qty = Math.max(1, item.count || 1);
          if (prev) prev.count = (prev.count || 1) + qty;
          else lootMap.set(k, { ...item, count: qty });
        }
      } else if (m.waste?.gear?.length) {
        for (const gName of m.waste.gear) {
          const k = `legacy:${gName}`;
          const prev = lootMap.get(k);
          if (prev) prev.count = (prev.count || 1) + 1;
          else lootMap.set(k, { kind: 'weapon', id: '', name: gName, count: 1 });
        }
      }
    }
    const lootItems = Array.from(lootMap.values());

    const returning = members.every((m) => Boolean(m.waste?.returning));
    const returnTime = Math.max(0, ...members.map((m) => m.waste?.returnTime || 0));
    const name = leader.waste?.squadName || (members.length === 1 ? `${leader.name} · 独立探险` : `${leader.name}小队`);
    const zone = leader.waste?.squadZone || (dist >= 4 ? '深层废墟' : dist >= 1.5 ? '工业旧城区' : '避难所外围');

    const rawTimeline: WasteTimelineRecord[] = [];
    const seenTimeline = new Set<string>();
    const hasStructuredTimeline = members.some((m) => (m.waste?.timeline?.length || 0) > 0);
    if (hasStructuredTimeline) {
      for (const m of members) {
        for (const entry of m.waste?.timeline || []) {
          const text = members.length > 1 && entry.actor && !entry.text.startsWith('[') && !entry.text.includes(entry.actor)
            ? `[${entry.actor}] ${entry.text}`
            : entry.text;
          const dedupeKey = `${Math.round(entry.t || 0)}|${text}`;
          if (!seenTimeline.has(dedupeKey)) {
            seenTimeline.add(dedupeKey);
            rawTimeline.push({ ...entry, text });
          }
        }
      }
      rawTimeline.sort((a, b) => (a.t || 0) - (b.t || 0));
    } else {
      const legacyChrono: WasteTimelineRecord[] = [];
      for (const m of members) {
        const reversed = [...(m.waste?.logs || [])].reverse();
        reversed.forEach((l, idx) => {
          const text = members.length > 1 && !l.startsWith('[') ? `[${m.name}] ${l}` : l;
          if (!seenTimeline.has(text)) {
            seenTimeline.add(text);
            legacyChrono.push({ t: idx, dist, actor: m.name, text });
          }
        });
      }
      rawTimeline.push(...legacyChrono);
    }

    const logs = members
      .flatMap((m) => (m.waste?.logs || []).slice(0, 12).map((l) => (members.length > 1 && !l.startsWith('[') ? `[${m.name}] ${l}` : l)))
      .slice(0, 36);

    squads.push({
      key,
      name,
      zone,
      members,
      leader,
      dist,
      time,
      caps,
      stim,
      radaway,
      scrapMetal,
      recycledPlastic,
      carryStim,
      carryRad,
      gear,
      lootItems,
      returning,
      returnTime,
      logs,
      timeline: rawTimeline.slice(-48),
    });
  }
  return squads;
}

export function formatClockDuration(totalSec: number): string {
  const sec = Math.max(0, Math.round(totalSec || 0));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export interface ExpeditionProgressInfo {
  progressPct: number;
  distKm: number;
  targetKm: number;
  elapsedSec: number;
  elapsedLabel: string;
  remainingSec: number;
  remainingLabel: string;
  nextEventSec: number;
  phaseLabel: '探索中' | '返程中' | '深层待命';
}

export function computeExpeditionProgress(opts: {
  dist: number;
  time: number;
  returning: boolean;
  returnTime: number;
  avgAgility: number;
  eventTimer?: number;
  targetKm?: number;
}): ExpeditionProgressInfo {
  const targetKm = Math.max(1, opts.targetKm ?? 6);
  const distKm = Math.max(0, opts.dist || 0);
  const elapsedSec = Math.max(0, Math.round(opts.time || 0));
  const elapsedLabel = formatClockDuration(elapsedSec);
  const progressPct = Math.max(4, Math.min(100, (distKm / targetKm) * 100));
  const speedKmPerSec = 0.04 + Math.max(1, opts.avgAgility || 1) * 0.004;
  const nextEventSec = Math.max(0, Math.ceil(opts.eventTimer || 0));

  if (opts.returning) {
    const remainingSec = Math.max(0, Math.ceil(opts.returnTime || 0));
    return {
      progressPct,
      distKm,
      targetKm,
      elapsedSec,
      elapsedLabel,
      remainingSec,
      remainingLabel: `返程剩余 ${formatClockDuration(remainingSec)}`,
      nextEventSec: 0,
      phaseLabel: '返程中',
    };
  }

  const remKm = Math.max(0, targetKm - distKm);
  if (remKm <= 0.01) {
    return {
      progressPct: 100,
      distKm,
      targetKm,
      elapsedSec,
      elapsedLabel,
      remainingSec: 0,
      remainingLabel: '已达 6.0 km 深层 · 可随时召回',
      nextEventSec,
      phaseLabel: '深层待命',
    };
  }

  const remainingSec = Math.ceil(remKm / speedKmPerSec);
  return {
    progressPct,
    distKm,
    targetKm,
    elapsedSec,
    elapsedLabel,
    remainingSec,
    remainingLabel: `预计剩余 ${formatClockDuration(remainingSec)}`,
    nextEventSec,
    phaseLabel: '探索中',
  };
}

export interface ClassifiedWasteLog {
  kind: 'start' | 'combat' | 'loot' | 'choice' | 'supply' | 'hazard' | 'recall' | 'info';
  badge: string;
  text: string;
}

export function classifyWasteLogEntry(
  rawText: string,
  explicitKind?: WasteTimelineRecord['kind'],
): ClassifiedWasteLog {
  const clean = String(rawText || '').trim();
  const text = clean.replace(/^\[(\d+(?:\.\d+)?km)\]\s*/i, '');

  if (explicitKind === 'start' || clean.includes('开赴') || clean.includes('踏入废土') || clean.includes('执行战术外勤')) {
    return { kind: 'start', badge: '出发', text };
  }
  if (explicitKind === 'recall' || clean.includes('召回')) {
    return { kind: 'recall', badge: '返程', text };
  }
  if (explicitKind === 'choice' || clean.includes('[抉择]') || clean.includes('等待指令') || clean.includes('突围') || clean.includes('绕行') || clean.includes('破门') || clean.includes('诊所救援')) {
    return { kind: 'choice', badge: '抉择', text };
  }
  if (explicitKind === 'supply' || clean.includes('[现场补给]') || clean.includes('自动注射') || clean.includes('自动清除辐射')) {
    return { kind: 'supply', badge: '补给', text };
  }
  if (explicitKind === 'combat' || clean.includes('击退') || clean.includes('端掉') || clean.includes('掠夺者') || clean.includes('尸鬼')) {
    return { kind: 'combat', badge: '战斗', text };
  }
  if (explicitKind === 'hazard' || clean.includes('辐射风暴') || clean.includes('误入')) {
    return { kind: 'hazard', badge: '险情', text };
  }
  if (explicitKind === 'loot' || clean.includes('战利品') || clean.includes('神秘商人') || clean.includes('罐头') || clean.includes('治疗针')) {
    return { kind: 'loot', badge: '收获', text };
  }
  return { kind: explicitKind || 'info', badge: '探索', text };
}

export type WastelandZoneId = 'outskirts' | 'industrial' | 'ruins';

export interface WastelandZoneDef {
  id: WastelandZoneId;
  name: string;
  shortName: string;
  riskLabel: '安全' | '中危' | '高危';
  riskTone: 'safe' | 'fair' | 'risky';
  recAtk: number;
  recEndurance: number;
  capsMult: number;
  dmgMult: number;
  radMult: number;
  gearChanceMult: number;
  scrapBonus: number;
  lootLabel: string;
}

export const WASTELAND_ZONES: WastelandZoneDef[] = [
  {
    id: 'outskirts',
    name: '避难所外围',
    shortName: '外围',
    riskLabel: '安全',
    riskTone: 'safe',
    recAtk: 25,
    recEndurance: 3,
    capsMult: 1.0,
    dmgMult: 0.8,
    radMult: 0.75,
    gearChanceMult: 1.0,
    scrapBonus: 0,
    lootLabel: '瓶盖×1.0 · 基础补给',
  },
  {
    id: 'industrial',
    name: '工业旧城区',
    shortName: '旧城',
    riskLabel: '中危',
    riskTone: 'fair',
    recAtk: 65,
    recEndurance: 4,
    capsMult: 1.45,
    dmgMult: 1.15,
    radMult: 1.1,
    gearChanceMult: 1.45,
    scrapBonus: 0.2,
    lootLabel: '瓶盖×1.45 · 废料/装备↑',
  },
  {
    id: 'ruins',
    name: '深层核废墟',
    shortName: '核墟',
    riskLabel: '高危',
    riskTone: 'risky',
    recAtk: 110,
    recEndurance: 5,
    capsMult: 2.1,
    dmgMult: 1.6,
    radMult: 1.5,
    gearChanceMult: 2.0,
    scrapBonus: 0.35,
    lootLabel: '瓶盖×2.1 · 稀有掉落↑↑',
  },
];

export function getWastelandZone(zoneId?: string | null): WastelandZoneDef {
  return WASTELAND_ZONES.find((z) => z.id === zoneId) || WASTELAND_ZONES[0];
}

export function evaluateSquadZoneReadiness(
  stats: Pick<SquadStats, 'count' | 'totalAtk' | 'avgEndurance'>,
  zone: WastelandZoneDef,
): { tone: 'safe' | 'fair' | 'risky'; label: string } {
  if (stats.count === 0) {
    return { tone: zone.riskTone, label: `推荐 攻${zone.recAtk}+ / E${zone.recEndurance}+` };
  }
  const atkRatio = stats.totalAtk / Math.max(1, zone.recAtk);
  const eRatio = stats.avgEndurance / Math.max(1, zone.recEndurance);
  const score = atkRatio * 0.65 + eRatio * 0.35;
  if (score >= 1.05) return { tone: 'safe', label: '战力充沛 · 稳健' };
  if (score >= 0.78) return { tone: 'fair', label: '势均力敌 · 建议带药' };
  return { tone: 'risky', label: '战力偏弱 · 高风险' };
}

export type DwellerListFilter = 'all' | 'vault' | 'door' | 'wasteland' | 'injured';
export type DwellerListSort = 'default' | 'level' | 'power' | 'hp';

export interface DwellerListItemLite {
  id: number;
  status: string;
  level: number;
  hp: number;
  maxHp: number;
  rad?: number;
  missedMeals?: number;
  power?: number;
}

export function filterAndSortDwellers<T extends DwellerListItemLite>(
  dwellers: T[],
  filter: DwellerListFilter,
  sort: DwellerListSort,
): T[] {
  const filtered = dwellers.filter((d) => {
    if (filter === 'vault') return d.status === 'vault';
    if (filter === 'door') return d.status === 'door';
    if (filter === 'wasteland') return d.status === 'wasteland';
    if (filter === 'injured') {
      return d.status === 'vault' && (d.hp < Math.max(1, d.maxHp) * 0.95 || (d.rad || 0) > 5 || (d.missedMeals || 0) >= 2);
    }
    return true;
  });

  if (sort === 'default') return filtered;
  return [...filtered].sort((a, b) => {
    if (sort === 'level') return (b.level || 1) - (a.level || 1) || (b.power || 0) - (a.power || 0);
    if (sort === 'power') return (b.power || 0) - (a.power || 0) || (b.level || 1) - (a.level || 1);
    const hpA = a.hp / Math.max(1, a.maxHp || 1);
    const hpB = b.hp / Math.max(1, b.maxHp || 1);
    return hpA - hpB;
  });
}

export interface FormationBonus {
  label: string;
  tone: 'muted' | 'fair' | 'ok';
  dmgMult: number;
  radMult: number;
  capsMult: number;
  dmgReducePct: number;
  capsBonusPct: number;
  radReducePct: number;
  summary: string;
}

export function computeFormationBonus(meleeCount: number, rangedCount: number): FormationBonus {
  const m = Math.max(0, Math.floor(meleeCount || 0));
  const r = Math.max(0, Math.floor(rangedCount || 0));
  if (m + r === 0) {
    return {
      label: '未编成阵型',
      tone: 'muted',
      dmgMult: 1,
      radMult: 1,
      capsMult: 1,
      dmgReducePct: 0,
      capsBonusPct: 0,
      radReducePct: 0,
      summary: '前排减伤 · 后排增效 · 混编防辐',
    };
  }
  const dmgReduce = Math.min(0.28, m * 0.08);
  const capsBonus = Math.min(0.32, r * 0.09);
  const balanced = m >= 1 && r >= 1;
  const radReduce = balanced ? 0.15 : 0;

  let label = '纯近战突击';
  let tone: 'fair' | 'ok' = 'fair';
  if (balanced) {
    label = '攻守协同阵';
    tone = 'ok';
  } else if (r > 0 && m === 0) {
    label = '纯远程火力';
  }

  const parts: string[] = [];
  if (dmgReduce > 0) parts.push(`受击-${Math.round(dmgReduce * 100)}%`);
  if (capsBonus > 0) parts.push(`收益+${Math.round(capsBonus * 100)}%`);
  if (radReduce > 0) parts.push(`辐射-${Math.round(radReduce * 100)}%`);

  return {
    label,
    tone,
    dmgMult: Math.round((1 - dmgReduce) * 100) / 100,
    radMult: Math.round((1 - radReduce) * 100) / 100,
    capsMult: Math.round((1 + capsBonus) * 100) / 100,
    dmgReducePct: Math.round(dmgReduce * 100),
    capsBonusPct: Math.round(capsBonus * 100),
    radReducePct: Math.round(radReduce * 100),
    summary: parts.join(' · '),
  };
}

export interface SmartAssignCandidate {
  id: number;
  name: string;
  status: string;
  roomId: number | null;
  roomType?: string | null;
  roomPriority?: number;
  isSoleWorkerInRoom?: boolean;
  detained?: boolean;
  downed?: boolean;
  hp: number;
  maxHp: number;
  statValue: number;
}

export interface SmartAssignResult {
  picked: SmartAssignCandidate[];
  needed: number;
  summary: string;
}

export function pickSmartAssignDwellers(
  candidates: SmartAssignCandidate[],
  targetRoomId: number,
  currentWorkerCount: number,
  maxWorkers: number,
  statLabel?: string | null,
): SmartAssignResult {
  const needed = Math.max(0, maxWorkers - currentWorkerCount);
  if (needed <= 0) {
    return { picked: [], needed: 0, summary: '编制已满' };
  }

  const eligible = candidates.filter(
    (c) =>
      c.status === 'vault' &&
      !c.detained &&
      !c.downed &&
      c.hp > 0 &&
      c.roomId !== targetRoomId,
  );

  if (eligible.length === 0) {
    return { picked: [], needed, summary: '无空闲居民' };
  }

  const scored = [...eligible].sort((a, b) => {
    const score = (c: SmartAssignCandidate) => {
      const isIdleOrQuarters = !c.roomId || c.roomType === 'quarters' || c.roomType === 'bathhouse' || c.roomType === 'elevator';
      const healthBonus = c.hp / Math.max(1, c.maxHp) >= 0.8 ? 4 : -4;
      const pullPenalty = c.isSoleWorkerInRoom && (c.roomPriority ?? 2) <= 1 ? -14 : 0;
      return (c.statValue || 0) * 10 + (isIdleOrQuarters ? 16 : 0) + healthBonus + pullPenalty;
    };
    return score(b) - score(a);
  });

  const picked = scored.slice(0, needed);
  const tag = statLabel || '综合';
  const summary = picked.map((p) => `${p.name}(${tag}${p.statValue})`).join('、');
  return { picked, needed, summary };
}

export interface WastelandChoiceOption {
  id: 'a' | 'b';
  label: string;
  tag: string;
  tone: 'warn' | 'safe';
  capsRange: [number, number];
  dmgRange: [number, number];
  radRange: [number, number];
  stimChance?: number;
  radawayChance?: number;
  gearChance?: number;
  resultText: string;
}

export interface WastelandChoiceDef {
  id: string;
  title: string;
  desc: string;
  options: [WastelandChoiceOption, WastelandChoiceOption];
}

export const WASTELAND_CHOICES: WastelandChoiceDef[] = [
  {
    id: 'raider_checkpoint',
    title: '掠夺者哨卡',
    desc: '前方废弃路口有掠夺者小队设卡盘查，后方隐约可见物资箱。',
    options: [
      {
        id: 'a',
        label: '强行突围夺取',
        tag: '高收益 · 高风险',
        tone: 'warn',
        capsRange: [45, 85],
        dmgRange: [12, 24],
        radRange: [2, 5],
        stimChance: 0.35,
        gearChance: 0.45,
        resultText: '小队火力压制突破哨卡',
      },
      {
        id: 'b',
        label: '隐蔽绕行撤离',
        tag: '稳健 · 低损伤',
        tone: 'safe',
        capsRange: [12, 26],
        dmgRange: [0, 5],
        radRange: [2, 4],
        resultText: '小队悄然绕开哨卡并顺走散落补给',
      },
    ],
  },
  {
    id: 'abandoned_cache',
    title: '封闭补给库',
    desc: '一扇锈蚀防爆门仍锁着，辐射读数偏高，门缝内透出微弱电源灯。',
    options: [
      {
        id: 'a',
        label: '破门深度搜刮',
        tag: '重磅物资 · 辐射↑',
        tone: 'warn',
        capsRange: [50, 95],
        dmgRange: [4, 10],
        radRange: [8, 16],
        stimChance: 0.45,
        radawayChance: 0.4,
        gearChance: 0.5,
        resultText: '破门深入封存补给库带出战前物资',
      },
      {
        id: 'b',
        label: '拆解外围零件',
        tag: '安全 · 基础收益',
        tone: 'safe',
        capsRange: [18, 34],
        dmgRange: [0, 2],
        radRange: [1, 4],
        radawayChance: 0.25,
        resultText: '仅拆解门外设备规避了辐射核心区',
      },
    ],
  },
  {
    id: 'distress_beacon',
    title: '废土求救信标',
    desc: '短波频道传来断续求救声，定位指向一处塌陷的战前诊所。',
    options: [
      {
        id: 'a',
        label: '进入诊所救援',
        tag: '医疗补给 · 风险中',
        tone: 'warn',
        capsRange: [35, 70],
        dmgRange: [6, 15],
        radRange: [4, 9],
        stimChance: 0.75,
        radawayChance: 0.55,
        gearChance: 0.35,
        resultText: '救助受困行商并获赠医疗箱',
      },
      {
        id: 'b',
        label: '仅回收信标电池',
        tag: '无伤 · 稳妥',
        tone: 'safe',
        capsRange: [20, 38],
        dmgRange: [0, 0],
        radRange: [1, 3],
        resultText: '快速拆走信标电源后撤离',
      },
    ],
  },
];

export function rollWastelandChoice(rng: () => number = Math.random): WastelandChoiceDef {
  const idx = Math.floor(Math.max(0, Math.min(0.9999, rng())) * WASTELAND_CHOICES.length);
  return WASTELAND_CHOICES[idx];
}

export interface ChoiceResolution {
  caps: number;
  dmg: number;
  rad: number;
  stim: number;
  radaway: number;
  dropGear: boolean;
  label: string;
  resultText: string;
  tone: 'warn' | 'safe';
}

export function resolveWastelandChoice(
  choice: WastelandChoiceDef,
  optionId: 'a' | 'b',
  ctx: {
    zone: WastelandZoneDef;
    formation: FormationBonus;
    squadAtk: number;
    avgEndurance: number;
    rng?: () => number;
  },
): ChoiceResolution {
  const rng = ctx.rng || Math.random;
  const opt = choice.options.find((o) => o.id === optionId) || choice.options[1];
  const lerpInt = (min: number, max: number) => Math.round(min + rng() * (max - min));

  const atkFactor = Math.max(0.65, Math.min(1.25, 1.15 - ctx.squadAtk / 260));
  const endFactor = Math.max(0.45, Math.min(1.1, 1.12 - ctx.avgEndurance * 0.06));

  const caps = Math.max(0, Math.round(lerpInt(opt.capsRange[0], opt.capsRange[1]) * ctx.zone.capsMult * ctx.formation.capsMult));
  const rawDmg = lerpInt(opt.dmgRange[0], opt.dmgRange[1]);
  const dmg = rawDmg > 0 ? Math.max(0, Math.round(rawDmg * ctx.zone.dmgMult * ctx.formation.dmgMult * atkFactor)) : 0;
  const rad = Math.max(0, Math.round(lerpInt(opt.radRange[0], opt.radRange[1]) * ctx.zone.radMult * ctx.formation.radMult * endFactor));
  const stim = opt.stimChance && rng() < opt.stimChance ? 1 : 0;
  const radaway = opt.radawayChance && rng() < opt.radawayChance ? 1 : 0;
  const dropGear = Boolean(opt.gearChance && rng() < Math.min(0.95, opt.gearChance * ctx.zone.gearChanceMult));

  return {
    caps,
    dmg,
    rad,
    stim,
    radaway,
    dropGear,
    label: opt.label,
    resultText: opt.resultText,
    tone: opt.tone,
  };
}
