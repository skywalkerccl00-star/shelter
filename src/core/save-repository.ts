import {
  APP_VERSION,
  BACKUP_KEYS,
  LEGACY_SAVE_KEY,
  PRE_MIGRATION_KEY,
  SAVE_KEY,
  SCHEMA_VERSION,
  SETTINGS_KEY,
} from './config';
import { backfillCodex, ensureForecourtState } from './rules';
import type { BackupSlotInfo, GameState, SaveEnvelope, UserSettings } from '../types/game';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface LoadResult {
  state: GameState;
  source: 'primary' | 'legacy' | 'backup' | 'pre_migration';
  migratedFrom?: number;
}

export interface ImportResult {
  ok: true;
  state: GameState;
  migratedFrom?: number;
}

export interface ImportError {
  ok: false;
  error: string;
}

/** Deterministic FNV-1a 32-bit hex digest for corruption / tamper detection */
export function computeChecksum(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

function isValidStateShape(val: unknown): val is GameState {
  if (!val || typeof val !== 'object') return false;
  const obj = val as Record<string, unknown>;
  return Array.isArray(obj.rooms) && Array.isArray(obj.dwellers) && typeof obj.caps === 'number';
}

export function wrapEnvelope(payload: GameState, savedAt = Date.now()): SaveEnvelope {
  const stamped: GameState = { ...payload, lastSaveTime: savedAt };
  const payloadJson = JSON.stringify(stamped);
  return {
    schemaVersion: SCHEMA_VERSION,
    appVersion: APP_VERSION,
    savedAt,
    checksum: computeChecksum(payloadJson),
    payload: stamped,
  };
}

export function verifyEnvelope(rawText: string): { ok: true; envelope: SaveEnvelope } | { ok: false; error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { ok: false, error: '存档 JSON 格式损坏，无法解析。' };
  }
  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: '存档内容不是有效的对象结构。' };
  }
  const env = parsed as Partial<SaveEnvelope>;
  if (typeof env.schemaVersion !== 'number' || !('payload' in env)) {
    return { ok: false, error: '缺少存档信封字段（schemaVersion / payload）。' };
  }
  if (!isValidStateShape(env.payload)) {
    return { ok: false, error: '存档核心数据结构缺失（rooms / dwellers / caps）。' };
  }
  const expected = computeChecksum(JSON.stringify(env.payload));
  if (env.checksum !== expected) {
    return { ok: false, error: '存档校验摘要不匹配，文件可能已损坏或被修改。' };
  }
  return { ok: true, envelope: env as SaveEnvelope };
}

/**
 * Migrate legacy (v3) or older SaveEnvelope payloads forward to SCHEMA_VERSION (v4).
 */
