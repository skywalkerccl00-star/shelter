import { describe, expect, it } from 'vitest';
import {
  BACKUP_KEYS,
  LEGACY_SAVE_KEY,
  OFFLINE_MAX_SEC,
  PRE_MIGRATION_KEY,
  SAVE_KEY,
  SCHEMA_VERSION,
} from '../core/config';
import { EventBus } from '../core/event-bus';
import { FixedTimestepLoop } from '../core/fixed-loop';
import { createSeededRng } from '../core/rng';
import {
  backfillCodex,
  checkUnlockOutposts,
  getRoomProductionRate,
  getTypeCounterMult,
  resolveOfflineProgress,
  rollIncident,
  updatePowerOnline,
} from '../core/rules';
import {
  SaveRepository,
  computeChecksum,
  createMemoryStorage,
  wrapEnvelope,
} from '../core/save-repository';
import { resolveQualityProfile } from '../render3d/quality';
import { CHARACTER_MANIFEST_SLOTS, CHARACTER_PROFILES, UNIFIED_ACTIONS } from '../render3d/character-style';
import { pickBakedFrameIndex, resolveSpineFrameBudget } from '../runtime/spine-sprite-cache';
import { createRoomWanderState3D, pickYuukaAnimName, stepRoomWander3D } from '../render3d/glb-character';
import type { GameEventMap, GameState } from '../types/game';

function makeSampleState(): GameState {
  return {
    power: 50,
    food: 50,
    water: 50,
    caps: 500,
    stim: 2,
    radaway: 1,
    day: 5,
    lastSaveTime: 1_000_000,
    rooms: [
      { id: 1, type: 'door', row: 0, col: 0, width: 1, level: 1, progress: 0, ready: false, rushRisk: 0, incident: null },
      { id: 2, type: 'power', row: 1, col: 0, width: 2, level: 1, progress: 0, ready: false, rushRisk: 0, incident: null },
      { id: 3, type: 'diner', row: 1, col: 2, width: 1, level: 1, progress: 0, ready: false, rushRisk: 0, incident: null },
    ],
    dwellers: [
      {
        id: 10,
        name: '林默',
        gender: 'M',
        level: 3,
        xp: 0,
        hp: 100,
        maxHp: 100,
        rad: 0,
        happy: 85,
        special: { S: 6, P: 4, E: 5, C: 4, I: 4, A: 5, L: 4 },
        weapon: 'laser',
        outfit: 'eng',
        pet: 'dog',
        other: 'coin',
        status: 'vault',
        roomId: 2,
        downed: false,
        downedTimer: 0,
      },
      {
        id: 11,
        name: '苏晴',
        gender: 'F',
        level: 2,
        xp: 0,
        hp: 100,
        maxHp: 100,
        rad: 0,
        happy: 85,
        special: { S: 3, P: 5, E: 5, C: 4, I: 4, A: 7, L: 5 },
        weapon: 'pistol',
        outfit: 'vault',
        pet: 'none',
        other: 'none',
        status: 'wasteland',
        roomId: null,
        waste: { time: 0, dist: 1.2, caps: 20, stim: 0, radaway: 0, gear: [], logs: [] },
      },
    ],
    invWeapons: ['shotgun'],
    invOutfits: ['lab'],
    invPets: ['cat'],
    invOthers: ['watch'],
    unlockedOutposts: [],
  };
}

describe('FixedTimestepLoop', () => {
  it('produces consistent total simulated time across 30Hz, 60Hz, and 120Hz frame rates', () => {
    const loop30 = new FixedTimestepLoop({ stepSize: 1 / 30 });
    const loop60 = new FixedTimestepLoop({ stepSize: 1 / 30 });
    const loop120 = new FixedTimestepLoop({ stepSize: 1 / 30 });

    let t30 = 0, t60 = 0, t120 = 0;
    for (let i = 0; i < 30; i++) loop30.advance(1 / 30, dt => { t30 += dt; });
    for (let i = 0; i < 60; i++) loop60.advance(1 / 60, dt => { t60 += dt; });
    for (let i = 0; i < 120; i++) loop120.advance(1 / 120, dt => { t120 += dt; });

    expect(t30).toBeCloseTo(1.0, 2);
    expect(Math.abs(t60 - t30)).toBeLessThanOrEqual(1 / 30 + 1e-6);
    expect(Math.abs(t120 - t30)).toBeLessThanOrEqual(1 / 30 + 1e-6);
  });

  it('clamps huge tab-background delta times', () => {
    const loop = new FixedTimestepLoop({ stepSize: 1 / 30, maxFrameDt: 0.05 });
    const steps = loop.advance(60, () => {});
    expect(steps).toBeLessThanOrEqual(2);
  });
});

