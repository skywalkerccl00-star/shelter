import {
  DINER_EFFICIENCY_BY_LEVEL,
  DW_CONSUMPTION,
  EXPANSION_CONFIG,
  HARDCORE_LEVEL_PROD_MULT,
  HARDCORE_ROOM_ENERGY,
  HARDCORE_ROOM_WATER_IND,
  HARDCORE_WIDTH_DRAIN_MULT,
  HARDCORE_WIDTH_PROD_MULT,
  OFFLINE_MAX_SEC,
  OFFLINE_MIN_SEC,
  OFFLINE_SAFETY_FLOOR_RATIO,
  OTHERS,
  OUTFITS,
  PETS,
  PHASE3_CONFIG,
  POWER_RECOVER_RATIO,
  POWER_SHED_THRESHOLDS,
  RADIO_GACHA_CONFIG,
  ROOM_TYPES,
  STRATA_POWER_MULT,
  WASTE_EVENTS,
  WASTELAND_OUTPOSTS,
  WEAPON_AMMO_KIND,
  WEAPONS,
  getStrataForRow,
  type PowerPriority,
} from './config';
import {
  HOUR_DURATION_SEC,
  createDefaultSchedules,
  ensureSchedules,
  getActivityAtHour,
  getDwellerSchedule,
  resolveTargetRoomForActivity,
} from './schedule';
import { defaultRng, type Rng } from './rng';
import type {
  DamageType,
  DwellerState,
  GameState,
  IncidentType,
  InventoryMaterials,
  OfflineReport,
  OutpostConfig,
  RadioGachaOutcome,
  RadioGachaState,
  RoomState,
  SpecialKey,
  WeaponRangeType,
  WorkshopRecipeConfig,
} from '../types/game';

export const getWeapon = (id: string) => WEAPONS.find(w => w.id === id) ?? WEAPONS[2];
export const getOutfit = (id: string) => OUTFITS.find(o => o.id === id) ?? OUTFITS[0];
export const getPet = (id: string) => PETS.find(p => p.id === id) ?? PETS[0];
export const getOther = (id: string) => OTHERS.find(o => o.id === id) ?? OTHERS[0];

export function effStat(d: DwellerState, stat: SpecialKey | null): number {
  if (!stat) return 1;
  const outfit = getOutfit(d.outfit);
  return Math.max(1, (d.special[stat] ?? 1) + (outfit.bonus[stat] ?? 0));
}

const EXTRA_WEAPON_COMBAT_META: Record<string, { rangeType: WeaponRangeType; baseAtkSpeed: number }> = {
  dark_seele_claw: { rangeType: '近战', baseAtkSpeed: 1.25 },
  logic_reason: { rangeType: '远程', baseAtkSpeed: 1.40 },
};

export function getCombatStats(d: DwellerState) {
  const w = getWeapon(d.weapon);
  const o = getOutfit(d.outfit);
  const p = getPet(d.pet);
  const ot = getOther(d.other);
  const atk = Math.round(effStat(d, 'S') * 2.4 + (d.level - 1) * 2 + w.dmg + (p.dmg || 0) + (ot.dmg || 0));
  const atkType: DamageType = w.atkType || '物理';
  const pdef = Math.round(effStat(d, 'E') * 2.2 + (d.level - 1) * 1.5 + (o.pdef || 0));
  const mdef = Math.round(effStat(d, 'I') * 2 + (d.level - 1) * 1.5 + (o.mdef || 0));
  const critRate = Math.min(75, Math.round(5 + effStat(d, 'L') * 3 + (w.crit || 0)));
  const critDmg = Math.round(150 + effStat(d, 'A') * 5 + effStat(d, 'L') * 3 + (w.cdmg || 0));
  const extraMeta = EXTRA_WEAPON_COMBAT_META[d.weapon];
  const rangeType: WeaponRangeType = w.rangeType ?? extraMeta?.rangeType ?? '远程';
  const baseAtkSpeed = w.baseAtkSpeed ?? extraMeta?.baseAtkSpeed ?? 1.0;
  const agility = effStat(d, 'A');
  const atkSpeed = Math.round(baseAtkSpeed * (1 + Math.min(0.45, Math.max(0, agility - 1) * 0.035)) * 100) / 100;
  return { atk, atkType, pdef, mdef, critRate, critDmg, rangeType, atkSpeed };
}

export function getTypeCounterMult(atkType: DamageType | string, incidentType: IncidentType | string): number {
  if (incidentType === 'raider') {
    if (atkType === '量子') return 1.35;
    if (atkType === '能量') return 1.25;
    return 1.0;
  }
  if (incidentType === 'roach') {
    if (atkType === '量子') return 1.25;
    if (atkType === '物理') return 1.2;
    return 1.05;
  }
  // fire
  if (atkType === '量子') return 1.3;
  if (atkType === '能量') return 1.15;
  return 0.9;
}

/** Hysteresis prevents rapid power-online oscillation near 0 */
export function updatePowerOnline(prevOnline: boolean, currentPower: number, maxPower: number): boolean {
  const recoverThreshold = Math.max(8, maxPower * POWER_RECOVER_RATIO);
  if (prevOnline) return currentPower > 0.5;
  return currentPower >= recoverThreshold;
}

export function getRoomStrataPowerMult(row: number): number {
  return STRATA_POWER_MULT[getStrataForRow(row || 1).zone];
}

export function getRoomPriority(type: string): PowerPriority {
  return HARDCORE_ROOM_ENERGY[type]?.priority ?? 2;
}

export function isRoomPowered(room: RoomState, shedLevel: 0 | 1 | 2 | 3): boolean {
  if (room.manualOff) return false;
  if (room.type === 'power') return true; // Power plants support cold-start
  return getRoomPriority(room.type) <= (3 - shedLevel);
}

/**
 * Tiered power load shedding with hysteresis:
 *   0: >15% normal (P0–P3 on)
 *   1: 5%–15% shed P3 (recover >20%)
 *   2: 0.5%–5% shed P2+P3 (recover >12%)
 *   3: <=0.5% blackout, shed P1+P2+P3 (recover >= max(8, maxPower * 8%))
 */
export function resolvePowerLoadShedding(
  prevLevel: 0 | 1 | 2 | 3,
  currentPower: number,
  maxPower: number,
): 0 | 1 | 2 | 3 {
  if (!Number.isFinite(maxPower) || maxPower <= 0) return 3;
  const ratio = currentPower / maxPower;
  const p1Recover = Math.max(8, maxPower * POWER_SHED_THRESHOLDS.p1On);
  if (currentPower <= 0.5 || ratio <= POWER_SHED_THRESHOLDS.p1Off) return 3;
  if (prevLevel >= 3) {
    if (currentPower < p1Recover) return 3;
    if (ratio < POWER_SHED_THRESHOLDS.p2On) return 2;
    if (ratio < POWER_SHED_THRESHOLDS.p3On) return 1;
    return 0;
  }
  if (prevLevel === 2) {
    if (ratio < POWER_SHED_THRESHOLDS.p2On) return 2;
    if (ratio < POWER_SHED_THRESHOLDS.p3On) return 1;
    return 0;
  }
  if (prevLevel === 1) {
    if (ratio <= POWER_SHED_THRESHOLDS.p2Off) return 2;
    if (ratio < POWER_SHED_THRESHOLDS.p3On) return 1;
    return 0;
  }
  if (ratio <= POWER_SHED_THRESHOLDS.p2Off) return 2;
  if (ratio <= POWER_SHED_THRESHOLDS.p3Off) return 1;
  return 0;
}