export function migrateSaveState(rawState: unknown, fromVersion: number): GameState {
  const s = structuredClone(rawState) as GameState;

  // v3 -> v4 normalization
  if (fromVersion < 4) {
    // Strip removed quarters breeding progress from rooms
    for (const r of s.rooms) {
      if ('breedProg' in r) delete r.breedProg;
    }
    // Ensure new P2 fields exist on dwellers
    for (const d of s.dwellers) {
      if (typeof d.downed !== 'boolean') d.downed = false;
      if (typeof d.downedTimer !== 'number') d.downedTimer = 0;
      if (!d.pet) d.pet = 'none';
      if (!d.other) d.other = 'none';
      if (typeof d.rad !== 'number') d.rad = 0;
    }
    if (!Array.isArray(s.invWeapons)) s.invWeapons = [];
    if (!Array.isArray(s.invOutfits)) s.invOutfits = [];
    if (!Array.isArray(s.invPets)) s.invPets = ['dog', 'cat'];
    if (!Array.isArray(s.invOthers)) s.invOthers = [];
    if (!Array.isArray(s.unlockedOutposts)) s.unlockedOutposts = [];
    if (typeof s.radaway !== 'number') s.radaway = 3;
    if (typeof s.day !== 'number' || s.day < 1) s.day = 1;
    // Backfill codex from existing owned items & inventory
    backfillCodex(s);
  }

  // v4 -> v5 expansion normalization
  if (fromVersion < 5) {
    if (typeof s.btc !== 'number' || !Number.isFinite(s.btc)) s.btc = 0;
    const mat = (s.materials && typeof s.materials === 'object') ? s.materials : {} as Record<string, unknown>;
    s.materials = {
      rawFood: typeof mat.rawFood === 'number' ? mat.rawFood : 12,
      ammo9mm: typeof mat.ammo9mm === 'number' ? mat.ammo9mm : 24,
      ammo556: typeof mat.ammo556 === 'number' ? mat.ammo556 : 0,
      computeUnit: typeof mat.computeUnit === 'number' ? mat.computeUnit : 0,
      scrapMetal: typeof mat.scrapMetal === 'number' ? mat.scrapMetal : 0,
      recycledPlastic: typeof mat.recycledPlastic === 'number' ? mat.recycledPlastic : 0,
      wasteScrap: typeof mat.wasteScrap === 'number' ? mat.wasteScrap : 0,
    };
    if (!s.radioGacha || typeof s.radioGacha !== 'object') {
      s.radioGacha = {
        totalPulls: 0,
        failStreak: 0,
        rarePityCounter: 0,
        cooldownSec: 0,
        history: [],
      };
    } else if (!Array.isArray(s.radioGacha.history)) {
      s.radioGacha.history = [];
    }
    if (!s.prisonState || typeof s.prisonState !== 'object') {
      s.prisonState = {};
    }
    if (typeof s.btcRate !== 'number' || !Number.isFinite(s.btcRate)) s.btcRate = 120;
    if (typeof s.btcRateDay !== 'number') s.btcRateDay = s.day || 1;
    for (const d of s.dwellers) {
      if (typeof d.detained !== 'boolean') d.detained = false;
      if (typeof d.cleanTimer !== 'number') d.cleanTimer = 0;
    }
    for (const r of s.rooms) {
      if (r.type === 'bathhouse' && typeof r.hygiene !== 'number') r.hygiene = 100;
      if (r.type === 'farm' && typeof r.wilted !== 'boolean') r.wilted = false;
      if (r.type === 'armory' && !r.armoryFocus) r.armoryFocus = 'balanced';
      if (r.type === 'workshop' && !r.craftRecipeId) r.craftRecipeId = 'ammo9mm';
      if (r.type === 'mining' && !r.mode) r.mode = 'full';
      if (r.type === 'datacenter' && !r.mode) r.mode = 'normal';
      if (r.type === 'recycling' && !r.mode) r.mode = 'auto';
    }
  }
  if (typeof s.tempC !== 'number' || !Number.isFinite(s.tempC)) {
    s.tempC = 22;
  }
  for (const r of s.rooms) {
    if (r.type === 'door' && !Array.isArray(r.doorWeapons)) {
      r.doorWeapons = [];
    }
    if (typeof r.maxHp !== 'number' || !Number.isFinite(r.maxHp) || r.maxHp <= 0) r.maxHp = 100;
    if (typeof r.hp !== 'number' || !Number.isFinite(r.hp)) r.hp = r.maxHp;
    if (typeof r.damaged !== 'boolean') r.damaged = r.hp < r.maxHp;
    if (typeof r.aged !== 'boolean') r.aged = false;
    if (typeof r.agedProg !== 'number' || !Number.isFinite(r.agedProg)) r.agedProg = 0;
    if (typeof r.trashCount !== 'number' || !Number.isFinite(r.trashCount)) r.trashCount = 0;
    r.trashCount = Math.max(0, Math.min(3, Math.floor(r.trashCount)));
    if (typeof r.lightOn !== 'boolean') r.lightOn = true;
    if (typeof r.lightOffTimer !== 'number' || !Number.isFinite(r.lightOffTimer)) r.lightOffTimer = 0;
    if (typeof r.lightLevel !== 'number' || !Number.isFinite(r.lightLevel)) r.lightLevel = r.lightOn ? 1 : 0;
    if (r.type === 'emergency' && !r.mode) r.mode = 'patrol';
    if (r.type === 'repair' && !r.mode) r.mode = 'routine';
    if (r.type === 'hvac' && !r.mode) r.mode = 'standby';
  }
  ensureForecourtState(s);
  if (s.forecourt) {
    if (typeof s.forecourt.discountPct !== 'number' || !Number.isFinite(s.forecourt.discountPct)) s.forecourt.discountPct = 0;
    if (typeof s.forecourt.discountTimerSec !== 'number' || !Number.isFinite(s.forecourt.discountTimerSec)) s.forecourt.discountTimerSec = 0;
  }
  if (!Array.isArray(s.strataMilestones)) s.strataMilestones = [];
  if (typeof s.waterSavingMode !== 'boolean') s.waterSavingMode = false;
  backfillCodex(s);

  return s;
}

