// Pure 24-hour game clock & Oxygen-Not-Included-style dweller schedule engine

export type ScheduleActivity = 'work' | 'eat' | 'bathe' | 'rest' | 'sleep';

export interface ScheduleActivityMeta {
  id: ScheduleActivity;
  label: string;
  short: string;
  icon: string;
  color: string;
  bg: string;
  desc: string;
}

export interface ScheduleDef {
  id: string;
  name: string;
  /** Length-24 array indexed by clock hour 0..23 */
  blocks: ScheduleActivity[];
  builtin?: boolean;
  /** Optional designated diner room ID for 'eat' blocks */
  preferredDinerId?: number | null;
  /** Optional designated bathhouse room ID for 'bathe' blocks */
  preferredBathhouseId?: number | null;
  /** Optional designated quarters room ID for 'sleep'/'rest' blocks */
  preferredQuartersId?: number | null;
}

export const DAY_DURATION_SEC = 720; // 12 real minutes per 24h cycle at 1x speed
export const HOUR_DURATION_SEC = DAY_DURATION_SEC / 24; // 30 real seconds per game hour
export const MINUTE_DURATION_SEC = HOUR_DURATION_SEC / 60; // 0.5 real seconds per game minute
export const ROUTINE_BUFF_DURATION_SEC = 560; // ~18.7 game hours after eating/sleeping
export const MEAL_GRACE_SEC = HOUR_DURATION_SEC; // 1 game hour grace period to arrive at diner
export const FED_EFFICIENCY_BONUS = 0.10;
export const RESTED_EFFICIENCY_BONUS = 0.12;

export function computeRoutineEfficiencyMult(fedTimer?: number, restedTimer?: number): number {
  let mult = 1;
  if ((fedTimer || 0) > 0) mult += FED_EFFICIENCY_BONUS;
  if ((restedTimer || 0) > 0) mult += RESTED_EFFICIENCY_BONUS;
  return Math.round(mult * 100) / 100;
}

export interface GameClockInfo {
  hour: number;
  minute: number;
  hourFloat: number;
  text: string;
  phase: 'morning' | 'day' | 'evening' | 'night';
  phaseLabel: string;
  icon: string;
}

export const SCHEDULE_ACTIVITIES: Record<ScheduleActivity, ScheduleActivityMeta> = {
  work: {
    id: 'work',
    label: '工作',
    short: '工',
    icon: '⚒',
    color: '#facc15',
    bg: 'rgba(234, 179, 8, 0.78)',
    desc: '留在分配岗位房间工作，房间内移动不触发自动门。',
  },
  eat: {
    id: 'eat',
    label: '用餐',
    short: '餐',
    icon: '🍖',
    color: '#fb923c',
    bg: 'rgba(249, 115, 22, 0.80)',
    desc: '前往餐厅吃饭，自动开门并可搭乘电梯跨层。',
  },
  bathe: {
    id: 'bathe',
    label: '沐浴',
    short: '浴',
    icon: '♨',
    color: '#2dd4bf',
    bg: 'rgba(20, 184, 166, 0.80)',
    desc: '前往公共浴室洗浴恢复心情与精力，无浴室时在宿舍擦洗。',
  },
  rest: {
    id: 'rest',
    label: '休闲',
    short: '休',
    icon: '🛋',
    color: '#38bdf8',
    bg: 'rgba(14, 165, 233, 0.78)',
    desc: '前往宿舍或休息区放松，可自由串门并恢复心情。',
  },
  sleep: {
    id: 'sleep',
    label: '睡觉',
    short: '睡',
    icon: '🛏',
    color: '#a5b4fc',
    bg: 'rgba(99, 102, 241, 0.80)',
    desc: '返回宿舍睡觉，持续恢复生命值与幸福度。',
  },
};

export const ACTIVITY_ORDER: ScheduleActivity[] = ['work', 'eat', 'bathe', 'rest', 'sleep'];

export function createDefaultSchedules(): ScheduleDef[] {
  // Default schedule: 00-06 sleep, 07 eat, 08-18 work, 19 eat, 20 bathe, 21-22 rest, 23 sleep
  const defaultBlocks: ScheduleActivity[] = Array.from({ length: 24 }, (_, h) => {
    if (h < 7 || h === 23) return 'sleep';
    if (h === 7 || h === 19) return 'eat';
    if (h === 20) return 'bathe';
    if (h >= 21 && h <= 22) return 'rest';
    return 'work';
  });

  // Night shift: 08-14 sleep, 15 eat, 16-02 work, 03 eat, 04 bathe, 05-07 rest
  const nightBlocks: ScheduleActivity[] = Array.from({ length: 24 }, (_, h) => {
    if (h >= 8 && h <= 14) return 'sleep';
    if (h === 15 || h === 3) return 'eat';
    if (h === 4) return 'bathe';
    if (h >= 5 && h <= 7) return 'rest';
    return 'work';
  });

  return [
    { id: 'default', name: '默认作息', blocks: defaultBlocks, builtin: true },
    { id: 'night', name: '夜班作息', blocks: nightBlocks, builtin: true },
  ];
}