export function getRoomPowerDrainPerHour(
  room: RoomState,
  activeWorkerCount: number,
  opts?: { waterFull?: boolean },
): number {
  if (room.manualOff) return 0;
  const cfg = HARDCORE_ROOM_ENERGY[room.type];
  if (!cfg) return 0;
  const lvIdx = Math.max(0, Math.min(2, (room.level || 1) - 1));
  const widthMult = HARDCORE_WIDTH_DRAIN_MULT[room.width] ?? room.width;
  const stateMult = room.incident ? 1.25 : (activeWorkerCount > 0 ? 1.0 : cfg.standbyMult);
  const strataMult = getRoomStrataPowerMult(room.row || 1);
  let total = cfg.perCell[lvIdx] * widthMult * stateMult * strataMult;
  if (room.type === 'water' && opts?.waterFull) total *= 0.5;
  if (room.type === 'prison' && room.mode === 'lockdown') total *= EXPANSION_CONFIG.prisonLockdownPowerMult;
  if (room.type === 'workshop' && room.mode === 'overdrive') total *= PHASE3_CONFIG.workshopOverdrivePowerMult;
  if (room.type === 'mining' && room.mode === 'overheat') total *= PHASE3_CONFIG.miningOverheatPowerMult;
  return total;
}

export function getRoomWaterDrainPerHour(
  room: RoomState,
  activeWorkerCount: number,
  hasPower: boolean,
): number {
  if (room.manualOff || !hasPower || activeWorkerCount <= 0) return 0;
  const perCell = HARDCORE_ROOM_WATER_IND[room.type] ?? 0;
  if (perCell <= 0) return 0;
  const widthMult = HARDCORE_WIDTH_DRAIN_MULT[room.width] ?? room.width;
  return perCell * widthMult;
}

export function getMaxDinerLevel(rooms: RoomState[]): number {
  let maxLv = 1;
  for (const r of rooms) {
    if (r.type === 'diner' && (r.level || 1) > maxLv) maxLv = r.level || 1;
  }
  return Math.max(1, Math.min(3, Math.round(maxLv)));
}

export function getDwellerActivityMealClass(
  dweller: DwellerState,
  currentRoom: RoomState | null | undefined,
): 'heavy' | 'light' | 'standard' {
  if (dweller.downed || currentRoom?.type === 'quarters') return 'light';
  if ((dweller.recentWasteReturnTimer || 0) > 0 || currentRoom?.type === 'power' || currentRoom?.type === 'gym') {
    return 'heavy';
  }
  return 'standard';
}

export function getDwellerMealFood(
  dweller: DwellerState,
  currentRoom: RoomState | null | undefined,
  dinerLevel: number,
): number {
  const cls = getDwellerActivityMealClass(dweller, currentRoom);
  const actMult = cls === 'heavy' ? DW_CONSUMPTION.heavyMealMult : cls === 'light' ? DW_CONSUMPTION.lightMealMult : 1.0;
  const dinerCfg = DINER_EFFICIENCY_BY_LEVEL[Math.max(1, Math.min(3, Math.round(dinerLevel || 1)))] ?? DINER_EFFICIENCY_BY_LEVEL[1];
  const traitMult = dweller.outfit === 'power' ? DW_CONSUMPTION.powerArmorMealMult : 1.0;
  return DW_CONSUMPTION.mealFoodBase * actMult * dinerCfg.food * traitMult;
}

export function getDwellerMealWater(dinerLevel: number): number {
  const dinerCfg = DINER_EFFICIENCY_BY_LEVEL[Math.max(1, Math.min(3, Math.round(dinerLevel || 1)))] ?? DINER_EFFICIENCY_BY_LEVEL[1];
  return DW_CONSUMPTION.mealWaterBase * dinerCfg.water;
}

export function getDwellerWaterDrainPerHour(
  dweller: DwellerState,
  currentRoom: RoomState | null | undefined,
): number {
  if (dweller.downed || dweller.sleeping || dweller.detained) {
    return DW_CONSUMPTION.baseWaterPerHour * DW_CONSUMPTION.sleepWaterMult;
  }
  let rate: number = DW_CONSUMPTION.baseWaterPerHour;
  if (getDwellerActivityMealClass(dweller, currentRoom) === 'heavy') {
    rate *= DW_CONSUMPTION.heavyWaterMult;
  }
  if ((currentRoom?.row || 1) >= 8) {
    rate *= DW_CONSUMPTION.basaltWaterMult;
  }
  return rate;
}

export function getStorageSpoilageRate(rooms: RoomState[]): number {
  let maxLv = 0;
  for (const r of rooms) {
    if (r.type === 'storage' && (r.level || 1) > maxLv) maxLv = r.level || 1;
  }
  if (maxLv >= 3) return 0;
  if (maxLv === 2) return 0.015;
  return 0.03;
}

export function getDwellerStarvationRateMult(dweller: DwellerState): number {
  const missed = dweller.missedMeals || 0;
  if (missed >= 3) return 0.55;
  if (missed === 2) return 0.80;
  return 1.0;
}

export function getMaxResources(state: GameState) {
  let power = 60, food = 50, water = 50, pop = 4, stim = 6, radaway = 6;
  for (const r of state.rooms) {
    const cfg = ROOM_TYPES[r.type];
    if (!cfg) continue;
    if (r.type === 'power') power += 60 * r.width * (1 + 0.28 * (r.level - 1));
    if (r.type === 'diner') food += 50 * r.width * (1 + 0.28 * (r.level - 1));
    if (r.type === 'water') water += 50 * r.width * (1 + 0.28 * (r.level - 1));
    if (r.type === 'quarters') pop += (cfg.popBonus ?? 4) * r.width * (r.level === 1 ? 1 : r.level === 2 ? 1.5 : 2);
    if (r.type === 'medbay') stim += 4 * r.width;
    if (r.type === 'science') radaway += 4 * r.width;
    if (r.type === 'storage') {
      const bonus = (cfg.capBonus ?? 50) * r.width;
      power += bonus;
      food += bonus;
      water += bonus;
    }
  }
  return {
    power: Math.round(power),
    food: Math.round(food),
    water: Math.round(water),
    pop: Math.round(pop),
    stim: Math.round(stim),
    radaway: Math.round(radaway),
  };
}

export function getRoomYield(room: RoomState, dwellers: DwellerState[]): number {
  const cfg = ROOM_TYPES[room.type];
  if (!cfg || !cfg.baseYield) return 0;
  if (room.type === 'medbay' || room.type === 'science') {
    return Math.max(1, Math.round(room.width * (room.level >= 2 ? 2 : 1)));
  }
  const workers = dwellers.filter(d => d.status === 'vault' && d.roomId === room.id && !d.downed);
  const statSum = workers.reduce((s, d) => s + effStat(d, cfg.stat), 0);
  const widthMult = HARDCORE_WIDTH_PROD_MULT[room.width] ?? (1 + (room.width - 1) * 0.9);
  const lvlMult = HARDCORE_LEVEL_PROD_MULT[room.level] ?? (1 + (room.level - 1) * 0.5);
  return Math.round(cfg.baseYield * widthMult * lvlMult * (1 + statSum * 0.025));
}

export function getRoomProductionRate(
  room: RoomState,
  dwellers: DwellerState[],
  opts?: { routineMult?: number; extraMult?: number },
): number {
  const cfg = ROOM_TYPES[room.type];
  if (!cfg || !cfg.baseTime) return 0;
  // Downed dwellers do not contribute to room production
  const workers = dwellers.filter(d => d.status === 'vault' && d.roomId === room.id && !d.downed);
  if (!workers.length) return 0;
  const statSum = workers.reduce((s, d) => s + effStat(d, cfg.stat), 0);
  const petBonus = workers.reduce((s, d) => s + (getPet(d.pet).prod || 0) + (getOther(d.other).prod || 0), 0);
  const starveAvg = workers.reduce((s, d) => s + getDwellerStarvationRateMult(d), 0) / workers.length;
  const routineMult = opts?.routineMult ?? 1;
  const extraMult = opts?.extraMult ?? 1;
  if (room.type === 'power' || room.type === 'water' || room.type === 'diner') {
    return (0.45 + statSum * 0.035 + (room.level - 1) * 0.12) * routineMult * (1 + petBonus) * starveAvg * extraMult;
  }
  return (0.55 + statSum * 0.14 + (room.level - 1) * 0.2) * routineMult * (1 + petBonus) * starveAvg * extraMult;
}