export class SaveRepository {
  private storage: StorageLike;
  private debounceTimer: ReturnType<typeof setTimeout> | null = null;
  private pendingState: GameState | null = null;
  private lastBackupAt = 0;
  private readonly backupIntervalMs: number;
  private readonly now: () => number;

  constructor(
    storage: StorageLike = typeof window !== 'undefined' ? window.localStorage : createMemoryStorage(),
    options: { backupIntervalMs?: number; now?: () => number } = {},
  ) {
    this.storage = storage;
    this.backupIntervalMs = options.backupIntervalMs ?? 5 * 60 * 1000;
    this.now = options.now ?? (() => Date.now());
  }

  load(): LoadResult | null {
    // 1. Try primary v4 envelope
    const primaryRaw = this.storage.getItem(SAVE_KEY);
    if (primaryRaw) {
      const check = verifyEnvelope(primaryRaw);
      if (check.ok) {
        const { schemaVersion, payload } = check.envelope;
        if (schemaVersion < SCHEMA_VERSION) {
          return {
            state: migrateSaveState(payload, schemaVersion),
            source: 'primary',
            migratedFrom: schemaVersion,
          };
        }
        return { state: payload, source: 'primary' };
      }
    }

    // 2. Try migrating legacy v3 save while retaining a snapshot
    const legacyRaw = this.storage.getItem(LEGACY_SAVE_KEY);
    if (legacyRaw) {
      try {
        const parsed = JSON.parse(legacyRaw);
        if (isValidStateShape(parsed)) {
          if (!this.storage.getItem(PRE_MIGRATION_KEY)) {
            this.storage.setItem(PRE_MIGRATION_KEY, legacyRaw);
          }
          const migrated = migrateSaveState(parsed, 3);
          this.saveImmediate(migrated);
          return { state: migrated, source: 'legacy', migratedFrom: 3 };
        }
      } catch {
        // Fall through to backups
      }
    }

    // 3. Recover from rolling healthy backups (newest valid first)
    const backups = this.listBackups().filter(b => b.valid).sort((a, b) => b.savedAt - a.savedAt);
    for (const b of backups) {
      const restored = this.restoreBackup(b.slot);
      if (restored) {
        return {
          state: restored,
          source: b.slot === PRE_MIGRATION_KEY ? 'pre_migration' : 'backup',
          migratedFrom: b.slot === PRE_MIGRATION_KEY ? 3 : undefined,
        };
      }
    }

    return null;
  }

  saveImmediate(state: GameState, forceBackup = false): boolean {
    this.cancelPending();
    try {
      const nowMs = this.now();
      const env = wrapEnvelope(state, nowMs);
      state.lastSaveTime = nowMs;
      const serialized = JSON.stringify(env);
      const prev = this.storage.getItem(SAVE_KEY);

      this.storage.setItem(SAVE_KEY, serialized);
      // Mirror minimal legacy key absent to avoid stale double-reads; v4 is authoritative.
      if (prev && (forceBackup || nowMs - this.lastBackupAt >= this.backupIntervalMs)) {
        this.rotateBackup(prev);
        this.lastBackupAt = nowMs;
      }
      return true;
    } catch {
      return false;
    }
  }

  scheduleSave(state: GameState, delayMs = 1500): void {
    this.pendingState = state;
    if (this.debounceTimer !== null) return;
    this.debounceTimer = setTimeout(() => {
      const s = this.pendingState;
      this.debounceTimer = null;
      this.pendingState = null;
      if (s) this.saveImmediate(s);
    }, delayMs);
  }

  flush(): boolean {
    if (!this.pendingState) return false;
    const s = this.pendingState;
    return this.saveImmediate(s);
  }

  cancelPending(): void {
    if (this.debounceTimer !== null) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
    this.pendingState = null;
  }

  private rotateBackup(previousPrimaryJson: string): void {
    const bak0 = this.storage.getItem(BACKUP_KEYS[0]);
    if (bak0) this.storage.setItem(BACKUP_KEYS[1], bak0);
    this.storage.setItem(BACKUP_KEYS[0], previousPrimaryJson);
  }

