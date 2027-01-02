import {
  AUTO_MEDBAY_HP_RATIO,
  DINER_EFFICIENCY_BY_LEVEL,
  DINER_OCCUPANT_CAP,
  DW_CONSUMPTION,
  EXPANSION_CONFIG,
  FORECOURT_CONFIG,
  HARDCORE_LEVEL_PROD_MULT,
  HARDCORE_ROOM_ENERGY,
  HARDCORE_ROOM_WATER_IND,
  HARDCORE_WIDTH_DRAIN_MULT,
  HARDCORE_WIDTH_PROD_MULT,
  MEDBAY_REGEN_MULT,
  MOTION_LIGHT_CONFIG,
  NO_STIMPAK_HP_RATIO,
  OPS_MAINT_CONFIG,
  STIMPAK_HEAL_RATIO,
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
  ROOM_BUILD_CATEGORY,
  ROOM_TYPES,
  CARAVAN_ESCORT_CONFIG,
  STRATA_MILESTONES,
  STRATA_POWER_MULT,
  TEMP_OVERLAY_CONFIG,
  VAULT_TEMP_CONFIG,
  WATER_BUFFER_CONFIG,
  WASTE_EVENTS,
  WASTELAND_OUTPOSTS,
  WEAPON_AMMO_KIND,
  WEAPONS,
  getStrataForRow,
  type BuildCategoryId,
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
  ForecourtAutoItemKey,
  ForecourtState,
  ForecourtZoneId,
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
  ZombieVariant,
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

const EXTRA_TURRET_WEAPONS: Record<string, {
  id: string;
  name: string;
  dmg: number;
  atkType: DamageType;
  rangeType: WeaponRangeType;
  baseAtkSpeed: number;
  crit: number;
  cdmg: number;
  icon: string;
  rarity: 'common' | 'rare' | 'legend';
}> = {
  dark_seele_claw: {
    id: 'dark_seele_claw',
    name: '彼岸猩红爪',
    dmg: 26,
    atkType: '量子',
    rangeType: '近战',
    baseAtkSpeed: 1.25,
    crit: 28,
    cdmg: 75,
    icon: '🩸',
    rarity: 'legend',
  },
  logic_reason: {
    id: 'logic_reason',
    name: '「逻辑与理性」',
    dmg: 25,
    atkType: '能量',
    rangeType: '远程',
    baseAtkSpeed: 1.20,
    crit: 24,
    cdmg: 72,
    icon: '🔫',
    rarity: 'legend',
  },
};

export function getDoorMaxWeaponSlots(room: Pick<RoomState, 'level'> | null | undefined): number {
  const lv = Math.max(1, Math.min(3, Math.round(room?.level || 1)));
  return lv >= 3 ? 2 : 1;
}

export function getDoorMountedWeapons(room: Pick<RoomState, 'level' | 'doorWeapons'> | null | undefined): string[] {
  if (!room || !Array.isArray(room.doorWeapons)) return [];
  const maxSlots = getDoorMaxWeaponSlots(room);
  return room.doorWeapons.filter(id => typeof id === 'string' && id.length > 0 && id !== 'fist').slice(0, maxSlots);
}

export function getDoorTurretWeaponStats(weaponOrId: string | {
  id: string;
  name: string;
  dmg: number;
  atkType?: DamageType;
  rangeType?: WeaponRangeType;
  baseAtkSpeed?: number;
  crit?: number;
  cdmg?: number;
  icon?: string;
  rarity?: 'common' | 'rare' | 'legend';
}) {
  const w = typeof weaponOrId === 'string'
    ? (WEAPONS.find(x => x.id === weaponOrId) ?? EXTRA_TURRET_WEAPONS[weaponOrId] ?? WEAPONS[3])
    : weaponOrId;
  const atk = Math.max(1, Math.round(w.dmg || 3));
  const atkType: DamageType = w.atkType || '物理';
  const extraMeta = EXTRA_WEAPON_COMBAT_META[w.id];
  const rangeType: WeaponRangeType = w.rangeType ?? extraMeta?.rangeType ?? '远程';
  const atkSpeed = Math.round(Math.max(0.25, w.baseAtkSpeed ?? extraMeta?.baseAtkSpeed ?? 1.0) * 100) / 100;
  const critRate = Math.min(75, Math.max(0, Math.round(w.crit || 0)));
  const critDmg = Math.round(150 + (w.cdmg || 0));
  const ammoKind = WEAPON_AMMO_KIND[w.id] ?? null;
  const expectedCritMult = 1 + (critRate / 100) * ((critDmg - 100) / 100);
  const baseDps = atk * atkSpeed * expectedCritMult;
  return {
    id: w.id,
    name: w.name,
    icon: w.icon || '🔫',
    rarity: w.rarity || 'common',
    atk,
    atkType,
    rangeType,
    atkSpeed,
    critRate,
    critDmg,
    ammoKind,
    expectedCritMult,
    baseDps,
  };
}

export function getDoorDefenseSummary(
  room: RoomState | null | undefined,
  materials?: Partial<InventoryMaterials> | null,
  incidentType?: IncidentType | string | null,
) {
  const maxSlots = getDoorMaxWeaponSlots(room);
  const mountedIds = getDoorMountedWeapons(room);
  const mat = materials || {};
  const slots = mountedIds.map((wid, slotIndex) => {
    const stats = getDoorTurretWeaponStats(wid);
    const ammoAvailable = stats.ammoKind ? Number(mat[stats.ammoKind] ?? 0) >= 1 : true;
    const ammoMult = ammoAvailable ? 1.0 : PHASE3_CONFIG.noAmmoDamageMult;
    const counterMult = incidentType ? getTypeCounterMult(stats.atkType, incidentType) : 1.0;
    const effectiveDps = stats.baseDps * ammoMult * counterMult;
    return {
      slotIndex,
      ...stats,
      ammoAvailable,
      ammoMult,
      counterMult,
      effectiveDps,
    };
  });
  const totalAtk = slots.reduce((s, x) => s + x.atk, 0);
  const combinedDps = slots.reduce((s, x) => s + x.effectiveDps, 0);
  const atkTypes = [...new Set(slots.map(x => x.atkType))];
  const fullLoadPower = room
    ? getRoomPowerDrainPerHour({ ...room, manualOff: false, incident: room.incident || { type: 'raider', hp: 1, maxHp: 1 }, doorWeapons: mountedIds.length ? mountedIds : ['pistol'] }, 0)
    : 0;
  return {
    maxSlots,
    mountedIds,
    mountedCount: mountedIds.length,
    slots,
    totalAtk,
    combinedDps,
    atkTypes,
    fullLoadPower,
  };
}

export function getRoomUpgradeCost(room: Pick<RoomState, 'type' | 'width' | 'level'> | null | undefined): number | null {
  if (!room || room.type === 'elevator' || (room.level || 1) >= 3) return null;
  const nextLv = (room.level || 1) + 1;
  if (room.type === 'door') {
    return EXPANSION_CONFIG.doorUpgradeCostByLevel[nextLv] ?? null;
  }
  const cfg = ROOM_TYPES[room.type];
  if (!cfg) return null;
  return Math.round(cfg.cost * (room.width || 1) * (room.level === 1 ? 1.4 : 2.3));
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

export interface RoomPowerContext {
  powerFull?: boolean;
  powerZero?: boolean;
  waterFull?: boolean;
  waterZero?: boolean;
  rawFoodFull?: boolean;
  computeFull?: boolean;
  craftCanRun?: boolean;
  occupants?: number;
  prisoners?: number;
  activeDispatch?: boolean;
}

/**
 * Determines whether a room automatically cuts power (auto-breaker) because
 * it has no active workers and no active production/usage.
 * Manual breaker (room.manualOff) is tracked separately so automatic wake-ups remain intact.
 */
export function isRoomAutoCutOff(
  room: RoomState,
  activeWorkerCount: number,
  opts?: RoomPowerContext,
): boolean {
  if (room.manualOff) return false;

  if (room.type === 'door') {
    if (!room.incident) return true;
    if (opts?.powerZero) return true;
    return getDoorMountedWeapons(room).length <= 0;
  }

  if (room.incident) return false;
  if (room.type === 'power') return Boolean(opts?.powerFull);
  if (room.type === 'water') {
    if (opts?.powerZero || opts?.waterFull) return true;
    return false;
  }

  const workers = Math.max(0, activeWorkerCount || 0);
  const occupants = Math.max(workers, opts?.occupants ?? workers);

  if (room.type === 'farm') {
    if (room.mode === 'sanitize') return false;
    if (room.wilted || opts?.waterZero || opts?.rawFoodFull) return true;
    return false;
  }

  if (room.type === 'bathhouse') {
    if (room.mode === 'clean' && (room.hygiene ?? 100) < 100) return false;
    return occupants <= 0;
  }

  if (room.type === 'prison') {
    const prisoners = Math.max(0, opts?.prisoners ?? 0);
    return workers <= 0 && occupants <= 0 && prisoners <= 0;
  }

  if (room.type === 'quarters' || room.type === 'storage' || room.type === 'elevator') {
    return occupants <= 0;
  }

  if (room.type === 'armory') {
    return workers <= 0 && room.mode !== 'alert';
  }

  if (room.type === 'emergency') {
    if (room.mode === 'crisis' || opts?.activeDispatch) return false;
    return workers <= 0;
  }

  if (room.type === 'repair') {
    if (room.mode === 'dispatch' || opts?.activeDispatch) return false;
    return workers <= 0;
  }

  if (room.type === 'hvac') {
    return Boolean(opts?.powerZero);
  }

  if (room.type === 'datacenter') {
    return workers <= 0 || Boolean(opts?.computeFull);
  }

  if (room.type === 'mining') {
    return workers <= 0;
  }

  if (room.type === 'recycling') {
    return workers <= 0 || room.mode === 'jam';
  }

  if (room.type === 'workshop') {
    if (workers <= 0) return true;
    if (opts?.craftCanRun === false && !room.craftActive) return true;
    return false;
  }

  if (room.type === 'medbay' || room.type === 'science') {
    return workers <= 0 || Boolean(room.ready);
  }

  return workers <= 0;
}

export function isRoomPowered(
  room: RoomState,
  shedLevel: 0 | 1 | 2 | 3,
  activeWorkerCount?: number,
  opts?: RoomPowerContext,
): boolean {
  if (room.manualOff) return false;
  if (room.type === 'power') return !opts?.powerFull; // Power plants support cold-start
  if (getRoomPriority(room.type) > (3 - shedLevel)) return false;
  if (typeof activeWorkerCount === 'number' && isRoomAutoCutOff(room, activeWorkerCount, opts)) {
    return false;
  }
  return true;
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
  opts?: RoomPowerContext,
): number {
  if (room.manualOff) return 0;
  if (isRoomAutoCutOff(room, activeWorkerCount, opts)) return 0;
  const cfg = HARDCORE_ROOM_ENERGY[room.type];
  if (!cfg) return 0;
  const lvIdx = Math.max(0, Math.min(2, (room.level || 1) - 1));
  const widthMult = HARDCORE_WIDTH_DRAIN_MULT[room.width] ?? room.width;
  const stateMult = (room.incident && room.type !== 'door') ? 1.25 : 1.0;
  const strataMult = getRoomStrataPowerMult(room.row || 1);
  let total = cfg.perCell[lvIdx] * widthMult * stateMult * strataMult;
  if (room.type === 'prison' && room.mode === 'lockdown') total *= EXPANSION_CONFIG.prisonLockdownPowerMult;
  if (room.type === 'workshop' && room.mode === 'overdrive') total *= PHASE3_CONFIG.workshopOverdrivePowerMult;
  if (room.type === 'mining' && room.mode === 'overheat') total *= PHASE3_CONFIG.miningOverheatPowerMult;
  if (room.type === 'hvac') {
    const activeHvac = room.mode === 'heating' || room.mode === 'cooling';
    total *= activeHvac ? 1.15 : cfg.standbyMult;
  }
  if (room.type === 'emergency' && room.mode === 'crisis') total *= 1.25;
  if (room.type === 'repair' && room.mode === 'dispatch') total *= 1.20;
  return total;
}

export function getRoomWaterDrainPerHour(
  room: RoomState,
  activeWorkerCount: number,
  hasPower: boolean,
  opts?: RoomPowerContext,
): number {
  if (room.manualOff || !hasPower) return 0;
  if (isRoomAutoCutOff(room, activeWorkerCount, opts)) return 0;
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
    if (r.type === 'quarters') pop += getQuartersPopCap(r);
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

export type RoomOccupantRole = 'worker' | 'patient' | 'bather' | 'diner' | 'sleep' | 'any';

/** Population cap provided by a single quarters room — single source of truth shared with getMaxResources. */
export function getQuartersPopCap(room: Pick<RoomState, 'type' | 'width' | 'level'> | null | undefined): number {
  if (!room || room.type !== 'quarters') return 0;
  const cfg = ROOM_TYPES.quarters;
  const w = Math.max(1, Math.min(3, Math.round(room.width || 1)));
  const lv = Math.max(1, Math.min(3, Math.round(room.level || 1)));
  return Math.round((cfg?.popBonus ?? 4) * w * (lv === 1 ? 1 : lv === 2 ? 1.5 : 2));
}

/** Permanent worker slot capacity for a room (medbay workers are independent from patient beds). */
export function getRoomWorkerCapacity(room: Pick<RoomState, 'type' | 'width'> | null | undefined): number {
  if (!room || room.type === 'elevator' || room.type === 'door') return 0;
  const w = Math.max(1, Math.min(3, Math.round(room.width || 1)));
  return w * 2;
}

/** Capacity for a specific occupancy role in a room. */
export function getRoomOccupantCapacity(
  room: Pick<RoomState, 'type' | 'width' | 'level'> | null | undefined,
  role: RoomOccupantRole = 'any',
): number {
  if (!room || room.type === 'elevator' || room.type === 'door') return 0;
  const w = Math.max(1, Math.min(3, Math.round(room.width || 1)));
  if (role === 'worker') return getRoomWorkerCapacity(room);
  if (room.type === 'medbay') {
    if (role === 'patient') return w;
    return w * 2;
  }
  if (room.type === 'diner') {
    if (role === 'diner' || role === 'any') return DINER_OCCUPANT_CAP[w] ?? w * 4;
    return w * 2;
  }
  if (room.type === 'bathhouse') {
    return w * 2;
  }
  if (room.type === 'quarters') {
    return getQuartersPopCap(room);
  }
  return w * 2;
}

/**
 * Counts vault dwellers currently occupying or travelling to reserve a slot in `room`.
 * Medbay tracks `worker` and `patient` as two independent pools.
 */
export function countRoomOccupants(
  room: Pick<RoomState, 'id' | 'type'> | null | undefined,
  dwellers: readonly DwellerState[],
  role: RoomOccupantRole = 'any',
  excludeDwellerId: number | null = null,
): number {
  if (!room) return 0;
  let count = 0;
  for (const d of dwellers) {
    if (!d || d.status !== 'vault') continue;
    if (excludeDwellerId != null && d.id === excludeDwellerId) continue;
    const inRoom = d.roomId === room.id;
    const enRoute = d.travelTargetRoomId === room.id;
    if (!inRoom && !enRoute) continue;
    if (room.type === 'medbay') {
      const isPatient = Boolean(d.medbayPatient);
      if (role === 'patient') {
        if (isPatient) count++;
      } else if (role === 'worker') {
        if (!isPatient && !d.detained) count++;
      } else {
        count++;
      }
      continue;
    }
    if (role === 'worker') {
      if (!d.medbayPatient) count++;
    } else if (role === 'patient') {
      if (d.medbayPatient) count++;
    } else {
      count++;
    }
  }
  return count;
}

/** Returns true when a dweller should automatically route to a medbay. */
export function needsAutoMedbay(d: Pick<DwellerState, 'status' | 'hp' | 'maxHp' | 'downed' | 'detained'>): boolean {
  if (d.status !== 'vault' || d.downed || d.detained) return false;
  if (!d.maxHp || d.maxHp <= 0) return false;
  return d.hp < d.maxHp * AUTO_MEDBAY_HP_RATIO;
}

/** Returns true when stimpak usage is blocked due to HP > 90% (unless downed). */
export function isStimpakBlocked(d: Pick<DwellerState, 'hp' | 'maxHp' | 'downed'>): boolean {
  if (d.downed) return false;
  if (!d.maxHp || d.maxHp <= 0) return false;
  return d.hp > d.maxHp * NO_STIMPAK_HP_RATIO;
}

/** Computes healed HP for a single stimpak (+20% maxHp). */
export function getStimpakHealAmount(maxHp: number): number {
  return Math.max(1, Math.round(Math.max(1, maxHp || 100) * STIMPAK_HEAL_RATIO));
}

export { AUTO_MEDBAY_HP_RATIO, MEDBAY_REGEN_MULT, NO_STIMPAK_HP_RATIO, STIMPAK_HEAL_RATIO };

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
  // Downed or detained dwellers do not contribute to room production
  const workers = dwellers.filter(d => d.status === 'vault' && d.roomId === room.id && !d.downed && !d.detained);
  const isAutoStream = room.type === 'power' || room.type === 'water';
  if (!workers.length && !isAutoStream) return 0;
  const statSum = workers.reduce((s, d) => s + effStat(d, cfg.stat), 0);
  const petBonus = workers.reduce((s, d) => s + (getPet(d.pet).prod || 0) + (getOther(d.other).prod || 0), 0);
  const starveAvg = workers.length
    ? workers.reduce((s, d) => s + getDwellerStarvationRateMult(d), 0) / workers.length
    : 1;
  const routineMult = workers.length ? (opts?.routineMult ?? 1) : 1;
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

  for (const r of state.rooms || []) {
    add(cdx.room, r.type);
    if (Array.isArray(r.doorWeapons)) {
      for (const wid of r.doorWeapons) add(cdx.weapon, wid);
    }
  }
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
        if (r.manualOff) continue;
        if (r.type === 'power' || r.type === 'water') {
          const mannedWorkers = workers.map(d => ({ ...d, roomId: r.id }));
          const mannedProd = workers.length ? getRoomProdPerHour(r, mannedWorkers) : 0;
          const autoProd = getRoomProdPerHour(r, []);
          const key = cfg.produces as 'power' | 'water';
          prodPerHour[key] += mannedProd * avgWorkFrac + autoProd * (1 - avgWorkFrac);
        } else {
          const p = getRoomProdPerHour(r, state.dwellers);
          prodPerHour.food += p * avgWorkFrac;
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
        if (r.type === 'farm' || r.type === 'water') {
          drainPerHour.power += getRoomPowerDrainPerHour(r, workers.length);
          drainPerHour.water += getRoomWaterDrainPerHour(r, workers.length, true);
        } else if (r.type === 'bathhouse') {
          const bathDwellers = state.dwellers.filter(d => {
            if (d.status !== 'vault' || d.downed || d.detained) return false;
            const sc = schedules.find(x => x.id === d.scheduleId) ?? schedules[0];
            return resolveTargetRoomForActivity('bathe', state.rooms, d.homeRoomId ?? d.roomId, d.roomId, sc) === r.id;
          });
          const avgBatheFrac = bathDwellers.length
            ? Math.min(1, bathDwellers.reduce((s, d) => {
                const sc = schedules.find(x => x.id === d.scheduleId) ?? schedules[0];
                const bHours = sc ? sc.blocks.filter(b => b === 'bathe').length : 1;
                return s + bHours / 24;
              }, 0))
            : 0;
          if (avgBatheFrac > 0) {
            drainPerHour.power += getRoomPowerDrainPerHour(r, 1, { occupants: 1 }) * avgBatheFrac;
            drainPerHour.water += getRoomWaterDrainPerHour(r, 1, true, { occupants: 1 }) * avgBatheFrac;
          }
        } else {
          const prisoners = r.type === 'prison' ? state.dwellers.filter(d => d.detained && d.roomId === r.id).length : 0;
          const activeP = getRoomPowerDrainPerHour(r, workers.length, { occupants: workers.length, prisoners });
          const idleP = getRoomPowerDrainPerHour(r, 0, { occupants: 0, prisoners });
          drainPerHour.power += activeP * avgWorkFrac + idleP * (1 - avgWorkFrac);
          drainPerHour.water += getRoomWaterDrainPerHour(r, workers.length, true, { occupants: workers.length, prisoners }) * avgWorkFrac;
        }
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
    const prisonersByRoom = new Map<number, number>();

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

      if (d.detained && d.roomId != null) {
        prisonersByRoom.set(d.roomId, (prisonersByRoom.get(d.roomId) || 0) + 1);
      }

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
      const roomPrisoners = prisonersByRoom.get(r.id) || 0;
      const powerCtx: RoomPowerContext = {
        occupants: roomOccupants,
        prisoners: roomPrisoners,
        waterFull,
      };
      const activeForDrain = r.type === 'bathhouse' || r.type === 'quarters' || r.type === 'storage' || r.type === 'prison' || r.type === 'elevator'
        ? roomOccupants
        : roomWorkers;
      const rPowered = isRoomPowered(r, 0, activeForDrain, powerCtx);
      if (r.type === 'power') {
        powerProd += getRoomProdPerHour(r, workingVirtualDwellers);
      } else if (r.type === 'diner') {
        foodProd += getRoomProdPerHour(r, workingVirtualDwellers);
      } else if (r.type === 'water') {
        if (rPowered) waterProd += getRoomProdPerHour(r, workingVirtualDwellers);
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

      powerDrain += getRoomPowerDrainPerHour(r, roomWorkers, powerCtx);
      waterDrain += getRoomWaterDrainPerHour(r, roomWorkers, rPowered, powerCtx);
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

// ==================== FORECOURT 3-ZONE & AUTO-CARAVAN RULES ====================

const VALID_FORECOURT_AUTO_KEYS: ForecourtAutoItemKey[] = [
  'food', 'water', 'rawFood', 'ammo9mm', 'ammo556', 'stim',
];

function clampZoneLevel(lv: unknown): 1 | 2 | 3 {
  const n = Number(lv);
  if (n >= 3) return 3;
  if (n >= 2) return 2;
  return 1;
}

export function createDefaultForecourtState(): ForecourtState {
  return {
    defenseLevel: 1,
    loadingLevel: 1,
    vehicleLevel: 1,
    caravanDocked: true,
    caravanStaySec: FORECOURT_CONFIG.loading.staySecByLevel[1],
    caravanEtaSec: 0,
    caravanAutoSupply: true,
    caravanThresholdPct: 45,
    caravanAutoItems: ['food', 'water', 'rawFood', 'ammo9mm'],
    lastAutoSupplyText: '待命 · 低于阈值将自动采购',
    totalDeliveries: 0,
    totalCapsSpent: 0,
  };
}

export function ensureForecourtState(state: GameState): ForecourtState {
  const def = createDefaultForecourtState();
  const raw = state.forecourt;
  if (!raw || typeof raw !== 'object') {
    state.forecourt = def;
    return def;
  }
  const fc: ForecourtState = {
    defenseLevel: clampZoneLevel(raw.defenseLevel),
    loadingLevel: clampZoneLevel(raw.loadingLevel),
    vehicleLevel: clampZoneLevel(raw.vehicleLevel),
    caravanDocked: typeof raw.caravanDocked === 'boolean' ? raw.caravanDocked : def.caravanDocked,
    caravanStaySec: typeof raw.caravanStaySec === 'number' && Number.isFinite(raw.caravanStaySec) ? Math.max(0, raw.caravanStaySec) : def.caravanStaySec,
    caravanEtaSec: typeof raw.caravanEtaSec === 'number' && Number.isFinite(raw.caravanEtaSec) ? Math.max(0, raw.caravanEtaSec) : def.caravanEtaSec,
    caravanAutoSupply: typeof raw.caravanAutoSupply === 'boolean' ? raw.caravanAutoSupply : def.caravanAutoSupply,
    caravanThresholdPct: typeof raw.caravanThresholdPct === 'number' && Number.isFinite(raw.caravanThresholdPct)
      ? Math.max(15, Math.min(85, Math.round(raw.caravanThresholdPct)))
      : def.caravanThresholdPct,
    caravanAutoItems: Array.isArray(raw.caravanAutoItems)
      ? raw.caravanAutoItems.filter((k): k is ForecourtAutoItemKey => VALID_FORECOURT_AUTO_KEYS.includes(k as ForecourtAutoItemKey))
      : [...def.caravanAutoItems],
    lastAutoSupplyText: typeof raw.lastAutoSupplyText === 'string' && raw.lastAutoSupplyText ? raw.lastAutoSupplyText : def.lastAutoSupplyText,
    totalDeliveries: typeof raw.totalDeliveries === 'number' && Number.isFinite(raw.totalDeliveries) ? Math.max(0, Math.floor(raw.totalDeliveries)) : 0,
    totalCapsSpent: typeof raw.totalCapsSpent === 'number' && Number.isFinite(raw.totalCapsSpent) ? Math.max(0, Math.floor(raw.totalCapsSpent)) : 0,
    discountPct: typeof raw.discountPct === 'number' && Number.isFinite(raw.discountPct) ? Math.max(0, Math.min(50, raw.discountPct)) : 0,
    discountTimerSec: typeof raw.discountTimerSec === 'number' && Number.isFinite(raw.discountTimerSec) ? Math.max(0, raw.discountTimerSec) : 0,
  };
  if (fc.caravanDocked && fc.caravanStaySec <= 0) {
    fc.caravanStaySec = FORECOURT_CONFIG.loading.staySecByLevel[fc.loadingLevel];
  } else if (!fc.caravanDocked && fc.caravanEtaSec <= 0) {
    fc.caravanEtaSec = FORECOURT_CONFIG.loading.etaSecByLevel[fc.loadingLevel];
  }
  state.forecourt = fc;
  return fc;
}

export function getForecourtUpgradeCost(zone: ForecourtZoneId, level: number): number | null {
  const nextLv = Math.floor(level) + 1;
  if (nextLv > 3) return null;
  return FORECOURT_CONFIG[zone].upgradeCost[nextLv] ?? null;
}

export function getForecourtDefenseBonus(fc: ForecourtState | null | undefined) {
  const lv = clampZoneLevel(fc?.defenseLevel ?? 1);
  return {
    level: lv,
    raiderDmgReduction: FORECOURT_CONFIG.defense.raiderDmgReductionByLevel[lv] ?? 0.15,
    autoInterceptDps: FORECOURT_CONFIG.defense.autoInterceptDpsByLevel[lv] ?? 1.8,
  };
}

export function getForecourtVehicleBonus(fc: ForecourtState | null | undefined) {
  const lv = clampZoneLevel(fc?.vehicleLevel ?? 1);
  return {
    level: lv,
    speedMult: FORECOURT_CONFIG.vehicle.speedMultByLevel[lv] ?? 1.15,
    returnSpeedMult: FORECOURT_CONFIG.vehicle.returnSpeedMultByLevel[lv] ?? 1.15,
    capsBonusMult: FORECOURT_CONFIG.vehicle.capsBonusMultByLevel[lv] ?? 1.10,
  };
}

export interface CaravanOfferQuote {
  id: ForecourtAutoItemKey;
  label: string;
  amount: number;
  cost: number;
  target: 'resource' | 'material' | 'item';
  key: ForecourtAutoItemKey;
}

export function getCaravanOfferList(fc: ForecourtState | null | undefined): CaravanOfferQuote[] {
  const lv = clampZoneLevel(fc?.loadingLevel ?? 1);
  let disc = FORECOURT_CONFIG.loading.discountByLevel[lv] ?? 1.0;
  if ((fc?.discountTimerSec ?? 0) > 0 && (fc?.discountPct ?? 0) > 0) {
    disc *= Math.max(0.5, 1 - (fc?.discountPct ?? 0) / 100);
  }
  const amtMult = FORECOURT_CONFIG.loading.amountMultByLevel[lv] ?? 1.0;
  return FORECOURT_CONFIG.offers.map(o => ({
    id: o.id,
    label: o.label,
    amount: Math.max(1, Math.round(o.baseAmount * amtMult)),
    cost: Math.max(10, Math.round(o.baseCost * disc)),
    target: o.target,
    key: o.key,
  }));
}

export function getCaravanItemStock(
  state: GameState,
  id: ForecourtAutoItemKey,
  maxRes: { food: number; water: number },
  maxMat: InventoryMaterials,
): { cur: number; max: number; ratio: number } {
  const mat = ensureMaterials(state);
  if (id === 'food') {
    const max = Math.max(1, maxRes.food);
    return { cur: state.food || 0, max, ratio: (state.food || 0) / max };
  }
  if (id === 'water') {
    const max = Math.max(1, maxRes.water);
    return { cur: state.water || 0, max, ratio: (state.water || 0) / max };
  }
  if (id === 'rawFood') {
    const max = Math.max(1, maxMat.rawFood);
    return { cur: mat.rawFood || 0, max, ratio: (mat.rawFood || 0) / max };
  }
  if (id === 'ammo9mm') {
    const max = Math.max(1, maxMat.ammo9mm);
    return { cur: mat.ammo9mm || 0, max, ratio: (mat.ammo9mm || 0) / max };
  }
  if (id === 'ammo556') {
    const max = Math.max(1, maxMat.ammo556);
    return { cur: mat.ammo556 || 0, max, ratio: (mat.ammo556 || 0) / max };
  }
  const stimMax = 12;
  return { cur: state.stim || 0, max: stimMax, ratio: (state.stim || 0) / stimMax };
}

export function purchaseCaravanOffer(
  state: GameState,
  itemId: ForecourtAutoItemKey,
  maxRes: { food: number; water: number },
  maxMat: InventoryMaterials,
): { ok: boolean; reason?: string; label?: string; amount: number; cost: number } {
  const fc = ensureForecourtState(state);
  if (!fc.caravanDocked) {
    return { ok: false, reason: '商队仍在途中，尚未停靠装卸区', amount: 0, cost: 0 };
  }
  const offer = getCaravanOfferList(fc).find(o => o.id === itemId);
  if (!offer) {
    return { ok: false, reason: '未知补给项目', amount: 0, cost: 0 };
  }
  if ((state.caps || 0) < offer.cost) {
    return { ok: false, reason: `瓶盖不足（需要 ${offer.cost}）`, amount: 0, cost: offer.cost };
  }
  const stock = getCaravanItemStock(state, itemId, maxRes, maxMat);
  if (stock.cur >= stock.max - 0.01 && itemId !== 'stim') {
    return { ok: false, reason: `${offer.label}已满仓`, amount: 0, cost: offer.cost };
  }

  const mat = ensureMaterials(state);
  let gained = offer.amount;
  if (itemId === 'food') {
    const prev = state.food || 0;
    state.food = Math.min(maxRes.food, prev + offer.amount);
    gained = Math.round(state.food - prev);
  } else if (itemId === 'water') {
    const prev = state.water || 0;
    state.water = Math.min(maxRes.water, prev + offer.amount);
    gained = Math.round(state.water - prev);
  } else if (itemId === 'rawFood') {
    const prev = mat.rawFood || 0;
    mat.rawFood = Math.min(maxMat.rawFood, prev + offer.amount);
    gained = Math.round(mat.rawFood - prev);
  } else if (itemId === 'ammo9mm') {
    const prev = mat.ammo9mm || 0;
    mat.ammo9mm = Math.min(maxMat.ammo9mm, prev + offer.amount);
    gained = Math.round(mat.ammo9mm - prev);
  } else if (itemId === 'ammo556') {
    const prev = mat.ammo556 || 0;
    mat.ammo556 = Math.min(maxMat.ammo556, prev + offer.amount);
    gained = Math.round(mat.ammo556 - prev);
  } else {
    state.stim = (state.stim || 0) + offer.amount;
    gained = offer.amount;
  }

  state.caps = Math.max(0, (state.caps || 0) - offer.cost);
  fc.totalDeliveries += 1;
  fc.totalCapsSpent += offer.cost;
  return { ok: true, label: offer.label, amount: gained, cost: offer.cost };
}

export function runCaravanAutoSupply(
  state: GameState,
  maxRes: { food: number; water: number },
  maxMat: InventoryMaterials,
): Array<{ id: ForecourtAutoItemKey; label: string; amount: number; cost: number }> {
  const fc = ensureForecourtState(state);
  if (!fc.caravanDocked || !fc.caravanAutoSupply || !fc.caravanAutoItems.length) return [];
  const threshold = fc.caravanThresholdPct / 100;
  const offers = getCaravanOfferList(fc);
  const bought: Array<{ id: ForecourtAutoItemKey; label: string; amount: number; cost: number }> = [];

  // Prioritize lowest fill ratio first so critical shortages always get refilled first
  const candidates = fc.caravanAutoItems
    .map(id => ({ id, stock: getCaravanItemStock(state, id, maxRes, maxMat), offer: offers.find(o => o.id === id) }))
    .filter(x => x.offer && x.stock.ratio < threshold)
    .sort((a, b) => a.stock.ratio - b.stock.ratio);

  for (const c of candidates) {
    if (!c.offer || (state.caps || 0) < c.offer.cost) continue;
    const res = purchaseCaravanOffer(state, c.id, maxRes, maxMat);
    if (res.ok && res.amount > 0) {
      bought.push({ id: c.id, label: res.label || c.offer.label, amount: res.amount, cost: res.cost });
    }
  }
  if (bought.length && state.forecourt) {
    state.forecourt.lastAutoSupplyText = bought.map(b => `${b.label}+${b.amount}`).join(' · ');
  }
  return bought;
}

export function stepForecourtCaravan(
  state: GameState,
  dtSec: number,
  maxRes: { food: number; water: number },
  maxMat: InventoryMaterials,
): {
  arrived: boolean;
  departed: boolean;
  autoPurchased: Array<{ id: ForecourtAutoItemKey; label: string; amount: number; cost: number }>;
} {
  const fc = ensureForecourtState(state);
  const result = {
    arrived: false,
    departed: false,
    autoPurchased: [] as Array<{ id: ForecourtAutoItemKey; label: string; amount: number; cost: number }>,
  };
  if (dtSec <= 0) return result;
  if ((fc.discountTimerSec ?? 0) > 0) {
    fc.discountTimerSec = Math.max(0, (fc.discountTimerSec ?? 0) - dtSec);
    if (fc.discountTimerSec <= 0) fc.discountPct = 0;
  }

  if (fc.caravanDocked) {
    fc.caravanStaySec -= dtSec;
    if (fc.caravanStaySec <= 0) {
      fc.caravanDocked = false;
      fc.caravanStaySec = 0;
      fc.caravanEtaSec = FORECOURT_CONFIG.loading.etaSecByLevel[fc.loadingLevel];
      result.departed = true;
    }
  } else {
    fc.caravanEtaSec -= dtSec;
    if (fc.caravanEtaSec <= 0) {
      fc.caravanDocked = true;
      fc.caravanEtaSec = 0;
      fc.caravanStaySec = FORECOURT_CONFIG.loading.staySecByLevel[fc.loadingLevel];
      result.arrived = true;
      result.autoPurchased = runCaravanAutoSupply(state, maxRes, maxMat);
    }
  }
  return result;
}

export const MANUAL_AUTO_COLLECT_SEC = 5;

export function stepManualRoomAutoCollect(room: RoomState | null | undefined, dtSec: number): boolean {
  if (!room || !room.ready || room.incident) return false;
  if (room.type === 'power' || room.type === 'water' || room.type === 'diner') return false;
  if (dtSec <= 0) return (Number(room.readyElapsed) || 0) >= MANUAL_AUTO_COLLECT_SEC;
  const nextElapsed = (Number(room.readyElapsed) || 0) + dtSec;
  room.readyElapsed = nextElapsed;
  return nextElapsed >= MANUAL_AUTO_COLLECT_SEC;
}

export function ensureVaultTempState(state: Pick<GameState, 'tempC'>): number {
  if (typeof state.tempC !== 'number' || !Number.isFinite(state.tempC)) {
    state.tempC = VAULT_TEMP_CONFIG.initialTempC;
  }
  return Math.max(VAULT_TEMP_CONFIG.minTempC, Math.min(VAULT_TEMP_CONFIG.maxTempC, state.tempC));
}

export function getVaultTempStatus(tempC: number): {
  zone: 'cold' | 'comfort' | 'hot';
  label: string;
  happyPenalty: number;
  prodMult: number;
} {
  const t = Number.isFinite(tempC) ? tempC : VAULT_TEMP_CONFIG.initialTempC;
  if (t < 16) {
    return { zone: 'cold', label: '严寒预警', happyPenalty: 8, prodMult: 0.88 };
  }
  if (t < VAULT_TEMP_CONFIG.comfortMinC) {
    return { zone: 'cold', label: '偏冷', happyPenalty: 3, prodMult: 0.95 };
  }
  if (t > 28) {
    return { zone: 'hot', label: '高温预警', happyPenalty: 8, prodMult: 0.88 };
  }
  if (t > VAULT_TEMP_CONFIG.comfortMaxC) {
    return { zone: 'hot', label: '偏热', happyPenalty: 3, prodMult: 0.95 };
  }
  return { zone: 'comfort', label: '舒适恒温', happyPenalty: 0, prodMult: 1.0 };
}

export function stepVaultTemperature(
  state: GameState,
  dtSec: number,
  opts?: {
    phase?: string;
    rooms?: readonly RoomState[];
    dwellers?: readonly DwellerState[];
    poweredRoomIds?: ReadonlySet<number>;
  },
): { tempC: number; hvacMode: 'standby' | 'heating' | 'cooling' } {
  let tempC = ensureVaultTempState(state);
  const rooms = opts?.rooms ?? state.rooms ?? [];
  const dwellers = opts?.dwellers ?? state.dwellers ?? [];
  const poweredSet = opts?.poweredRoomIds;
  const hvacRooms = rooms.filter(r => r.type === 'hvac');
  const activeHvacs = hvacRooms.filter(r => !r.manualOff && !r.incident && (!poweredSet || poweredSet.has(r.id)));

  if (dtSec > 0) {
    const phase = opts?.phase ?? 'day';
    const ambientDriftPerHour =
      phase === 'night' ? -2.2 : phase === 'evening' ? -0.9 : phase === 'morning' ? -0.4 : 1.0;

    let heatGainPerHour = 0;
    for (const r of rooms) {
      if (r.manualOff) continue;
      if (poweredSet && !poweredSet.has(r.id)) continue;
      const w = Math.max(1, r.width || 1);
      if (r.type === 'mining') heatGainPerHour += 1.45 * w * (r.mode === 'overheat' ? 1.5 : 1.0);
      else if (r.type === 'datacenter') heatGainPerHour += 1.05 * w * (r.mode === 'overload' ? 1.4 : 1.0);
      else if (r.type === 'power') heatGainPerHour += 0.55 * w;
      else if (r.type === 'workshop') heatGainPerHour += 0.45 * w;
    }

    let hvacCapacity = 0;
    let forcedMode: 'heating' | 'cooling' | null = null;
    for (const hr of activeHvacs) {
      const ov = hr.hvacOverride;
      if (ov === 'heating' || ov === 'cooling') forcedMode = ov;
      const workers = dwellers.filter(d => d.status === 'vault' && d.roomId === hr.id && !d.downed && !d.detained);
      const iSum = workers.reduce((s, d) => s + effStat(d, 'I'), 0);
      const widthMult = HARDCORE_WIDTH_PROD_MULT[hr.width || 1] ?? (hr.width || 1);
      const lvMult = 1 + Math.max(0, (hr.level || 1) - 1) * 0.45;
      hvacCapacity += (3.8 + iSum * 0.35) * widthMult * lvMult;
    }

    let hvacDeltaPerHour = 0;
    if (hvacCapacity > 0) {
      if (forcedMode === 'heating') {
        hvacDeltaPerHour = hvacCapacity;
      } else if (forcedMode === 'cooling') {
        hvacDeltaPerHour = -hvacCapacity;
      } else {
        const diff = VAULT_TEMP_CONFIG.targetTempC - tempC;
        if (tempC < VAULT_TEMP_CONFIG.comfortMinC + 0.5) {
          hvacDeltaPerHour = hvacCapacity * Math.min(1, Math.max(0.25, Math.abs(diff) / 4));
        } else if (tempC > VAULT_TEMP_CONFIG.comfortMaxC - 0.5) {
          hvacDeltaPerHour = -hvacCapacity * Math.min(1, Math.max(0.25, Math.abs(diff) / 4));
        } else if (Math.abs(diff) > 0.6) {
          hvacDeltaPerHour = Math.sign(diff) * hvacCapacity * 0.35;
        }
      }
    }

    const totalDeltaPerHour = ambientDriftPerHour + heatGainPerHour + hvacDeltaPerHour;
    tempC = Math.max(
      VAULT_TEMP_CONFIG.minTempC,
      Math.min(VAULT_TEMP_CONFIG.maxTempC, tempC + (totalDeltaPerHour / HOUR_DURATION_SEC) * dtSec),
    );
    state.tempC = Math.round(tempC * 100) / 100;
  }

  let hvacMode: 'standby' | 'heating' | 'cooling' = 'standby';
  if (activeHvacs.length > 0) {
    const manualOv = activeHvacs.find(r => r.hvacOverride === 'heating' || r.hvacOverride === 'cooling')?.hvacOverride;
    if (manualOv === 'heating' || manualOv === 'cooling') {
      hvacMode = manualOv;
    } else if (tempC < VAULT_TEMP_CONFIG.comfortMinC + 0.6) {
      hvacMode = 'heating';
    } else if (tempC > VAULT_TEMP_CONFIG.comfortMaxC - 0.6) {
      hvacMode = 'cooling';
    }
  }
  for (const hr of hvacRooms) {
    if (hr.manualOff || hr.incident || (poweredSet && !poweredSet.has(hr.id))) {
      hr.mode = 'standby';
    } else if (hr.hvacOverride === 'heating' || hr.hvacOverride === 'cooling') {
      hr.mode = hr.hvacOverride;
    } else {
      hr.mode = hvacMode;
    }
  }

  return { tempC: state.tempC ?? tempC, hvacMode };
}

export function applyPostIncidentRoomDamage(
  room: RoomState | null | undefined,
  incType: IncidentType | string,
  isElite = false,
): { damaged: boolean; hpLoss: number; hp: number; maxHp: number } {
  if (!room || room.type === 'door' || room.type === 'elevator') {
    const maxHp = room?.maxHp ?? 100;
    return { damaged: false, hpLoss: 0, hp: room?.hp ?? maxHp, maxHp };
  }
  const maxHp = typeof room.maxHp === 'number' && room.maxHp > 0 ? room.maxHp : 100;
  room.maxHp = maxHp;
  const curHp = typeof room.hp === 'number' && Number.isFinite(room.hp) ? room.hp : maxHp;
  const baseLoss = incType === 'fire' ? 36 : incType === 'roach' ? 24 : 30;
  const hpLoss = baseLoss + (isElite ? 16 : 0);
  const nextHp = Math.max(15, curHp - hpLoss);
  room.hp = nextHp;
  room.damaged = nextHp < maxHp;
  return { damaged: room.damaged, hpLoss, hp: nextHp, maxHp };
}

export function getRoomDamageEfficiencyMult(
  room: Pick<RoomState, 'hp' | 'maxHp' | 'damaged'> | null | undefined,
): number {
  if (!room || !room.damaged) return 1.0;
  const maxHp = typeof room.maxHp === 'number' && room.maxHp > 0 ? room.maxHp : 100;
  const hp = typeof room.hp === 'number' && Number.isFinite(room.hp) ? room.hp : maxHp;
  return Math.max(0.45, Math.min(1.0, hp / maxHp));
}

export function stepRoomRepair(
  room: RoomState | null | undefined,
  workers: readonly DwellerState[],
  dtSec: number,
  repairRoomLevel = 1,
): { repaired: boolean; hp: number; maxHp: number } {
  if (!room) return { repaired: false, hp: 100, maxHp: 100 };
  const maxHp = typeof room.maxHp === 'number' && room.maxHp > 0 ? room.maxHp : 100;
  room.maxHp = maxHp;
  if (typeof room.hp !== 'number' || !Number.isFinite(room.hp)) room.hp = maxHp;
  if (!room.damaged && room.hp >= maxHp) {
    room.damaged = false;
    return { repaired: false, hp: room.hp, maxHp };
  }
  if (!workers.length || dtSec <= 0) {
    return { repaired: false, hp: room.hp, maxHp };
  }
  const sSum = workers.reduce((s, d) => s + effStat(d, 'S') + effStat(d, 'I') * 0.4, 0);
  const lvMult = 1 + Math.max(0, repairRoomLevel - 1) * 0.35;
  const repairPerSec = (6.5 + sSum * 1.1) * lvMult;
  room.hp = Math.min(maxHp, room.hp + repairPerSec * dtSec);
  if (room.hp >= maxHp - 0.01) {
    room.hp = maxHp;
    room.damaged = false;
    return { repaired: true, hp: maxHp, maxHp };
  }
  room.damaged = true;
  return { repaired: false, hp: room.hp, maxHp };
}

export function pickNextEmergencyPatrolRoomId(
  rooms: readonly RoomState[],
  currentRoomId: number | null,
  cursorSeed = 0,
): number | null {
  const patrolStops = rooms.filter(r => r.type !== 'elevator' && r.id !== currentRoomId);
  if (patrolStops.length > 0) {
    const idx = Math.abs(Math.floor(cursorSeed)) % patrolStops.length;
    return patrolStops[idx].id;
  }
  const fallback = rooms.find(r => r.type !== 'elevator');
  return fallback ? fallback.id : null;
}

// ==================== PRD v8 PURE HELPERS ====================

export function getRoomBuildCategory(roomTypeId: string): Exclude<BuildCategoryId, 'all'> {
  return ROOM_BUILD_CATEGORY[roomTypeId] ?? 'ops';
}

export function getHardcoreWaterBufferMult(
  day: number | undefined,
  waterRatio?: number,
  waterSavingMode?: boolean,
): { mult: number; inGrace: boolean; savingActive: boolean; label: string } {
  const curDay = Math.max(1, Math.floor(day || 1));
  const inGrace = curDay <= WATER_BUFFER_CONFIG.graceDays;
  const lowWater = typeof waterRatio === 'number' && Number.isFinite(waterRatio) && waterRatio < WATER_BUFFER_CONFIG.autoSaveRatio;
  const savingActive = Boolean(waterSavingMode && lowWater);
  let mult = 1.0;
  if (inGrace) mult *= WATER_BUFFER_CONFIG.graceDrainMult;
  if (savingActive) mult *= WATER_BUFFER_CONFIG.saveModeDrainMult;
  const label = inGrace && savingActive
    ? '稳压缓冲 + 自动节水'
    : inGrace
      ? '新任监督者稳压期'
      : savingActive
        ? '自动节水运行中'
        : '常规供水';
  return { mult, inGrace, savingActive, label };
}

export function pickZombieVariant(
  incType: IncidentType | string,
  isElite: boolean,
  day: number,
  row: number,
  seed = 0,
): ZombieVariant {
  if (isElite) return 'alpha';
  if (incType === 'roach') return 'runner';
  const r = Math.abs(Math.sin(seed * 12.9898 + day * 7.233 + row * 3.17) * 43758.5453) % 1;
  if (row >= 4 && r < 0.34) return 'brute';
  if (day >= 3 && r >= 0.34 && r < 0.62) return 'runner';
  if (r > 0.80 && day >= 2) return 'brute';
  return 'walker';
}

export interface StrataTempSummary {
  loam: number;
  shale: number;
  basalt: number;
  heatIslands: number;
  summaryText: string;
}

export function computeStrataTemps(
  state: GameState,
  phase = 'day',
  poweredRoomIds?: ReadonlySet<number>,
): StrataTempSummary {
  const base = ensureVaultTempState(state);
  const rooms = state.rooms || [];
  let shaleHeat = 0;
  let basaltHeat = 0;
  let heatIslands = 0;
  for (const r of rooms) {
    if (r.manualOff) continue;
    if (poweredRoomIds && !poweredRoomIds.has(r.id)) continue;
    if (r.type !== 'mining' && r.type !== 'datacenter') continue;
    heatIslands += 1;
    const z = getStrataForRow(r.row || 1).zone;
    const boost = r.mode === 'overheat' || r.mode === 'overload' ? 1.45 : 1.0;
    const delta = (r.type === 'mining' ? 1.6 : 1.1) * Math.max(1, r.width || 1) * boost;
    if (z === 'basalt') basaltHeat += delta;
    else if (z === 'shale') shaleHeat += delta;
    else shaleHeat += delta * 0.35;
  }
  const nightCool = phase === 'night' ? -2.1 : phase === 'evening' ? -1.0 : phase === 'morning' ? -0.4 : 0.4;
  const loam = Math.round(Math.max(10, Math.min(40, base + nightCool)) * 10) / 10;
  const shale = Math.round(Math.max(10, Math.min(42, base + 0.6 + shaleHeat)) * 10) / 10;
  const basalt = Math.round(Math.max(10, Math.min(45, base + 1.8 + basaltHeat)) * 10) / 10;
  const summaryText = `浅土 ${loam.toFixed(1)}° · 页岩 ${shale.toFixed(1)}° · 玄武岩 ${basalt.toFixed(1)}°`;
  return { loam, shale, basalt, heatIslands, summaryText };
}

export function checkStrataMilestone(
  state: GameState,
  row: number,
): { id: string; label: string; caps: number; lunchboxes: number; scrapMetal: number } | null {
  if (!Array.isArray(state.strataMilestones)) state.strataMilestones = [];
  for (const m of STRATA_MILESTONES) {
    if (row >= m.minRow && !state.strataMilestones.includes(m.id)) {
      state.strataMilestones.push(m.id);
      state.caps = (state.caps || 0) + m.caps;
      state.lunchboxes = (state.lunchboxes || 0) + m.lunchboxes;
      const mat = ensureMaterials(state);
      mat.scrapMetal = (mat.scrapMetal || 0) + m.scrapMetal;
      return { id: m.id, label: m.label, caps: m.caps, lunchboxes: m.lunchboxes, scrapMetal: m.scrapMetal };
    }
  }
  return null;
}

export function resolveCaravanEscortOutcome(
  state: GameState,
  won: boolean,
): { capsDelta: number; discountPct: number; stayPenaltySec: number; bonusText: string } {
  const fc = ensureForecourtState(state);
  if (won) {
    state.caps = (state.caps || 0) + CARAVAN_ESCORT_CONFIG.bonusCaps;
    state.lunchboxes = (state.lunchboxes || 0) + 1;
    fc.discountPct = CARAVAN_ESCORT_CONFIG.discountPct;
    fc.discountTimerSec = CARAVAN_ESCORT_CONFIG.discountDurationSec;
    return {
      capsDelta: CARAVAN_ESCORT_CONFIG.bonusCaps,
      discountPct: CARAVAN_ESCORT_CONFIG.discountPct,
      stayPenaltySec: 0,
      bonusText: `护卫赏金 +${CARAVAN_ESCORT_CONFIG.bonusCaps} 瓶盖 · 饭盒 +1 · 商队限时 8 折`,
    };
  }
  const prevStay = fc.caravanStaySec || 0;
  const nextStay = Math.max(8, prevStay - CARAVAN_ESCORT_CONFIG.failStayPenaltySec);
  fc.caravanStaySec = nextStay;
  return {
    capsDelta: 0,
    discountPct: 0,
    stayPenaltySec: Math.round(Math.max(0, prevStay - nextStay)),
    bonusText: '护卫失败，商队提前收摊，未触发额外赏金',
  };
}

export interface ControlPanelQuickActionState {
  canAddWater: boolean;
  waterReason: string;
  canAddDiner: boolean;
  dinerReason: string;
  canShutIndustry: boolean;
  industryReason: string;
  canRecallIdle: boolean;
  idleReason: string;
  activeIndustryCount: number;
  idleCount: number;
}

export function getControlPanelQuickActionState(state: GameState): ControlPanelQuickActionState {
  const rooms = state.rooms || [];
  const dwellers = (state.dwellers || []).filter(d => d.status === 'vault' && !d.downed && !d.detained && !d.medbayPatient);
  const waterRooms = rooms.filter(r => r.type === 'water' && !r.manualOff);
  const dinerRooms = rooms.filter(r => r.type === 'diner' && !r.manualOff);
  const activeIndustry = rooms.filter(r => (r.type === 'mining' || r.type === 'datacenter') && !r.manualOff);
  const freeWaterSlot = waterRooms.some(r => dwellers.filter(d => d.homeRoomId === r.id || d.roomId === r.id).length < (r.width || 1) * 2);
  const freeDinerSlot = dinerRooms.some(r => dwellers.filter(d => d.homeRoomId === r.id || d.roomId === r.id).length < (r.width || 1) * 2);
  const idleDwellers = dwellers.filter(d => {
    if (d.homeRoomId == null) return true;
    const hr = rooms.find(r => r.id === d.homeRoomId);
    return !hr || hr.type === 'quarters' || hr.type === 'storage' || hr.type === 'door';
  });
  const anySpare = dwellers.some(d => {
    const hr = rooms.find(r => r.id === d.homeRoomId);
    return !hr || (hr.type !== 'water' && hr.type !== 'power' && hr.type !== 'medbay');
  });
  return {
    canAddWater: waterRooms.length > 0 && freeWaterSlot && anySpare,
    waterReason: !waterRooms.length ? '暂无净水站' : !freeWaterSlot ? '净水岗已满员' : !anySpare ? '无可用人手' : '',
    canAddDiner: dinerRooms.length > 0 && freeDinerSlot && anySpare,
    dinerReason: !dinerRooms.length ? '暂无食堂' : !freeDinerSlot ? '食堂岗已满员' : !anySpare ? '无可用人手' : '',
    canShutIndustry: activeIndustry.length > 0,
    industryReason: activeIndustry.length === 0 ? '无运行中的高耗工业房' : '',
    canRecallIdle: idleDwellers.length > 0,
    idleReason: idleDwellers.length === 0 ? '当前无闲置居民' : '',
    activeIndustryCount: activeIndustry.length,
    idleCount: idleDwellers.length,
  };
}

/**
 * PRD8-13: Pure visual motion-sensor lighting step (does NOT alter power drain).
 * Rooms turn ON immediately when occupied or exempted (incident / FPS room / selected room).
 * Empty non-exempt rooms dim smoothly after `offDelaySec` (default 5.0s).
 */
export function stepRoomMotionLight(
  room: RoomState | null | undefined,
  occupiedNow: boolean,
  isExempt: boolean,
  dtSec: number,
  isPowered = true,
): { lightOn: boolean; lightLevel: number; lightOffTimer: number } {
  if (!room) return { lightOn: true, lightLevel: 1, lightOffTimer: 0 };
  if (typeof room.lightOn !== 'boolean') room.lightOn = true;
  if (typeof room.lightOffTimer !== 'number' || !Number.isFinite(room.lightOffTimer)) room.lightOffTimer = 0;
  if (typeof room.lightLevel !== 'number' || !Number.isFinite(room.lightLevel)) room.lightLevel = room.lightOn ? 1 : 0;

  if (!isPowered) {
    // Unpowered rooms keep their blackout visuals and never mistakenly illuminate
    room.lightOn = false;
    room.lightOffTimer = MOTION_LIGHT_CONFIG.offDelaySec;
    room.lightLevel = 0;
    return { lightOn: false, lightLevel: 0, lightOffTimer: room.lightOffTimer };
  }

  const dt = Math.max(0, dtSec);
  if (occupiedNow || isExempt) {
    room.lightOn = true;
    room.lightOffTimer = 0;
  } else {
    room.lightOffTimer = Math.min(MOTION_LIGHT_CONFIG.offDelaySec, room.lightOffTimer + dt);
    if (room.lightOffTimer >= MOTION_LIGHT_CONFIG.offDelaySec) {
      room.lightOn = false;
    }
  }

  const target = room.lightOn ? 1 : 0;
  const fadeRate = dt / Math.max(0.05, MOTION_LIGHT_CONFIG.fadeSec);
  if (room.lightLevel < target) {
    room.lightLevel = Math.min(target, room.lightLevel + fadeRate);
  } else if (room.lightLevel > target) {
    room.lightLevel = Math.max(target, room.lightLevel - fadeRate);
  }
  return { lightOn: room.lightOn, lightLevel: room.lightLevel, lightOffTimer: room.lightOffTimer };
}

/**
 * PRD8-14: Independent equipment aging efficiency multiplier (distinct from post-incident `damaged`).
 */
export function getRoomAgingEfficiencyMult(
  room: Pick<RoomState, 'aged'> | null | undefined,
): number {
  return room?.aged ? OPS_MAINT_CONFIG.agedEffMult : 1.0;
}

/**
 * PRD8-14: Professional repair-center worker progression on an aged room.
 */
export function stepRoomAgingMaintenance(
  room: RoomState | null | undefined,
  workers: readonly DwellerState[],
  dtSec: number,
  repairRoomLevel = 1,
): { completed: boolean; prog: number } {
  if (!room || !room.aged) return { completed: false, prog: 0 };
  if (typeof room.agedProg !== 'number' || !Number.isFinite(room.agedProg)) room.agedProg = 0;
  if (!workers.length || dtSec <= 0) return { completed: false, prog: room.agedProg };
  const statSum = workers.reduce((s, d) => s + effStat(d, 'S') + effStat(d, 'I') * 0.5, 0);
  const lvMult = 1 + Math.max(0, repairRoomLevel - 1) * 0.35;
  const rate = (OPS_MAINT_CONFIG.agedRepairBasePerSec + statSum * OPS_MAINT_CONFIG.agedRepairPerStatSec) * lvMult;
  room.agedProg = Math.min(100, room.agedProg + rate * dtSec);
  if (room.agedProg >= 100 - 0.01) {
    room.aged = false;
    room.agedProg = 0;
    room.manualMaintCd = 0;
    return { completed: true, prog: 0 };
  }
  return { completed: false, prog: room.agedProg };
}

/**
 * PRD8-14: Free slower manual maintenance fallback when no Repair Center is built.
 */
export function applyManualMaintainStep(
  room: RoomState | null | undefined,
): { ok: boolean; completed: boolean; prog: number; cooldownSec: number } {
  if (!room || !room.aged) {
    return { ok: false, completed: false, prog: 0, cooldownSec: 0 };
  }
  if ((room.manualMaintCd || 0) > 0.01) {
    return { ok: false, completed: false, prog: room.agedProg || 0, cooldownSec: room.manualMaintCd || 0 };
  }
  const nextProg = Math.min(100, (room.agedProg || 0) + OPS_MAINT_CONFIG.manualMaintStepProg);
  room.agedProg = nextProg;
  if (nextProg >= 100) {
    room.aged = false;
    room.agedProg = 0;
    room.manualMaintCd = 0;
    return { ok: true, completed: true, prog: 0, cooldownSec: 0 };
  }
  room.manualMaintCd = OPS_MAINT_CONFIG.manualMaintCooldownSec;
  return { ok: true, completed: false, prog: nextProg, cooldownSec: room.manualMaintCd };
}

/**
 * PRD8-14: Comfort/happiness penalty when a room accumulates >= 2 household trash units.
 */
export function getRoomTrashHappinessPenalty(
  room: Pick<RoomState, 'trashCount'> | null | undefined,
): number {
  const cnt = Math.max(0, Math.floor(room?.trashCount || 0));
  return cnt >= OPS_MAINT_CONFIG.trashHappyPenaltyThreshold ? OPS_MAINT_CONFIG.trashHappyPenalty : 0;
}

/**
 * PRD8-14: Free slower manual trash cleanup fallback (1 unit per click, lower scrap yield).
 */
export function applyManualCleanTrashStep(
  state: GameState,
  room: RoomState | null | undefined,
): { ok: boolean; remaining: number; scrapGained: number; cooldownSec: number } {
  if (!room) return { ok: false, remaining: 0, scrapGained: 0, cooldownSec: 0 };
  const cur = Math.max(0, Math.floor(room.trashCount || 0));
  if (cur <= 0) {
    room.trashCount = 0;
    return { ok: false, remaining: 0, scrapGained: 0, cooldownSec: 0 };
  }
  if ((room.manualCleanCd || 0) > 0.01) {
    return { ok: false, remaining: cur, scrapGained: 0, cooldownSec: room.manualCleanCd || 0 };
  }
  room.trashCount = cur - 1;
  room.manualCleanCd = room.trashCount > 0 ? OPS_MAINT_CONFIG.manualCleanCooldownSec : 0;
  const mat = ensureMaterials(state);
  const maxM = getMaxMaterials(state);
  const gain = Math.round(OPS_MAINT_CONFIG.scrapPerTrash * OPS_MAINT_CONFIG.manualCleanScrapMult * 10) / 10;
  mat.wasteScrap = Math.min(maxM.wasteScrap, (mat.wasteScrap || 0) + gain);
  return { ok: true, remaining: room.trashCount, scrapGained: gain, cooldownSec: room.manualCleanCd };
}

/**
 * PRD8-14: Clear all trash in a room (used by Recycling Station workers for full scrap yield).
 */
export function clearRoomTrashByCrew(
  state: GameState,
  room: RoomState | null | undefined,
): { clearedUnits: number; scrapGained: number } {
  if (!room) return { clearedUnits: 0, scrapGained: 0 };
  const units = Math.max(0, Math.min(OPS_MAINT_CONFIG.maxTrashPerRoom, Math.floor(room.trashCount || 0)));
  if (units <= 0) return { clearedUnits: 0, scrapGained: 0 };
  room.trashCount = 0;
  room.manualCleanCd = 0;
  const mat = ensureMaterials(state);
  const maxM = getMaxMaterials(state);
  const gain = Math.round(units * OPS_MAINT_CONFIG.scrapPerTrash * 10) / 10;
  mat.wasteScrap = Math.min(maxM.wasteScrap, (mat.wasteScrap || 0) + gain);
  return { clearedUnits: units, scrapGained: gain };
}

/**
 * Helper to select rooms needing repair-center dispatch: post-incident `damaged` first, then `aged`.
 */
export function pickNextMaintenanceRoomId(rooms: readonly RoomState[]): number | null {
  const dmg = rooms.find(r => r.damaged && !r.incident && r.type !== 'elevator');
  if (dmg) return dmg.id;
  const aged = rooms.find(r => r.aged && !r.incident && r.type !== 'elevator');
  return aged ? aged.id : null;
}

/**
 * Helper to select the dirtiest non-incident room for recycling-center cleanup dispatch.
 */
export function pickNextCleanupRoomId(rooms: readonly RoomState[]): number | null {
  let best: RoomState | null = null;
  for (const r of rooms) {
    if (r.incident || r.type === 'elevator') continue;
    const cnt = Math.max(0, Math.floor(r.trashCount || 0));
    if (cnt <= 0) continue;
    if (!best || cnt > (best.trashCount || 0)) best = r;
  }
  return best ? best.id : null;
}

export type OverlayMode = 'none' | 'temp' | 'power';
export type TempParticleMode = 'none' | 'snow' | 'ember';
export type PowerOverlayKind = 'generator' | 'highLoad' | 'off' | 'standby' | 'normal';

/**
 * PRD9-01: Accurate foot-Y occupancy check matching vault-runtime dw.y assignments
 * (dw.y = groundY + row * cellH - 6), plus relaxed ±6px X margin for fast pass-throughs.
 */
export function isDwellerInRoomFloorBounds(
  dw: { status?: string; downed?: boolean; roomId?: number | null; x?: number; y?: number; worldRow?: number },
  room: Pick<RoomState, 'id' | 'row' | 'col' | 'width'>,
  layout: { x0: number; groundY: number; cellW: number; cellH: number },
): boolean {
  if (!dw || dw.status !== 'vault' || dw.downed) return false;
  if (dw.roomId === room.id) return true;
  if (typeof dw.x !== 'number' || !Number.isFinite(dw.x)) return false;
  const rmX0 = layout.x0 + room.col * layout.cellW - 6;
  const rmX1 = layout.x0 + (room.col + (room.width || 1)) * layout.cellW + 6;
  if (dw.x < rmX0 || dw.x > rmX1) return false;
  if (typeof dw.worldRow === 'number' && Number.isFinite(dw.worldRow) && Math.abs(dw.worldRow - room.row) < 0.35) {
    return true;
  }
  if (typeof dw.y === 'number' && Number.isFinite(dw.y)) {
    const rmFloorY = room.row === 0 ? layout.groundY : layout.groundY + room.row * layout.cellH;
    return Math.abs(dw.y - rmFloorY) <= layout.cellH * 0.25;
  }
  return false;
}

/**
 * PRD9-05: Per-room microclimate temperature combining global tempC, strata zone, and room heat island.
 */
export function computeRoomMicroTemp(
  baseTempC: number,
  room: Pick<RoomState, 'type' | 'row' | 'manualOff' | 'mode'>,
  isPowered = true,
): number {
  const base = Number.isFinite(baseTempC) ? baseTempC : 22;
  const strataZone = getStrataForRow(room.row).zone;
  let delta = strataZone === 'loam' ? -2.2 : (strataZone === 'basalt' ? 3.6 : 0);
  if (isPowered && !room.manualOff) {
    switch (room.type) {
      case 'power': delta += 2.6; break;
      case 'mining': delta += 4.0; break;
      case 'datacenter': delta += room.mode === 'overload' ? 6.5 : 4.6; break;
      case 'workshop': delta += room.mode === 'overdrive' ? 3.2 : 1.9; break;
      case 'diner': delta += 1.2; break;
      case 'water': delta -= 1.6; break;
      case 'hvac': return Math.round((base + (22 - base) * 0.55) * 10) / 10;
      default: break;
    }
  }
  return Math.round((base + delta) * 10) / 10;
}

/**
 * PRD9-05: Smooth Oxygen Not Included-inspired color ramp for temperature overlay.
 */
export function getTempOverlayStyle(tempC: number): { fill: string; border: string; text: string; icon: string } {
  if (tempC < 12) {
    return { fill: 'rgba(14, 116, 144, 0.50)', border: 'rgba(56, 189, 248, 0.85)', text: '#e0f2fe', icon: '❄' };
  }
  if (tempC < 18) {
    return { fill: 'rgba(56, 189, 248, 0.34)', border: 'rgba(125, 211, 252, 0.75)', text: '#f0f9ff', icon: '❄' };
  }
  if (tempC <= 26) {
    return { fill: 'rgba(132, 204, 22, 0.28)', border: 'rgba(163, 230, 53, 0.70)', text: '#ecfccb', icon: '' };
  }
  if (tempC <= 32) {
    return { fill: 'rgba(249, 115, 22, 0.42)', border: 'rgba(251, 146, 60, 0.85)', text: '#ffedd5', icon: '🔥' };
  }
  return { fill: 'rgba(220, 38, 38, 0.52)', border: 'rgba(248, 113, 113, 0.92)', text: '#fee2e2', icon: '🔥' };
}

/**
 * PRD9-05: Classify room for power distribution overlay (never exposes P0-P3 labels).
 */
export function classifyPowerOverlayRoom(
  room: Pick<RoomState, 'type' | 'manualOff'>,
  powerStatus: 'on' | 'manualOff' | 'shed' | 'autoOff' | string,
): PowerOverlayKind {
  if (room.type === 'power') return room.manualOff ? 'off' : 'generator';
  if (powerStatus === 'manualOff' || powerStatus === 'shed' || room.manualOff) {
    return 'off';
  }
  if (powerStatus === 'autoOff') {
    return 'standby';
  }
  if (room.type === 'mining' || room.type === 'datacenter' || room.type === 'workshop') {
    return 'highLoad';
  }
  return 'normal';
}

/**
 * PRD9-06: Determine extreme-temperature edge particle effect mode (dormant in 14-29°C comfort band).
 */
export function getTempParticleMode(tempC: number): TempParticleMode {
  if (!Number.isFinite(tempC)) return 'none';
  if (tempC < TEMP_OVERLAY_CONFIG.snowThresholdC) return 'snow';
  if (tempC > TEMP_OVERLAY_CONFIG.emberThresholdC) return 'ember';
  return 'none';
}