export function getRoomProdPerHour(
  room: RoomState,
  dwellers: DwellerState[],
  opts?: { routineMult?: number; extraMult?: number },
): number {
  const cfg = ROOM_TYPES[room.type];
  if (!cfg || !cfg.baseTime || !cfg.baseYield) return 0;
  const rate = getRoomProductionRate(room, dwellers, opts);
  if (rate <= 0) return 0;
  const y = getRoomYield(room, dwellers);
  return (y * rate) / (cfg.baseTime / HOUR_DURATION_SEC);
}

export function checkUnlockOutposts(unlockedOutposts: string[], distKm: number): OutpostConfig[] {
  const newly: OutpostConfig[] = [];
  for (const op of WASTELAND_OUTPOSTS) {
    if (distKm >= op.dist && !unlockedOutposts.includes(op.id)) {
      unlockedOutposts.push(op.id);
      newly.push(op);
    }
  }
  return newly;
}

export function rollIncident(
  state: GameState,
  targetRoom: RoomState,
  kind?: IncidentType,
  rng: Rng = defaultRng,
): { type: IncidentType; elite: boolean; maxHp: number; bountyCaps: number } {
  const day = Math.max(1, state.day || 1);
  let t: IncidentType;
  if (kind) {
    t = kind;
  } else {
    const wRaider = Math.min(38, 18 + (day - 1) * 2.5);
    const wFire = 38;
    const wRoach = Math.max(24, 100 - wRaider - wFire);
    const roll = rng.next() * (wRaider + wFire + wRoach);
    t = roll < wRaider ? 'raider' : roll < wRaider + wFire ? 'fire' : 'roach';
  }

  const vaultDs = state.dwellers.filter(d => d.status === 'vault');
  const avgAtk = vaultDs.length
    ? vaultDs.reduce((s, d) => s + getCombatStats(d).atk, 0) / vaultDs.length
    : 8;
  const scaleFactor =
    1 + (day - 1) * 0.08 + Math.max(0, vaultDs.length - 6) * 0.04 + Math.max(0, avgAtk - 10) * 0.018;
  const elite = t === 'raider' && day >= 4 && rng.next() < 0.30;
  const baseHp = t === 'raider' ? 95 * (elite ? 1.55 : 1) : 70 + targetRoom.width * 25 + targetRoom.level * 15;
  const maxHp = Math.round(baseHp * scaleFactor);
  const bountyBase = t === 'raider' ? (elite ? 160 : 85) : 45;
  const bountyCaps = Math.round(bountyBase * (1 + (day - 1) * 0.06));
  return { type: t, elite, maxHp, bountyCaps };
}

export function backfillCodex(state: GameState): void {
  if (!state.codex) {
    state.codex = { weapon: [], outfit: [], pet: [], other: [], room: [], dweller: [], enemy: [] };
  }
  const cdx = state.codex;
  if (!Array.isArray(cdx.weapon)) cdx.weapon = [];
  if (!Array.isArray(cdx.outfit)) cdx.outfit = [];
  if (!Array.isArray(cdx.pet)) cdx.pet = [];
  if (!Array.isArray(cdx.other)) cdx.other = [];
  if (!Array.isArray(cdx.room)) cdx.room = [];
  if (!Array.isArray(cdx.dweller)) cdx.dweller = [];
  if (!Array.isArray(cdx.enemy)) cdx.enemy = [];

  const add = (list: string[], id?: string) => {
    if (!id || id === 'none') return;
    if (!list.includes(id)) list.push(id);
  };

  for (const r of state.rooms || []) add(cdx.room, r.type);
  for (const d of state.dwellers || []) {
    add(cdx.weapon, d.weapon);
    add(cdx.outfit, d.outfit);
    add(cdx.pet, d.pet);
    add(cdx.other, d.other);
    add(cdx.dweller, d.name);
  }
  for (const id of state.invWeapons || []) add(cdx.weapon, id);
  for (const id of state.invOutfits || []) add(cdx.outfit, id);
  for (const id of state.invPets || []) add(cdx.pet, id);
  for (const id of state.invOthers || []) add(cdx.other, id);
}

export function unlockEnemyCodex(state: GameState, enemyId: string): boolean {
  if (!state || !enemyId) return false;
  if (!state.codex) {
    state.codex = { weapon: [], outfit: [], pet: [], other: [], room: [], dweller: [], enemy: [] };
  }
  if (!Array.isArray(state.codex.enemy)) state.codex.enemy = [];
  if (state.codex.enemy.includes(enemyId)) return false;
  state.codex.enemy.push(enemyId);
  return true;
}

/**
 * Pure, safe offline progression (capped at 8 hours).
 * Never triggers raids, starvation, or HP loss.
 */