export function normalizeSchedule(s: Partial<ScheduleDef> | null | undefined, fallbackId: string, fallbackName: string): ScheduleDef {
  const valid = new Set<ScheduleActivity>(ACTIVITY_ORDER);
  const rawBlocks = Array.isArray(s?.blocks) ? s!.blocks : [];
  const blocks: ScheduleActivity[] = Array.from({ length: 24 }, (_, h) => {
    const b = rawBlocks[h];
    return valid.has(b as ScheduleActivity) ? (b as ScheduleActivity) : 'work';
  });
  return {
    id: typeof s?.id === 'string' && s.id.trim() ? s.id.trim() : fallbackId,
    name: typeof s?.name === 'string' && s.name.trim() ? s.name.trim() : fallbackName,
    blocks,
    builtin: Boolean(s?.builtin),
    preferredDinerId: typeof s?.preferredDinerId === 'number' ? s.preferredDinerId : null,
    preferredBathhouseId: typeof s?.preferredBathhouseId === 'number' ? s.preferredBathhouseId : null,
    preferredQuartersId: typeof s?.preferredQuartersId === 'number' ? s.preferredQuartersId : null,
  };
}

export function ensureSchedules(list: unknown): ScheduleDef[] {
  if (!Array.isArray(list) || list.length === 0) {
    return createDefaultSchedules();
  }
  const normalized = list
    .filter((item): item is Partial<ScheduleDef> => Boolean(item && typeof item === 'object'))
    .map((item, idx) => normalizeSchedule(item, `sched_${idx + 1}`, `作息 ${idx + 1}`));
  return normalized.length > 0 ? normalized : createDefaultSchedules();
}

/**
 * Converts simulation dayTimeSec [0..dayDurationSec) into a 24-hour clock.
 * Aligns sunrise (dayTime=0) to 06:00 so 19:00 lands at dusk and 23:00 at night.
 */
export function dayTimeToClock(dayTimeSec: number, dayDurationSec: number = DAY_DURATION_SEC): GameClockInfo {
  const dur = Math.max(10, dayDurationSec);
  const dp = ((dayTimeSec % dur) + dur) % dur / dur;
  const hourFloat = (6 + dp * 24) % 24;
  const totalMinutes = Math.floor(hourFloat * 60) % (24 * 60);
  const hour = Math.floor(totalMinutes / 60);
  const minute = totalMinutes % 60;
  const text = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;

  let phase: GameClockInfo['phase'];
  let phaseLabel: string;
  let icon: string;
  if (hour >= 6 && hour < 10) {
    phase = 'morning'; phaseLabel = '清晨'; icon = '🌅';
  } else if (hour >= 10 && hour < 18) {
    phase = 'day'; phaseLabel = '白天'; icon = '☀️';
  } else if (hour >= 18 && hour < 22) {
    phase = 'evening'; phaseLabel = '傍晚'; icon = '🌇';
  } else {
    phase = 'night'; phaseLabel = '夜晚'; icon = '🌙';
  }

  return { hour, minute, hourFloat, text, phase, phaseLabel, icon };
}

/** Inverse mapping of dayTimeToClock: sets clock to HH:00 cleanly. */
export function clockHourToDayTime(targetHour: number, dayDurationSec: number = DAY_DURATION_SEC): number {
  const dur = Math.max(10, dayDurationSec);
  const h = ((targetHour % 24) + 24) % 24;
  const dp = ((h - 6 + 24) % 24) / 24;
  return dp * dur;
}

export function getDwellerSchedule(
  schedules: readonly ScheduleDef[],
  scheduleId: string | null | undefined,
): ScheduleDef {
  if (scheduleId) {
    const found = schedules.find(s => s.id === scheduleId);
    if (found) return found;
  }
  return schedules[0] || createDefaultSchedules()[0];
}