describe('Core gameplay rules', () => {
  it('applies damage type counter multipliers accurately', () => {
    expect(getTypeCounterMult('量子', 'raider')).toBe(1.35);
    expect(getTypeCounterMult('能量', 'raider')).toBe(1.25);
    expect(getTypeCounterMult('物理', 'roach')).toBe(1.2);
    expect(getTypeCounterMult('物理', 'fire')).toBe(0.9);
  });

  it('enforces power hysteresis thresholds', () => {
    expect(updatePowerOnline(true, 0.4, 180)).toBe(false);
    expect(updatePowerOnline(true, 2.0, 180)).toBe(true);
    expect(updatePowerOnline(false, 10, 180)).toBe(false); // below 8% (14.4)
    expect(updatePowerOnline(false, 16, 180)).toBe(true);  // above 8% (14.4)
  });

  it('excludes downed dwellers from room production rate', () => {
    const s = makeSampleState();
    const powerRoom = s.rooms[1];
    expect(getRoomProductionRate(powerRoom, s.dwellers)).toBeGreaterThan(0);
    s.dwellers[0].downed = true;
    expect(getRoomProductionRate(powerRoom, s.dwellers)).toBe(0);
  });

  it('scales incident difficulty and can spawn elite raiders on day 4+', () => {
    const s = makeSampleState();
    const rng = createSeededRng(42);
    let sawElite = false;
    for (let i = 0; i < 40; i++) {
      const inc = rollIncident(s, s.rooms[0], 'raider', rng);
      expect(inc.maxHp).toBeGreaterThan(95);
      if (inc.elite) {
        sawElite = true;
        expect(inc.bountyCaps).toBeGreaterThan(150);
      }
    }
    expect(sawElite).toBe(true);
  });

  it('caps offline progress at 8 hours, advances wasteland safely, and unlocks outposts', () => {
    const s = makeSampleState();
    const nowMs = s.lastSaveTime! + (OFFLINE_MAX_SEC + 7200) * 1000;
    const rng = createSeededRng(123);
    const report = resolveOfflineProgress(s, nowMs, rng);

    expect(report).not.toBeNull();
    expect(report!.elapsedSec).toBe(OFFLINE_MAX_SEC);
    expect(report!.capped).toBe(true);
    expect(report!.gains.power).toBeGreaterThan(0);
    expect(s.dwellers[1].hp).toBe(100); // zero offline damage
    expect(s.unlockedOutposts.length).toBeGreaterThan(0);
    expect(s.codex?.weapon).toContain('shotgun');
    expect(s.codex?.pet).toContain('cat');
  });

  it('checkUnlockOutposts unlocks milestones idempotently', () => {
    const unlocked: string[] = [];
    expect(checkUnlockOutposts(unlocked, 0.5)).toHaveLength(0);
    expect(checkUnlockOutposts(unlocked, 1.9).map(o => o.id)).toEqual(['shop', 'gas']);
    expect(checkUnlockOutposts(unlocked, 1.9)).toHaveLength(0);
  });

  it('backfillCodex is idempotent', () => {
    const s = makeSampleState();
    backfillCodex(s);
    const len1 = s.codex!.weapon.length;
    backfillCodex(s);
    expect(s.codex!.weapon.length).toBe(len1);
  });
});

describe('SaveRepository persistence pipeline', () => {
  it('migrates legacy v3 saves, strips deprecated breedProg, and keeps pre-migration snapshot', () => {
    const storage = createMemoryStorage();
    const legacy = makeSampleState();
    legacy.rooms[1].breedProg = 0.7;
    delete (legacy as Partial<GameState>).unlockedOutposts;
    delete legacy.dwellers[0].downed;
    storage.setItem(LEGACY_SAVE_KEY, JSON.stringify(legacy));

    const repo = new SaveRepository(storage, { now: () => 5000 });
    const loaded = repo.load();

    expect(loaded).not.toBeNull();
    expect(loaded!.source).toBe('legacy');
    expect(loaded!.migratedFrom).toBe(3);
    expect(loaded!.state.rooms[1].breedProg).toBeUndefined();
    expect(loaded!.state.dwellers[0].downed).toBe(false);
    expect(loaded!.state.codex?.outfit).toContain('lab');
    expect(storage.getItem(PRE_MIGRATION_KEY)).not.toBeNull();
    expect(storage.getItem(SAVE_KEY)).not.toBeNull();
  });

  it('detects tampered checksum and recovers from healthy rolling backup', () => {
    const storage = createMemoryStorage();
    let tick = 1000;
    const repo = new SaveRepository(storage, { backupIntervalMs: 0, now: () => tick });
    const s = makeSampleState();
    repo.saveImmediate(s, true);
    tick = 2000;
    s.caps = 999;
    repo.saveImmediate(s, true);

    expect(storage.getItem(BACKUP_KEYS[0])).not.toBeNull();
    // Corrupt primary save checksum
    const badEnv = wrapEnvelope(s, 3000);
    badEnv.checksum = 'deadbeef';
    storage.setItem(SAVE_KEY, JSON.stringify(badEnv));

    const recovered = repo.load();
    expect(recovered).not.toBeNull();
    expect(recovered!.source).toBe('backup');
    expect(recovered!.state.caps).toBe(500);
  });

  it('round-trips exportJson / importJson and rejects corrupted JSON', () => {
    const repo = new SaveRepository(createMemoryStorage(), { now: () => 9999 });
    const s = makeSampleState();
    const exported = repo.exportJson(s);
    const parsed = JSON.parse(exported);
    expect(parsed.schemaVersion).toBe(SCHEMA_VERSION);
    expect(parsed.checksum).toBe(computeChecksum(JSON.stringify(parsed.payload)));

    const ok = repo.importJson(exported);
    expect(ok.ok).toBe(true);
    if (ok.ok) expect(ok.state.caps).toBe(500);

    const bad = repo.importJson(exported.replace('"caps": 500', '"caps": 999999'));
    expect(bad.ok).toBe(false);
  });
});