export function resolveOfflineProgress(
  state: GameState,
  nowMs: number,
  rng: Rng = defaultRng,
): OfflineReport | null {
  if (!state.lastSaveTime) return null;
  const rawElapsed = (nowMs - state.lastSaveTime) / 1000;
  if (!Number.isFinite(rawElapsed) || rawElapsed < OFFLINE_MIN_SEC) return null;
  const elapsed = Math.min(OFFLINE_MAX_SEC, rawElapsed);
  const maxR = getMaxResources(state);
  const maxMat = getMaxMaterials(state);
  const gains = {
    power: 0,
    food: 0,
    water: 0,
    stim: 0,
    radaway: 0,
    caps: 0,
    rawFood: 0,
    ammo9mm: 0,
    ammo556: 0,
    computeUnit: 0,
    scrapMetal: 0,
    recycledPlastic: 0,
    btc: 0,
  };
  const wasteSummary = { distanceKm: 0, events: 0, caps: 0, returned: [] as string[], gearDrops: [] as string[] };

  if (!Array.isArray(state.unlockedOutposts)) state.unlockedOutposts = [];

  const drainPaused = state.pauseDrain !== false;
  const elapsedHours = elapsed / HOUR_DURATION_SEC;

  if (drainPaused) {
    for (const r of state.rooms) {
      const cfg = ROOM_TYPES[r.type];
      if (!cfg || !cfg.produces || !cfg.baseTime) continue;
      const rate = getRoomProductionRate(r, state.dwellers);
      if (rate <= 0) continue;
      const yieldPerCycle = getRoomYield(r, state.dwellers);
      const totalProgress = (r.progress || 0) + rate * elapsed;
      const cycles = Math.floor(totalProgress / cfg.baseTime);
      r.progress = Math.min(cfg.baseTime, totalProgress - cycles * cfg.baseTime);
      const isStream = r.type === 'power' || r.type === 'water' || r.type === 'diner';
      if (isStream) r.ready = false;
      if (cycles <= 0) {
        if (!isStream && r.progress >= cfg.baseTime) r.ready = true;
        continue;
      }
      const produced = cycles * yieldPerCycle;
      const key = cfg.produces;
      const prev = Number(state[key] || 0);
      const next = Math.min(maxR[key], prev + produced);
      state[key] = next;
      gains[key] += Math.round(next - prev);
      if (!isStream && r.progress >= cfg.baseTime) r.ready = true;
    }
  } else {
    // Active hardcore drain: net hourly surplus fills up to maxR, deficit stops at 15% safety floor (zero offline damage)
    const schedules = ensureSchedules(state.schedules ?? createDefaultSchedules());
    const getWorkFrac = (d: DwellerState) => {
      const s = schedules.find(x => x.id === d.scheduleId) ?? schedules[0];
      const workHours = s ? s.blocks.filter(b => b === 'work').length : 11;
      return Math.max(0.1, workHours / 24);
    };
    const getSleepFrac = (d: DwellerState) => {
      const s = schedules.find(x => x.id === d.scheduleId) ?? schedules[0];
      const sleepHours = s ? s.blocks.filter(b => b === 'sleep').length : 8;
      return sleepHours / 24;
    };

    const prodPerHour = { power: 0, food: 0, water: 0 };
    const drainPerHour = { power: 0, food: 0, water: 0 };
    const dinerLv = getMaxDinerLevel(state.rooms);

    for (const r of state.rooms) {
      const cfg = ROOM_TYPES[r.type];
      if (!cfg) continue;
      const workers = state.dwellers.filter(d => d.status === 'vault' && (d.homeRoomId ?? d.roomId) === r.id && !d.downed);
      const avgWorkFrac = workers.length
        ? workers.reduce((s, d) => s + getWorkFrac(d), 0) / workers.length
        : 0;
      if (r.type === 'power' || r.type === 'water' || r.type === 'diner') {
        r.ready = false;
        const p = getRoomProdPerHour(r, state.dwellers);
        if (cfg.produces === 'power' || cfg.produces === 'food' || cfg.produces === 'water') {
          prodPerHour[cfg.produces] += p * avgWorkFrac;
        }
      } else if (cfg.produces && cfg.baseTime) {
        const rate = getRoomProductionRate(r, state.dwellers);
        if (rate > 0) {
          const yieldPerCycle = getRoomYield(r, state.dwellers);
          const totalProgress = (r.progress || 0) + rate * elapsed;
          const cycles = Math.floor(totalProgress / cfg.baseTime);
          r.progress = Math.min(cfg.baseTime, totalProgress - cycles * cfg.baseTime);
          if (cycles > 0) {
            const key = cfg.produces;
            const prev = Number(state[key] || 0);
            const next = Math.min(maxR[key], prev + cycles * yieldPerCycle);
            state[key] = next;
            gains[key] += Math.round(next - prev);
          }
          if (r.progress >= cfg.baseTime) r.ready = true;
        }
      }
      if (!r.manualOff) {
        const activeP = getRoomPowerDrainPerHour(r, 1);
        const standbyP = getRoomPowerDrainPerHour(r, 0);
        drainPerHour.power += activeP * avgWorkFrac + standbyP * (1 - avgWorkFrac);
        drainPerHour.water += getRoomWaterDrainPerHour(r, workers.length, true) * avgWorkFrac;
      }
    }

    const mealWater = getDwellerMealWater(dinerLv);
    for (const d of state.dwellers) {
      if (d.status !== 'vault') continue;
      const home = state.rooms.find(r => r.id === (d.homeRoomId ?? d.roomId)) ?? null;
      const mealFood = getDwellerMealFood(d, home, dinerLv);
      drainPerHour.food += (mealFood * 2) / 24;
      const sleepFrac = getSleepFrac(d);
      const awakeW = getDwellerWaterDrainPerHour({ ...d, sleeping: false }, home);
      const sleepW = getDwellerWaterDrainPerHour({ ...d, sleeping: true }, home);
      drainPerHour.water += awakeW * (1 - sleepFrac) + sleepW * sleepFrac + (mealWater * 2) / 24;
    }

    for (const key of ['power', 'food', 'water'] as const) {
      const prev = Number(state[key] || 0);
      const net = prodPerHour[key] - drainPerHour[key];
      const floor = maxR[key] * OFFLINE_SAFETY_FLOOR_RATIO;
      let next = prev;
      if (net >= 0) {
        next = Math.min(maxR[key], prev + net * elapsedHours);
      } else {
        const target = Math.max(floor, prev + net * elapsedHours);
        next = Math.min(prev, target);
      }
      state[key] = next;
      gains[key] = Math.round(next - prev);
    }
  }

  for (const d of state.dwellers) {
    if (d.status !== 'wasteland' || !d.waste) continue;
    if (d.waste.returning) {
      d.waste.returnTime = (d.waste.returnTime ?? 0) - elapsed;
      if (d.waste.returnTime <= 0) {
        const c = d.waste.caps || 0;
        const st = d.waste.stim || 0;
        const ra = d.waste.radaway || 0;
        state.caps += c;
        gains.caps += c;
        const prevSt = state.stim;
        state.stim = Math.min(maxR.stim, state.stim + st);
        gains.stim += Math.round(state.stim - prevSt);
        const prevRa = state.radaway || 0;
        state.radaway = Math.min(maxR.radaway, prevRa + ra);
        gains.radaway += Math.round(state.radaway - prevRa);
        d.status = 'vault';
        const home = state.rooms.find(r => r.type === 'quarters') || state.rooms.find(r => r.type === 'power');
        d.roomId = home ? home.id : null;
        d.waste = null;
        wasteSummary.returned.push(d.name);
      }
      continue;
    }

    const prevDist = d.waste.dist || 0;
    const distGain = elapsed * (0.04 + effStat(d, 'A') * 0.004);
    d.waste.time = (d.waste.time || 0) + elapsed;
    d.waste.dist = prevDist + distGain;
    wasteSummary.distanceKm += distGain;
    checkUnlockOutposts(state.unlockedOutposts, d.waste.dist);
    d.waste.gear = d.waste.gear || [];
    d.waste.logs = d.waste.logs || [];

    const eventCount = Math.min(24, Math.floor(elapsed / 120));
    for (let i = 0; i < eventCount; i++) {
      const ev = rng.pick(WASTE_EVENTS);
      if (ev.txt.includes('尸鬼')) unlockEnemyCodex(state, 'ghoul');
      const evDist = prevDist + distGain * ((i + 1) / eventCount);
      const c = rng.int(ev.caps[0], ev.caps[1]) + Math.round(evDist * 4);
      d.waste.caps = (d.waste.caps || 0) + c;
      wasteSummary.caps += c;
      if (ev.stim) d.waste.stim = (d.waste.stim || 0) + ev.stim;
      let gotRad = 0;
      if (rng.next() < 0.28) {
        gotRad = 1;
        d.waste.radaway = (d.waste.radaway || 0) + 1;
      }
      let lootTxt = '';
      if (ev.food) {
        const f = rng.int(ev.food[0], ev.food[1]);
        const prevF = Number(state.food || 0);
        state.food = Math.min(maxR.food, prevF + f);
        gains.food += Math.round(state.food - prevF);
        lootTxt += ` +${f}粮`;
      }
      if (ev.water) {
        const wt = rng.int(ev.water[0], ev.water[1]);
        const prevW = Number(state.water || 0);
        state.water = Math.min(maxR.water, prevW + wt);
        gains.water += Math.round(state.water - prevW);
        lootTxt += ` +${wt}水`;
      }
      if (ev.power) {
        const pw = rng.int(ev.power[0], ev.power[1]);
        const prevP = Number(state.power || 0);
        state.power = Math.min(maxR.power, prevP + pw);
        gains.power += Math.round(state.power - prevP);
        lootTxt += ` +${pw}电`;
      }
      let dropTxt = '';
      if (ev.gearChance && rng.next() < ev.gearChance) {
        const rRoll = rng.next();
        if (evDist >= 1.5 && rRoll < 0.22) {
          const pt = rng.pick(PETS.filter(x => x.id !== 'none'));
          state.invPets.push(pt.id);
          d.waste.gear.push(pt.icon + pt.name);
          wasteSummary.gearDrops.push(pt.icon + pt.name);
          dropTxt = ` +${pt.name}`;
        } else if (rRoll < 0.50) {
          const w = rng.pick(WEAPONS.filter(x => x.id !== 'fist' && x.id !== 'ellen_shears' && x.id !== 'seele_scythe'));
          state.invWeapons.push(w.id);
          d.waste.gear.push(w.icon + w.name);
          wasteSummary.gearDrops.push(w.icon + w.name);
          dropTxt = ` +${w.name}`;
        } else if (rRoll < 0.80) {
          const o = rng.pick(OUTFITS.slice(1));
          state.invOutfits.push(o.id);
          d.waste.gear.push(o.icon + o.name);
          wasteSummary.gearDrops.push(o.icon + o.name);
          dropTxt = ` +${o.name}`;
        } else {
          const ot = rng.pick(OTHERS.filter(x => x.id !== 'none'));
          state.invOthers.push(ot.id);
          d.waste.gear.push(ot.icon + ot.name);
          wasteSummary.gearDrops.push(ot.icon + ot.name);
          dropTxt = ` +${ot.name}`;
        }
      }
      d.waste.logs.unshift(`[离线 ${evDist.toFixed(1)}km] ${ev.txt} (+${c}瓶盖${lootTxt}${ev.stim ? ` +${ev.stim}针` : ''}${gotRad ? ' +1消辐' : ''}${dropTxt})`);
      if (d.waste.logs.length > 30) d.waste.logs.pop();
      wasteSummary.events++;
    }
    d.waste.eventTimer = rng.range(15, 25);
  }

  // Safe offline surplus for Phase 2/3/4 expansion rooms (zero damage, zero overheat)
  const mat = ensureMaterials(state);
  for (const r of state.rooms) {
    if (r.manualOff) continue;
    if (r.type === 'farm' && !r.wilted && r.mode !== 'sanitize') {
      const rate = getFarmRawFoodPerHour(r, state.dwellers);
      if (rate > 0) {
        const prev = mat.rawFood;
        mat.rawFood = Math.min(maxMat.rawFood, prev + rate * elapsedHours * 0.65);
        gains.rawFood += Math.round((mat.rawFood - prev) * 10) / 10;
      }
    } else if (r.type === 'datacenter' && r.mode !== 'overload') {
      const rate = getDataCenterComputePerHour(r, state.dwellers);
      if (rate > 0) {
        const prev = mat.computeUnit;
        mat.computeUnit = Math.min(maxMat.computeUnit, prev + rate * elapsedHours * 0.65);
        gains.computeUnit += Math.round((mat.computeUnit - prev) * 100) / 100;
      }
    } else if (r.type === 'mining' && r.mode !== 'overheat') {
      const rate = getMiningBtcPerHour(r, state.dwellers, { boost: false, overheat: false });
      if (rate > 0) {
        const prevB = Number(state.btc || 0);
        const addB = rate * elapsedHours * 0.6;
        if (addB > 0) {
          state.btc = Math.max(0, prevB + addB);
          gains.btc = Math.round((gains.btc + addB) * 1e8) / 1e8;
        }
      }
    } else if (r.type === 'recycling' && r.mode !== 'jam') {
      const rec = getRecyclingRates(r, state.dwellers);
      if (rec.metalPerHour > 0) {
        const prevM = mat.scrapMetal;
        const prevP = mat.recycledPlastic;
        const addFactor = elapsedHours * 0.55;
        mat.scrapMetal = Math.min(maxMat.scrapMetal, prevM + rec.metalPerHour * addFactor);
        mat.recycledPlastic = Math.min(maxMat.recycledPlastic, prevP + rec.plasticPerHour * addFactor);
        gains.scrapMetal += Math.round((mat.scrapMetal - prevM) * 10) / 10;
        gains.recycledPlastic += Math.round((mat.recycledPlastic - prevP) * 10) / 10;
      }
    }
  }

  backfillCodex(state);
  state.lastSaveTime = nowMs;

  const hasAnyGain =
    gains.power !== 0 ||
    gains.food !== 0 ||
    gains.water !== 0 ||
    gains.rawFood > 0 ||
    gains.computeUnit > 0 ||
    gains.scrapMetal > 0 ||
    gains.recycledPlastic > 0 ||
    gains.btc > 0 ||
    gains.stim > 0 ||
    gains.radaway > 0 ||
    gains.caps > 0 ||
    wasteSummary.events > 0 ||
    wasteSummary.returned.length > 0 ||
    wasteSummary.distanceKm > 0.05;

  if (!hasAnyGain) return null;

  return {
    elapsedSec: Math.round(elapsed),
    capped: rawElapsed > OFFLINE_MAX_SEC,
    gains,
    wasteSummary,
  };
}