export function getActivityAtHour(
  schedules: readonly ScheduleDef[],
  scheduleId: string | null | undefined,
  hour: number,
): ScheduleActivity {
  const sched = getDwellerSchedule(schedules, scheduleId);
  const h = ((Math.floor(hour) % 24) + 24) % 24;
  return sched.blocks[h] || 'work';
}

export interface MinimalScheduleRoom {
  id: number;
  type: string;
  row: number;
  col: number;
  width: number;
  level?: number;
}

export interface ScheduleRoomPrefs {
  preferredDinerId?: number | null;
  preferredBathhouseId?: number | null;
  preferredQuartersId?: number | null;
}

export type ScheduleOccupancyCheck = (
  room: MinimalScheduleRoom,
  role: 'diner' | 'bather' | 'sleep',
) => boolean;

/**
 * Resolves the target room ID for a dweller's current scheduled activity.
 * Honors optional per-schedule preferred diner/bathhouse/quarters before falling back cleanly.
 * When `canOccupy` is provided, full rooms are skipped; if all matching rooms are full,
 * `bathe`/`eat`/`sleep` return null so the dweller waits in place instead of overbooking.
 */
export function resolveTargetRoomForActivity(
  activity: ScheduleActivity,
  rooms: readonly MinimalScheduleRoom[],
  homeRoomId: number | null | undefined,
  fallbackRoomId: number | null | undefined = null,
  prefs?: ScheduleRoomPrefs | null,
  canOccupy?: ScheduleOccupancyCheck | null,
): number | null {
  const byId = (id: number | null | undefined) =>
    id != null ? (rooms.find(r => r.id === id) || null) : null;

  const findPreferredOrFirst = (
    type: 'diner' | 'bathhouse' | 'quarters',
    prefId: number | null | undefined,
    role?: 'diner' | 'bather' | 'sleep',
  ): { room: MinimalScheduleRoom | null; hadAny: boolean } => {
    const candidates = rooms.filter(r => r.type === type);
    if (!candidates.length) return { room: null, hadAny: false };
    const allowed = (r: MinimalScheduleRoom) =>
      !canOccupy || !role ? true : Boolean(canOccupy(r, role));
    if (prefId != null) {
      const pref = candidates.find(r => r.id === prefId);
      if (pref && allowed(pref)) return { room: pref, hadAny: true };
    }
    const open = candidates.find(r => allowed(r)) || null;
    return { room: open, hadAny: true };
  };

  if (activity === 'work') {
    const home = byId(homeRoomId);
    if (home && home.type !== 'elevator') return home.id;
    const fb = byId(fallbackRoomId);
    return fb && fb.type !== 'elevator' ? fb.id : null;
  }

  if (activity === 'eat') {
    const diner = findPreferredOrFirst('diner', prefs?.preferredDinerId, 'diner');
    if (diner.room) return diner.room.id;
    if (diner.hadAny && canOccupy) return null;
    const home = byId(homeRoomId);
    return home ? home.id : null;
  }

  if (activity === 'bathe') {
    const bath = findPreferredOrFirst('bathhouse', prefs?.preferredBathhouseId, 'bather');
    if (bath.room) return bath.room.id;
    if (bath.hadAny && canOccupy) return null;
    const quarters = findPreferredOrFirst('quarters', prefs?.preferredQuartersId, 'sleep');
    if (quarters.room) return quarters.room.id;
    if (quarters.hadAny && canOccupy) return null;
    const home = byId(homeRoomId);
    return home ? home.id : null;
  }

  if (activity === 'sleep') {
    const quarters = findPreferredOrFirst('quarters', prefs?.preferredQuartersId, 'sleep');
    if (quarters.room) return quarters.room.id;
    if (quarters.hadAny && canOccupy) return null;
    const home = byId(homeRoomId);
    return home ? home.id : null;
  }

  // 'rest' prefers quarters (designated or first), then diner (designated or first), then home
  const q = findPreferredOrFirst('quarters', prefs?.preferredQuartersId, 'sleep');
  if (q.room) return q.room.id;
  const diner = findPreferredOrFirst('diner', prefs?.preferredDinerId, 'diner');
  if (diner.room) return diner.room.id;
  const home = byId(homeRoomId);
  return home ? home.id : null;
}

export function createCustomSchedule(existing: readonly ScheduleDef[]): ScheduleDef {
  let n = existing.length + 1;
  while (existing.some(s => s.id === `custom_${n}`)) n++;
  const base = existing[0] ? existing[0].blocks.slice() : createDefaultSchedules()[0].blocks.slice();
  return {
    id: `custom_${n}`,
    name: `作息组 ${n}`,
    blocks: base,
    builtin: false,
  };
}