describe('EventBus and Quality Profiles', () => {
  it('delivers typed events and supports unsubscribe', () => {
    const bus = new EventBus<GameEventMap>();
    const received: string[] = [];
    const off = bus.on('toast', p => received.push(p.text));
    bus.emit('toast', { text: 'hello' });
    off();
    bus.emit('toast', { text: 'ignored' });
    expect(received).toEqual(['hello']);
  });

  it('forces low-cost profile on software WebGL regardless of high/auto tier', () => {
    const swAuto = resolveQualityProfile('auto', true, 16);
    expect(swAuto.effectiveTier).toBe('low');
    expect(swAuto.shadows).toBe(false);
    expect(swAuto.pixelRatioCap).toBe(1.0);
    expect(swAuto.useAfterDraw).toBe(true);

    const gpuHigh = resolveQualityProfile('high', false, 8);
    expect(gpuHigh.effectiveTier).toBe('high');
    expect(gpuHigh.shadows).toBe(true);
    expect(gpuHigh.pixelRatioCap).toBe(2.0);
    expect(gpuHigh.anisotropy).toBe(8);
  });
});

describe('Anime / Chibi Character Profiles & Settings', () => {
  it('defines distinct anime and chibi proportions and unified action names', () => {
    expect(CHARACTER_PROFILES.anime.targetHeightM).toBeGreaterThan(CHARACTER_PROFILES.chibi.targetHeightM);
    expect(CHARACTER_PROFILES.chibi.headRadius).toBeGreaterThan(CHARACTER_PROFILES.anime.headRadius);
    expect(UNIFIED_ACTIONS).toContain('idle');
    expect(UNIFIED_ACTIONS).toContain('walk');
    expect(UNIFIED_ACTIONS).toContain('attack');
    expect(UNIFIED_ACTIONS).toContain('downed');
  });

  it('defaults and persists UserSettings.characterStyle in SaveRepository', () => {
    const storage = createMemoryStorage();
    const repo = new SaveRepository(storage);
    expect(repo.loadSettings().characterStyle).toBe('anime');

    repo.saveSettings({ qualityTier: 'medium', characterStyle: 'chibi', muted: true });
    expect(repo.loadSettings()).toEqual({ qualityTier: 'medium', characterStyle: 'chibi', muted: true });

    storage.setItem('vault42_settings_v1', JSON.stringify({ qualityTier: 'high', characterStyle: 'invalid' }));
    expect(repo.loadSettings().characterStyle).toBe('anime');
  });

  it('registers separate Spine manifest slots for Seele and Dark Seele', () => {
    expect(CHARACTER_MANIFEST_SLOTS.seele.assets?.spineSkel).toContain('SeeleSpine01.skel');
    expect(CHARACTER_MANIFEST_SLOTS.dark_seele.assets?.spineSkel).toContain('SeeleSpine03.skel');
  });
});