export function createDefaultMaterials(starterRawFood = 12): InventoryMaterials {
  return {
    rawFood: starterRawFood,
    ammo9mm: 24,
    ammo556: 0,
    computeUnit: 0,
    scrapMetal: 0,
    recycledPlastic: 0,
    wasteScrap: 0,
  };
}

export function createDefaultRadioGacha(): RadioGachaState {
  return {
    totalPulls: 0,
    failStreak: 0,
    rarePityCounter: 0,
    cooldownSec: 0,
    history: [],
  };
}

export function ensureMaterials(state: GameState): InventoryMaterials {
  if (!state.materials || typeof state.materials !== 'object') {
    state.materials = createDefaultMaterials(0);
  }
  const m = state.materials;
  if (typeof m.rawFood !== 'number' || !Number.isFinite(m.rawFood)) m.rawFood = 0;
  if (typeof m.ammo9mm !== 'number' || !Number.isFinite(m.ammo9mm)) m.ammo9mm = 0;
  if (typeof m.ammo556 !== 'number' || !Number.isFinite(m.ammo556)) m.ammo556 = 0;
  if (typeof m.computeUnit !== 'number' || !Number.isFinite(m.computeUnit)) m.computeUnit = 0;
  if (typeof m.scrapMetal !== 'number' || !Number.isFinite(m.scrapMetal)) m.scrapMetal = 0;
  if (typeof m.recycledPlastic !== 'number' || !Number.isFinite(m.recycledPlastic)) m.recycledPlastic = 0;
  if (typeof m.wasteScrap !== 'number' || !Number.isFinite(m.wasteScrap)) m.wasteScrap = 0;
  return m;
}

export function getMaxMaterials(state: GameState) {
  let storageCells = 0;
  let armoryCells = 0;
  let dataCells = 0;
  for (const r of state.rooms || []) {
    if (r.type === 'storage') storageCells += r.width || 1;
    if (r.type === 'armory' || r.type === 'workshop') armoryCells += r.width || 1;
    if (r.type === 'datacenter') dataCells += r.width || 1;
  }
  return {
    rawFood: 40 + storageCells * 30,
    ammo9mm: 100 + (armoryCells + storageCells) * 60,
    ammo556: 100 + (armoryCells + storageCells) * 60,
    computeUnit: 20 + dataCells * 15,
    scrapMetal: 50 + storageCells * 40,
    recycledPlastic: 50 + storageCells * 40,
    wasteScrap: 80 + storageCells * 40,
  };
}

export interface RadioGachaOdds {
  fail: number;
  common: number;
  rare: number;
  legend: number;
  cooldownSec: number;
}

export function getRadioGachaCooldownSec(room: RoomState | null | undefined): number {
  const lv = Math.max(1, Math.min(3, Math.round(room?.level || 1)));
  return Math.max(6, RADIO_GACHA_CONFIG.baseCooldownSec - (lv - 1) * 3);
}

