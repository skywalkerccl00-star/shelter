import {
  DINER_EFFICIENCY_BY_LEVEL,
  DW_CONSUMPTION,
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
  POWER_RECOVER_RATIO,
  POWER_SHED_THRESHOLDS,
  ROOM_TYPES,
  STRATA_POWER_MULT,
  WASTE_EVENTS,
  WASTELAND_OUTPOSTS,
  WEAPONS,
  getStrataForRow,
  type PowerPriority,
} from './config';
import { HOUR_DURATION_SEC, createDefaultSchedules, ensureSchedules } from './schedule';
import { defaultRng, type Rng } from './rng';
import type {
  DamageType,
  DwellerState,
  GameState,
  IncidentType,
  OfflineReport,
  OutpostConfig,
  RoomState,
  SpecialKey,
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
  return { atk, atkType, pdef, mdef, critRate, critDmg };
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
  if (dweller.downed || dweller.sleeping) {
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
    state.codex = { weapon: [], outfit: [], pet: [], other: [], room: [], dweller: [] };
  }
  const cdx = state.codex;
  if (!Array.isArray(cdx.weapon)) cdx.weapon = [];
  if (!Array.isArray(cdx.outfit)) cdx.outfit = [];
  if (!Array.isArray(cdx.pet)) cdx.pet = [];
  if (!Array.isArray(cdx.other)) cdx.other = [];
  if (!Array.isArray(cdx.room)) cdx.room = [];
  if (!Array.isArray(cdx.dweller)) cdx.dweller = [];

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
  const gains = { power: 0, food: 0, water: 0, stim: 0, radaway: 0, caps: 0 };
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

  backfillCodex(state);
  state.lastSaveTime = nowMs;

  const hasAnyGain =
    gains.power !== 0 ||
    gains.food !== 0 ||
    gains.water !== 0 ||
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