  listBackups(): BackupSlotInfo[] {
    const out: BackupSlotInfo[] = [];
    const inspect = (slot: string, label: string, isLegacy: boolean) => {
      const raw = this.storage.getItem(slot);
      if (!raw) return;
      if (isLegacy) {
        try {
          const parsed = JSON.parse(raw);
          if (isValidStateShape(parsed)) {
            out.push({
              slot,
              label,
              savedAt: Number(parsed.lastSaveTime || 0),
              day: Number(parsed.day || 1),
              caps: Math.round(parsed.caps || 0),
              pop: parsed.dwellers.length,
              valid: true,
            });
            return;
          }
        } catch {
          // invalid
        }
        out.push({ slot, label, savedAt: 0, day: 0, caps: 0, pop: 0, valid: false });
        return;
      }
      const check = verifyEnvelope(raw);
      if (check.ok) {
        const p = check.envelope.payload;
        out.push({
          slot,
          label,
          savedAt: check.envelope.savedAt,
          day: Number(p.day || 1),
          caps: Math.round(p.caps || 0),
          pop: p.dwellers.length,
          valid: true,
        });
      } else {
        out.push({ slot, label, savedAt: 0, day: 0, caps: 0, pop: 0, valid: false });
      }
    };

    inspect(BACKUP_KEYS[0], '自动备份 1（最新）', false);
    inspect(BACKUP_KEYS[1], '自动备份 2（较早）', false);
    inspect(PRE_MIGRATION_KEY, '迁移前原始快照（v3）', true);
    return out;
  }

  restoreBackup(slot: string): GameState | null {
    const raw = this.storage.getItem(slot);
    if (!raw) return null;
    if (slot === PRE_MIGRATION_KEY) {
      try {
        const parsed = JSON.parse(raw);
        if (!isValidStateShape(parsed)) return null;
        return migrateSaveState(parsed, 3);
      } catch {
        return null;
      }
    }
    const check = verifyEnvelope(raw);
    if (!check.ok) return null;
    const migrated =
      check.envelope.schemaVersion < SCHEMA_VERSION
        ? migrateSaveState(check.envelope.payload, check.envelope.schemaVersion)
        : check.envelope.payload;
    return migrated;
  }

  exportJson(state: GameState): string {
    return JSON.stringify(wrapEnvelope(state, this.now()), null, 2);
  }

  importJson(text: string): ImportResult | ImportError {
    const check = verifyEnvelope(text);
    if (check.ok) {
      const fromVer = check.envelope.schemaVersion;
      if (fromVer > SCHEMA_VERSION) {
        return { ok: false, error: `该存档来自更高版本（v${fromVer}），当前客户端无法安全导入。` };
      }
      const migrated =
        fromVer < SCHEMA_VERSION
          ? migrateSaveState(check.envelope.payload, fromVer)
          : check.envelope.payload;
      return { ok: true, state: migrated, migratedFrom: fromVer < SCHEMA_VERSION ? fromVer : undefined };
    }

    // Also allow importing a raw legacy v3 JSON export gracefully
    try {
      const parsed = JSON.parse(text);
      if (isValidStateShape(parsed) && !('checksum' in parsed)) {
        return { ok: true, state: migrateSaveState(parsed, 3), migratedFrom: 3 };
      }
    } catch {
      // fall through
    }
    return { ok: false, error: check.error };
  }

  clearAll(): void {
    this.cancelPending();
    this.storage.removeItem(SAVE_KEY);
    this.storage.removeItem(LEGACY_SAVE_KEY);
  }

  loadSettings(): UserSettings {
    try {
      const raw = this.storage.getItem(SETTINGS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<UserSettings>;
        const tier = parsed.qualityTier;
        const validTier = tier === 'auto' || tier === 'low' || tier === 'medium' || tier === 'high' ? tier : 'auto';
        const style = parsed.characterStyle;
        const validStyle = style === 'anime' || style === 'chibi' ? style : 'chibi';
        return { qualityTier: validTier, characterStyle: validStyle, muted: Boolean(parsed.muted) };
      }
    } catch {
      // ignore
    }
    return { qualityTier: 'auto', characterStyle: 'chibi', muted: false };
  }

  saveSettings(settings: UserSettings): void {
    try {
      this.storage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // ignore quota errors
    }
  }
}

export function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: k => map.get(k) ?? null,
    setItem: (k, v) => { map.set(k, v); },
    removeItem: k => { map.delete(k); },
  };
}