export function computeRadioGachaOdds(
  room: RoomState | null | undefined,
  workers: readonly DwellerState[],
  useComputeBoost = false,
): RadioGachaOdds {
  const lv = Math.max(1, Math.min(3, Math.round(room?.level || 1)));
  const width = Math.max(1, Math.min(3, Math.round(room?.width || 1)));
  const active = workers.filter(d => !d.downed && !d.detained);
  const cSum = active.reduce((s, d) => s + effStat(d, 'C'), 0);
  const lAvg = active.length ? active.reduce((s, d) => s + effStat(d, 'L'), 0) / active.length : 3;

  let fail = RADIO_GACHA_CONFIG.baseFail
    - (lv - 1) * 0.05
    - (width - 1) * 0.03
    - Math.min(0.10, Math.max(0, cSum / 100));
  if (useComputeBoost) fail -= RADIO_GACHA_CONFIG.computeBoostFailDrop;
  fail = Math.max(RADIO_GACHA_CONFIG.minFail, Math.min(RADIO_GACHA_CONFIG.baseFail, fail));

  const saved = Math.max(0, RADIO_GACHA_CONFIG.baseFail - fail);
  let common = RADIO_GACHA_CONFIG.baseCommon + saved * 0.70;
  let rare = RADIO_GACHA_CONFIG.baseRare + saved * 0.22;
  let legend = RADIO_GACHA_CONFIG.baseLegend + saved * 0.08;

  const luckBoost = Math.min(0.16, Math.max(0, (lAvg - 3) * 0.02));
  if (luckBoost > 0 || useComputeBoost) {
    const extraRel = luckBoost + (useComputeBoost ? 0.08 : 0);
    const rareAdd = rare * extraRel;
    const legAdd = legend * extraRel;
    const take = Math.min(common * 0.35, rareAdd + legAdd);
    const scale = rareAdd + legAdd > 0 ? take / (rareAdd + legAdd) : 0;
    common -= take;
    rare += rareAdd * scale;
    legend += legAdd * scale;
  }

  return {
    fail,
    common,
    rare,
    legend,
    cooldownSec: getRadioGachaCooldownSec(room),
  };
}

export function rollRadioGachaOutcome(
  odds: RadioGachaOdds,
  gacha: RadioGachaState,
  rng: Rng = defaultRng,
): RadioGachaOutcome {
  // Hard pity: after 3 consecutive fails, next pull guarantees at least common
  const forceSuccess = gacha.failStreak >= RADIO_GACHA_CONFIG.failStreakPity;
  // Soft/hard pity: after 20 pulls without rare+, next successful pull guarantees rare or legend
  const forceRarePlus = (gacha.rarePityCounter + 1) >= RADIO_GACHA_CONFIG.rarePityLimit;

  const roll = rng.next();
  let outcome: RadioGachaOutcome;
  if (!forceSuccess && roll < odds.fail) {
    outcome = 'fail';
  } else {
    const successTotal = Math.max(0.0001, odds.common + odds.rare + odds.legend);
    if (forceRarePlus) {
      const rpTotal = Math.max(0.0001, odds.rare + odds.legend);
      outcome = rng.next() < odds.legend / rpTotal ? 'legend' : 'rare';
    } else {
      const sr = rng.next() * successTotal;
      if (sr < odds.legend) outcome = 'legend';
      else if (sr < odds.legend + odds.rare) outcome = 'rare';
      else outcome = 'common';
    }
  }

  gacha.totalPulls = (gacha.totalPulls || 0) + 1;
  if (outcome === 'fail') {
    gacha.failStreak = (gacha.failStreak || 0) + 1;
    gacha.rarePityCounter = (gacha.rarePityCounter || 0) + 1;
  } else {
    gacha.failStreak = 0;
    if (outcome === 'rare' || outcome === 'legend') {
      gacha.rarePityCounter = 0;
    } else {
      gacha.rarePityCounter = (gacha.rarePityCounter || 0) + 1;
    }
  }
  return outcome;
}

export function getFarmRawFoodPerHour(room: RoomState, dwellers: readonly DwellerState[]): number {
  if (room.type !== 'farm' || room.mode === 'sanitize' || room.wilted || room.manualOff) return 0;
  const workers = dwellers.filter(d => d.status === 'vault' && d.roomId === room.id && !d.downed && !d.detained);
  if (!workers.length) return 0;
  const lv = Math.max(1, Math.min(3, Math.round(room.level || 1)));
  const specMult = EXPANSION_CONFIG.farmSpectrumMult[lv] ?? 1.0;
  const pSum = workers.reduce((s, d) => s + effStat(d, 'P'), 0);
  const statMult = 1 + Math.min(1.5, pSum * 0.05);
  const widthMult = HARDCORE_WIDTH_PROD_MULT[room.width] ?? room.width;
  return EXPANSION_CONFIG.farmBaseRawFoodPerCellPerHour * widthMult * specMult * statMult;
}

export function getDinerRawFoodRatio(level: number): number {
  const lv = Math.max(1, Math.min(3, Math.round(level || 1)));
  return EXPANSION_CONFIG.dinerRawFoodToFoodByLevel[lv] ?? 9.0;
}

export function getArmoryTrainHoursForLevel(currentStat: number): number {
  const lv = Math.max(1, Math.min(9, Math.floor(currentStat || 1)));
  // Smooth curve: Lv1->2 = 1.5h, Lv5->6 = 6.0h, Lv9->10 = 14.0h
  return Math.round((1.5 + (lv - 1) * 0.9 + Math.pow(lv - 1, 1.8) * 0.14) * 10) / 10;
}

export function getWeaponAmmoKind(weaponId: string): 'ammo9mm' | 'ammo556' | null {
  return WEAPON_AMMO_KIND[weaponId] ?? null;
}

export function getBtcExchangeRate(day: number): number {
  const d = Math.max(1, Math.floor(day || 1));
  const minR = PHASE3_CONFIG.btcRateMinPerMbtc;
  const maxR = PHASE3_CONFIG.btcRateMaxPerMbtc;
  const wave = Math.sin(d * 1.73 + 0.5) * 0.5 + Math.cos(d * 0.91) * 0.5;
  const t = Math.max(0, Math.min(1, 0.5 + wave * 0.5));
  return Math.round(minR + (maxR - minR) * t);
}

export function getRecyclingRates(room: RoomState, dwellers: readonly DwellerState[]) {
  if (room.type !== 'recycling' || room.manualOff || room.mode === 'jam') {
    return { wastePerHour: 0, metalPerHour: 0, plasticPerHour: 0 };
  }
  const workers = dwellers.filter(d => d.status === 'vault' && d.roomId === room.id && !d.downed && !d.detained);
  if (!workers.length) return { wastePerHour: 0, metalPerHour: 0, plasticPerHour: 0 };
  const lv = Math.max(1, Math.min(3, Math.round(room.level || 1)));
  const lvMult = HARDCORE_LEVEL_PROD_MULT[lv] ?? 1.0;
  const widthMult = HARDCORE_WIDTH_PROD_MULT[room.width] ?? room.width;
  const sSum = workers.reduce((s, d) => s + effStat(d, 'S'), 0);
  const statMult = 1 + Math.min(1.4, sSum * 0.045);
  const wastePerHour = PHASE3_CONFIG.recyclingBaseWastePerHour * widthMult * lvMult * statMult;
  return {
    wastePerHour,
    metalPerHour: wastePerHour * PHASE3_CONFIG.recyclingMetalPerWaste,
    plasticPerHour: wastePerHour * PHASE3_CONFIG.recyclingPlasticPerWaste,
  };
}

export function getDataCenterComputePerHour(room: RoomState, dwellers: readonly DwellerState[]): number {
  if (room.type !== 'datacenter' || room.manualOff) return 0;
  const workers = dwellers.filter(d => d.status === 'vault' && d.roomId === room.id && !d.downed && !d.detained);
  if (!workers.length) return 0;
  const lv = Math.max(1, Math.min(3, Math.round(room.level || 1)));
  const base = PHASE3_CONFIG.datacenterComputeByLevel[lv] ?? 0.35;
  const widthMult = HARDCORE_WIDTH_PROD_MULT[room.width] ?? room.width;
  const iSum = workers.reduce((s, d) => s + effStat(d, 'I'), 0);
  const statMult = 1 + Math.min(1.5, iSum * 0.05);
  const overloadMult = room.mode === 'overload' ? 0.5 : 1.0;
  return base * widthMult * statMult * overloadMult;
}