describe('Spine sprite-strip cache helpers', () => {
  it('reduces baked frame counts on low quality tier', () => {
    const low = resolveSpineFrameBudget(true);
    const normal = resolveSpineFrameBudget(false);
    expect(low.idle).toBeLessThan(normal.idle);
    expect(low.walk).toBeLessThan(normal.walk);
    expect(low.attack).toBeLessThan(normal.attack);
    expect(low.idle).toBe(6);
    expect(normal.idle).toBe(10);
  });

  it('wraps elapsed time cleanly and clamps during incremental baking', () => {
    expect(pickBakedFrameIndex(0, 2.0, 10, 10)).toBe(0);
    expect(pickBakedFrameIndex(1.0, 2.0, 10, 10)).toBe(5);
    expect(pickBakedFrameIndex(2.2, 2.0, 10, 10)).toBe(1);
    expect(pickBakedFrameIndex(-0.2, 2.0, 10, 10)).toBe(9);
    // Incremental baking safety: clamp to bakedCount - 1 while strip fills in
    expect(pickBakedFrameIndex(1.8, 2.0, 3, 10)).toBe(2);
    expect(pickBakedFrameIndex(1.0, 2.0, 1, 10)).toBe(0);
    expect(pickBakedFrameIndex(1.0, 0, 5, 10)).toBe(0);
  });
});

describe('Yuuka 3D GLB character integration', () => {
  it('registers a gltf3d manifest slot pointing to Yuuka.glb', () => {
    expect(CHARACTER_MANIFEST_SLOTS.yuuka).toBeDefined();
    expect(CHARACTER_MANIFEST_SLOTS.yuuka.renderMode).toBe('gltf3d');
    expect(CHARACTER_MANIFEST_SLOTS.yuuka.assets?.chibiGlb).toContain('Yuuka.glb');
  });

  it('picks appropriate skeletal animation clips and falls back safely', () => {
    const clips = [
      'Cafe_Idle',
      'Cafe_Walk',
      'Public01',
      'Normal_Attack_Ing',
      'Vital_Panic',
      'Vital_Dying_Ing',
      'Victory_Start',
    ];
    expect(pickYuukaAnimName('idle', clips)).toBe('Cafe_Idle');
    expect(pickYuukaAnimName('walk', clips)).toBe('Cafe_Walk');
    expect(pickYuukaAnimName('work', clips)).toBe('Public01');
    expect(pickYuukaAnimName('attack', clips)).toBe('Normal_Attack_Ing');
    expect(pickYuukaAnimName('hit', clips)).toBe('Vital_Panic');
    expect(pickYuukaAnimName('downed', clips)).toBe('Vital_Dying_Ing');
    expect(pickYuukaAnimName('happy', clips)).toBe('Victory_Start');
    expect(pickYuukaAnimName('attack', ['Cafe_Idle'])).toBe('Cafe_Idle');
    expect(pickYuukaAnimName('idle', ['CustomClip'])).toBe('CustomClip');
    expect(pickYuukaAnimName('idle', [])).toBeNull();
  });

  it('wanders smoothly across both X and Z within room bounds and cycles walk/pause actions', () => {
    const w = createRoomWanderState3D(10);
    const bounds = { minX: -1.5, maxX: 1.5, minZ: -0.78, maxZ: 0.86 };
    let seed = 0.17;
    const rand = () => {
      seed = (seed * 9301 + 49297) % 233280;
      return seed / 233280;
    };

    const firstAction = stepRoomWander3D(w, 10, bounds, 0.05, { rand });
    expect(firstAction).toBe('walk');
    const startX = w.x;
    const startZ = w.z;

    let sawPause = false;
    let sawWalkAgain = false;
    let minSeenX = startX, maxSeenX = startX, minSeenZ = startZ, maxSeenZ = startZ;

    for (let i = 0; i < 240; i++) {
      const act = stepRoomWander3D(w, 10, bounds, 0.05, { rand });
      expect(w.x).toBeGreaterThanOrEqual(bounds.minX - 1e-6);
      expect(w.x).toBeLessThanOrEqual(bounds.maxX + 1e-6);
      expect(w.z).toBeGreaterThanOrEqual(bounds.minZ - 1e-6);
      expect(w.z).toBeLessThanOrEqual(bounds.maxZ + 1e-6);
      minSeenX = Math.min(minSeenX, w.x);
      maxSeenX = Math.max(maxSeenX, w.x);
      minSeenZ = Math.min(minSeenZ, w.z);
      maxSeenZ = Math.max(maxSeenZ, w.z);
      if (act !== 'walk') sawPause = true;
      if (sawPause && act === 'walk') sawWalkAgain = true;
    }

    // Genuinely moved in BOTH X and Z floor dimensions (not stuck on a 1D line)
    expect(maxSeenX - minSeenX).toBeGreaterThan(0.5);
    expect(maxSeenZ - minSeenZ).toBeGreaterThan(0.3);
    expect(sawPause).toBe(true);
    expect(sawWalkAgain).toBe(true);
    expect(stepRoomWander3D(w, 10, bounds, 0.05, { downed: true, rand })).toBe('downed');
    expect(stepRoomWander3D(w, 10, bounds, 0.05, { incident: true, rand })).toBe('attack');
  });
});