export function getMiningBtcPerHour(
  room: RoomState,
  dwellers: readonly DwellerState[],
  opts?: { boost?: boolean; overheat?: boolean },
): number {
  if (room.type !== 'mining' || room.manualOff) return 0;
  const workers = dwellers.filter(d => d.status === 'vault' && d.roomId === room.id && !d.downed && !d.detained);
  if (!workers.length) return 0;
  const lv = Math.max(1, Math.min(3, Math.round(room.level || 1)));
  const base = PHASE3_CONFIG.miningBtcByLevel[lv] ?? 0.0002;
  const widthMult = HARDCORE_WIDTH_PROD_MULT[room.width] ?? room.width;
  const iSum = workers.reduce((s, d) => s + effStat(d, 'I'), 0);
  const statMult = 1 + Math.min(1.4, iSum * 0.04);
  const boostMult = opts?.boost ? PHASE3_CONFIG.miningComputeBoostMult : 1.0;
  const heatMult = (opts?.overheat || room.mode === 'overheat') ? PHASE3_CONFIG.miningOverheatProdMult : 1.0;
  return base * widthMult * statMult * boostMult * heatMult;
}

export function getScrapYieldForGear(kind: 'weapon' | 'outfit', itemId: string): { scrapMetal: number; recycledPlastic: number; caps: number } {
  if (kind === 'weapon') {
    const w = getWeapon(itemId);
    if (w.rarity === 'legend') return { scrapMetal: 5, recycledPlastic: 2, caps: 120 };
    if (w.rarity === 'rare') return { scrapMetal: 3, recycledPlastic: 1, caps: 55 };
    return { scrapMetal: 1, recycledPlastic: 1, caps: 20 };
  }
  const o = getOutfit(itemId);
  if (o.rarity === 'legend') return { scrapMetal: 3, recycledPlastic: 4, caps: 110 };
  if (o.rarity === 'rare') return { scrapMetal: 1, recycledPlastic: 3, caps: 50 };
  return { scrapMetal: 1, recycledPlastic: 1, caps: 18 };
}

export interface WorkshopMissingPart {
  key: 'scrapMetal' | 'recycledPlastic' | 'computeUnit' | 'caps' | 'btc';
  label: string;
  missing: number;
  formatted: string;
}

export interface WorkshopMissingInfo {
  canAfford: boolean;
  canCraft: boolean;
  nearReady: boolean;
  locked: boolean;
  reasonKind: 'ok' | 'power' | 'level' | 'cells' | 'workers' | 'materials';
  shortText: string;
  missingParts: WorkshopMissingPart[];
}

function fmtGapDecimal(gap: number, decimals = 1): string {
  const step = Math.pow(10, -decimals);
  const rounded = Math.max(step, Number(gap.toFixed(decimals)));
  if (Math.abs(rounded - Math.round(rounded)) < 1e-6) return String(Math.round(rounded));
  return rounded.toFixed(decimals);
}

export function getWorkshopMissingCostInfo(
  recipe: WorkshopRecipeConfig | null | undefined,
  opts: {
    roomLevel?: number;
    roomWidth?: number;
    powered?: boolean;
    workerCount?: number;
    materials?: Partial<InventoryMaterials> | null;
    caps?: number;
    btc?: number;
  },
): WorkshopMissingInfo {
  if (!recipe) {
    return { canAfford: false, canCraft: false, nearReady: false, locked: true, reasonKind: 'level', shortText: '未选择配方', missingParts: [] };
  }
  const lv = opts.roomLevel ?? 1;
  const width = opts.roomWidth ?? 1;
  const powered = opts.powered ?? true;
  const workerCount = opts.workerCount ?? 1;
  const mat = opts.materials || {};
  const caps = Number(opts.caps ?? 0);
  const btc = Number(opts.btc ?? 0);

  const c = recipe.cost || {};
  const missingParts: WorkshopMissingPart[] = [];
  if (c.scrapMetal && Number(mat.scrapMetal ?? 0) < c.scrapMetal) {
    const missing = c.scrapMetal - Number(mat.scrapMetal ?? 0);
    missingParts.push({ key: 'scrapMetal', label: '金属', missing, formatted: fmtGapDecimal(missing, 1) });
  }
  if (c.recycledPlastic && Number(mat.recycledPlastic ?? 0) < c.recycledPlastic) {
    const missing = c.recycledPlastic - Number(mat.recycledPlastic ?? 0);
    missingParts.push({ key: 'recycledPlastic', label: '塑料', missing, formatted: fmtGapDecimal(missing, 1) });
  }
  if (c.computeUnit && Number(mat.computeUnit ?? 0) < c.computeUnit) {
    const missing = c.computeUnit - Number(mat.computeUnit ?? 0);
    missingParts.push({ key: 'computeUnit', label: '算力', missing, formatted: fmtGapDecimal(missing, 1) });
  }
  if (c.caps && caps < c.caps) {
    const missing = c.caps - caps;
    missingParts.push({ key: 'caps', label: '瓶盖', missing, formatted: String(Math.ceil(missing)) });
  }
  if (c.btc && btc < c.btc) {
    const missing = c.btc - btc;
    missingParts.push({ key: 'btc', label: 'BTC', missing, formatted: Math.max(0.0001, missing).toFixed(4) });
  }

  const canAfford = missingParts.length === 0;
  const levelBad = lv < recipe.minLevel;
  const cellsBad = Boolean(recipe.minCells && width < recipe.minCells);
  const locked = levelBad || cellsBad;
  const nonCurrencyMaxGap = missingParts
    .filter(p => p.key !== 'caps' && p.key !== 'btc')
    .reduce((m, p) => Math.max(m, p.missing), 0);
  const nonCurrencyTotalGap = missingParts
    .filter(p => p.key !== 'caps' && p.key !== 'btc')
    .reduce((s, p) => s + p.missing, 0);
  const nearReady = !locked && !canAfford && missingParts.every(p => p.key !== 'caps') && (
    (nonCurrencyTotalGap > 0 && nonCurrencyTotalGap < 1) ||
    (nonCurrencyMaxGap > 0 && nonCurrencyMaxGap < 1)
  );

  if (levelBad) {
    return { canAfford, canCraft: false, nearReady: false, locked: true, reasonKind: 'level', shortText: `需车间 Lv.${recipe.minLevel}`, missingParts };
  }
  if (cellsBad) {
    return { canAfford, canCraft: false, nearReady: false, locked: true, reasonKind: 'cells', shortText: `需扩建至 ${recipe.minCells} 格`, missingParts };
  }
  if (!powered) {
    return { canAfford, canCraft: false, nearReady, locked: false, reasonKind: 'power', shortText: '已限电/断电', missingParts };
  }
  if (!canAfford) {
    const matTxt = `缺 ${missingParts.map(p => `${p.label} ${p.formatted}`).join(' · ')}`;
    return {
      canAfford: false,
      canCraft: false,
      nearReady,
      locked: false,
      reasonKind: 'materials',
      shortText: workerCount <= 0 ? `${matTxt} (需驻守)` : matTxt,
      missingParts,
    };
  }
  if (workerCount <= 0) {
    return { canAfford: true, canCraft: false, nearReady: false, locked: false, reasonKind: 'workers', shortText: '需驻守居民', missingParts: [] };
  }
  return { canAfford: true, canCraft: true, nearReady: false, locked: false, reasonKind: 'ok', shortText: '可制造', missingParts: [] };
}

export function stepLinearHorizontalMotion(
  curX: number,
  targetX: number,
  speedPx: number,
  sdt: number,
  curDir = 1,
): { x: number; dir: number; stepDist: number; moving: boolean } {
  const dx = targetX - curX;
  const maxStep = Math.max(0, speedPx * sdt);
  if (Math.abs(dx) <= Math.max(0.5, maxStep)) {
    const moved = Math.abs(dx);
    return {
      x: targetX,
      dir: moved > 0.25 ? Math.sign(dx) : (curDir || 1),
      stepDist: moved,
      moving: false,
    };
  }
  const sgn = Math.sign(dx);
  return {
    x: curX + sgn * maxStep,
    dir: sgn,
    stepDist: maxStep,
    moving: true,
  };
}

export interface HourlyResourceBucket {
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
  btcRatePerH: number;
  computeProd: number;
  computeDrain: number;
  computeNet: number;
  rawFoodProd: number;
  workingCount: number;
  eatingCount: number;
  bathingCount: number;
  sleepingCount: number;
}

export interface HourlyResourceGap {
  resource: 'power' | 'food' | 'water';
  hour: number;
  value: number;
  label: string;
}

export interface HourlyResourceProfile {
  hours: HourlyResourceBucket[];
  totals: {
    powerNetDay: number;
    foodNetDay: number;
    waterNetDay: number;
    btcDay: number;
    computeNetDay: number;
  };
  worstGap: HourlyResourceGap | null;
  blackoutRiskHours: number[];
}

export function computeHourlyResourceProfile(state: GameState): HourlyResourceProfile {
  const schedules = ensureSchedules(state.schedules ?? createDefaultSchedules());
  const rooms = state.rooms || [];
  const vaultDwellers = (state.dwellers || []).filter(d => d.status === 'vault');
  const dinerLv = getMaxDinerLevel(rooms);
  const mealWater = getDwellerMealWater(dinerLv);
  const maxR = getMaxResources(state);
  const waterFull = Number(state.water || 0) >= maxR.water - 0.1;

  const hours: HourlyResourceBucket[] = [];
  const blackoutRiskHours: number[] = [];
  let powerNetDay = 0;
  let foodNetDay = 0;
  let waterNetDay = 0;
  let btcDay = 0;
  let computeNetDay = 0;
  let worstGap: HourlyResourceGap | null = null;

  for (let h = 0; h < 24; h++) {
    let workingCount = 0;
    let eatingCount = 0;
    let bathingCount = 0;
    let sleepingCount = 0;

    const workingVirtualDwellers: DwellerState[] = [];
    const occupantsByRoom = new Map<number, number>();
    const workingByRoom = new Map<number, number>();
    const bathersByRoom = new Map<number, number>();

    let foodDrain = 0;
    let waterDrain = 0;

    for (const d of vaultDwellers) {
      const sched = getDwellerSchedule(schedules, d.scheduleId);
      const act = d.detained ? 'sleep' : getActivityAtHour(schedules, d.scheduleId, h);
      const homeId = d.homeRoomId ?? d.roomId ?? null;
      const homeRoom = homeId != null ? (rooms.find(r => r.id === homeId) ?? null) : null;
      const targetId = d.detained
        ? d.roomId
        : resolveTargetRoomForActivity(act, rooms, homeId, d.roomId, sched);
      const targetRoom = targetId != null ? (rooms.find(r => r.id === targetId) ?? null) : null;

      if (!d.downed && !d.detained) {
        if (act === 'work') {
          workingCount++;
          if (homeId != null) {
            workingByRoom.set(homeId, (workingByRoom.get(homeId) || 0) + 1);
            occupantsByRoom.set(homeId, (occupantsByRoom.get(homeId) || 0) + 1);
            workingVirtualDwellers.push({ ...d, roomId: homeId, sleeping: false });
          }
        } else {
          if (act === 'eat') eatingCount++;
          else if (act === 'bathe') bathingCount++;
          else if (act === 'sleep') sleepingCount++;
          if (targetId != null) {
            occupantsByRoom.set(targetId, (occupantsByRoom.get(targetId) || 0) + 1);
            if (act === 'bathe' && targetRoom?.type === 'bathhouse') {
              bathersByRoom.set(targetId, (bathersByRoom.get(targetId) || 0) + 1);
            }
          }
        }
      }

      if (act === 'eat' && !d.detained) {
        foodDrain += getDwellerMealFood(d, homeRoom, dinerLv);
        waterDrain += mealWater;
      }

      const virtDweller: DwellerState = {
        ...d,
        sleeping: act === 'sleep' || act === 'rest' || Boolean(d.detained),
      };
      waterDrain += getDwellerWaterDrainPerHour(virtDweller, act === 'work' ? homeRoom : targetRoom);
    }

    let powerProd = 0;
    let powerDrain = 0;
    let foodProd = 0;
    let waterProd = 0;
    let btcRatePerH = 0;
    let computeProd = 0;
    let computeDrain = 0;
    let rawFoodProd = 0;

    for (const r of rooms) {
      if (r.manualOff) continue;
      const roomWorkers = workingByRoom.get(r.id) || 0;
      const roomOccupants = occupantsByRoom.get(r.id) || 0;
      if (r.type === 'power') {
        powerProd += getRoomProdPerHour(r, workingVirtualDwellers);
      } else if (r.type === 'diner') {
        foodProd += getRoomProdPerHour(r, workingVirtualDwellers);
      } else if (r.type === 'water') {
        waterProd += getRoomProdPerHour(r, workingVirtualDwellers);
      } else if (r.type === 'farm' && !r.wilted && r.mode !== 'sanitize') {
        rawFoodProd += getFarmRawFoodPerHour(r, workingVirtualDwellers);
      } else if (r.type === 'datacenter') {
        computeProd += getDataCenterComputePerHour(r, workingVirtualDwellers);
      } else if (r.type === 'mining') {
        const useBoost = Boolean(r.computeBoost) && ((Number(state.materials?.computeUnit || 0) > 0.1) || computeProd > 0);
        const rate = getMiningBtcPerHour(r, workingVirtualDwellers, {
          boost: useBoost,
          overheat: r.mode === 'overheat',
        });
        btcRatePerH += rate;
        if (useBoost && rate > 0) {
          computeDrain += PHASE3_CONFIG.miningComputeBoostCostPerHour;
        }
      }

      powerDrain += getRoomPowerDrainPerHour(r, roomOccupants, { waterFull });
      waterDrain += getRoomWaterDrainPerHour(r, roomWorkers, true);
      if (r.type === 'bathhouse') {
        const bathers = bathersByRoom.get(r.id) || 0;
        if (bathers > 0 && r.mode !== 'clean') {
          waterDrain += bathers * EXPANSION_CONFIG.bathExtraWaterPerBatherPerHour;
        }
      }
    }

    const powerNet = powerProd - powerDrain;
    const foodNet = foodProd - foodDrain;
    const waterNet = waterProd - waterDrain;
    const computeNet = computeProd - computeDrain;

    powerNetDay += powerNet;
    foodNetDay += foodNet;
    waterNetDay += waterNet;
    btcDay += btcRatePerH;
    computeNetDay += computeNet;

    if (powerNet < -0.05) blackoutRiskHours.push(h);

    const candidates: Array<{ resource: 'power' | 'food' | 'water'; val: number; label: string }> = [
      { resource: 'power', val: powerNet, label: '电力' },
      { resource: 'food', val: foodNet, label: '食物' },
      { resource: 'water', val: waterNet, label: '水源' },
    ];
    for (const c of candidates) {
      if (c.val < -0.05 && (!worstGap || c.val < worstGap.value)) {
        worstGap = { resource: c.resource, hour: h, value: c.val, label: c.label };
      }
    }

    hours.push({
      hour: h,
      powerProd,
      powerDrain,
      powerNet,
      foodProd,
      foodDrain,
      foodNet,
      waterProd,
      waterDrain,
      waterNet,
      btcRatePerH,
      computeProd,
      computeDrain,
      computeNet,
      rawFoodProd,
      workingCount,
      eatingCount,
      bathingCount,
      sleepingCount,
    });
  }

  return {
    hours,
    totals: { powerNetDay, foodNetDay, waterNetDay, btcDay, computeNetDay },
    worstGap,
    blackoutRiskHours,
  };
}



