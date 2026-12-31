import { describe, expect, it } from 'vitest';
import {
  BACKUP_KEYS,
  COLS,
  ENEMY_CODEX,
  LEGACY_SAVE_KEY,
  OFFLINE_MAX_SEC,
  PRE_MIGRATION_KEY,
  ROOM_TYPES,
  ROWS,
  SAVE_KEY,
  SCHEMA_VERSION,
  VISIBLE_ROWS,
  WORKSHOP_RECIPES,
  getStrataForRow,
} from '../core/config';
import {
  SURFACE_LAYOUT,
  createInitialRooms,
  getDoorAcceptSpawnX2D,
  getDoorRoom,
  getDoorVisitorSlot2D,
  getDoorWorldSpan2D,
  getWastelandWalkPath2D,
  isPointInDoorZone2D,
} from '../core/layout-coords';
import { EventBus } from '../core/event-bus';
import { FixedTimestepLoop } from '../core/fixed-loop';
import { createSeededRng } from '../core/rng';
import {
  backfillCodex,
  checkUnlockOutposts,
  computeHourlyResourceProfile,
  computeRadioGachaOdds,
  createDefaultRadioGacha,
  getBtcExchangeRate,
  getCombatStats,
  getDataCenterComputePerHour,
  getDinerRawFoodRatio,
  getDoorDefenseSummary,
  getDoorMaxWeaponSlots,
  getDoorMountedWeapons,
  getDoorTurretWeaponStats,
  getDwellerMealFood,
  getDwellerWaterDrainPerHour,
  getFarmRawFoodPerHour,
  getMiningBtcPerHour,
  getRecyclingRates,
  getRoomPowerDrainPerHour,
  getRoomProdPerHour,
  getRoomProductionRate,
  getRoomUpgradeCost,
  getRoomWaterDrainPerHour,
  getScrapYieldForGear,
  getStorageSpoilageRate,
  getTypeCounterMult,
  getWeaponAmmoKind,
  getWorkshopMissingCostInfo,
  isRoomAutoCutOff,
  isRoomPowered,
  resolveOfflineProgress,
  resolvePowerLoadShedding,
  rollIncident,
  rollRadioGachaOutcome,
  stepLinearHorizontalMotion,
  unlockEnemyCodex,
  updatePowerOnline,
} from '../core/rules';
import {
  SaveRepository,
  computeChecksum,
  createMemoryStorage,
  migrateSaveState,
  wrapEnvelope,
} from '../core/save-repository';
import { resolveQualityProfile } from '../render3d/quality';
import { CHARACTER_MANIFEST_SLOTS, CHARACTER_PROFILES, UNIFIED_ACTIONS, getSharedCharacterAssets } from '../render3d/character-style';
import { pickBakedFrameIndex, resolveSpineFrameBudget } from '../runtime/spine-sprite-cache';
import { createRoomWanderState3D, pickYuukaAnimName, stepRoomWander3D } from '../render3d/glb-character';
import { computeSkyWeatherState } from '../core/sky-weather';
import {
  DOOR_CENTER_Z_GAME,
  DOOR_OPEN_HALF_Z,
  canDwellerOpenDoors,
  findSameRowWalkableSpan,
  isAlignedWithDoorOpening,
  isNearDoorway,
  isNonTaskRoomType,
  planRouteBetweenRooms,
} from '../render3d/door-logic';
import {
  DAY_DURATION_SEC,
  HOUR_DURATION_SEC,
  MEAL_GRACE_SEC,
  clockHourToDayTime,
  createCustomSchedule,
  createDefaultSchedules,
  dayTimeToClock,
  ensureSchedules,
  getActivityAtHour,
  resolveTargetRoomForActivity,
  ROUTINE_BUFF_DURATION_SEC,
  computeRoutineEfficiencyMult,
} from '../core/schedule';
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
    const dinerRoom = s.rooms[2];
    const staffedRate = getRoomProductionRate(powerRoom, s.dwellers);
    expect(staffedRate).toBeGreaterThan(0.45);
    s.dwellers[0].downed = true;
    // Power falls back to unmanned auto-base (0.45) with zero worker bonus
    expect(getRoomProductionRate(powerRoom, s.dwellers)).toBeCloseTo(0.45, 5);
    // Worker-only room (diner) drops to 0 when its dweller is downed
    s.dwellers[0].roomId = dinerRoom.id;
    expect(getRoomProductionRate(dinerRoom, s.dwellers)).toBe(0);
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
    expect(gpuHigh.shadowMapSize).toBe(1024);
    expect(gpuHigh.anisotropy).toBe(8);
    expect(gpuHigh.maxLights).toBe(4);

    const mobileAuto = resolveQualityProfile('auto', false, 8, true);
    expect(mobileAuto.effectiveTier).toBe('medium');
    expect(mobileAuto.pixelRatioCap).toBe(1.35);
    expect(mobileAuto.shadowMapSize).toBe(512);
    expect(mobileAuto.shadowUpdateIntervalMs).toBe(66);
    expect(mobileAuto.maxLights).toBe(2);
    expect(mobileAuto.anisotropy).toBe(2);

    const sharedChar = getSharedCharacterAssets();
    expect(Array.isArray(sharedChar.geos)).toBe(true);
    expect(Array.isArray(sharedChar.mats)).toBe(true);
    expect(Array.isArray(sharedChar.texs)).toBe(true);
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
    expect(repo.loadSettings().characterStyle).toBe('chibi');

    repo.saveSettings({ qualityTier: 'medium', characterStyle: 'anime', muted: true });
    expect(repo.loadSettings()).toEqual({ qualityTier: 'medium', characterStyle: 'anime', muted: true });

    storage.setItem('vault42_settings_v1', JSON.stringify({ qualityTier: 'high', characterStyle: 'invalid' }));
    expect(repo.loadSettings().characterStyle).toBe('chibi');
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

  it('smoothly rotates yaw toward 0 (front camera) via shortest path in non-walk states and preserves downed yaw', () => {
    const bounds = { minX: -1.5, maxX: 1.5, minZ: -0.78, maxZ: 0.86 };

    for (const mode of ['idle', 'work', 'happy'] as const) {
      const w = createRoomWanderState3D(10);
      w.initialized = true;
      w.mode = mode;
      w.timer = 2.0;
      w.yaw = Math.PI * 0.9; // rear-left facing

      const firstYaw = Math.abs(w.yaw);
      const act = stepRoomWander3D(w, 10, bounds, 0.05);
      expect(act).toBe(mode);
      expect(Math.abs(w.yaw)).toBeLessThan(firstYaw);
      expect(w.yaw).toBeGreaterThan(0); // shortest path from +0.9π goes downward through +π/2 toward 0

      for (let i = 0; i < 30; i++) {
        stepRoomWander3D(w, 10, bounds, 0.05);
      }
      expect(Math.abs(w.yaw)).toBeLessThan(0.05);
    }

    // Incident attack smoothly turns toward front (0 rad)
    const wIncident = createRoomWanderState3D(10);
    wIncident.initialized = true;
    wIncident.yaw = -Math.PI * 0.6;
    for (let i = 0; i < 30; i++) {
      expect(stepRoomWander3D(wIncident, 10, bounds, 0.05, { incident: true })).toBe('attack');
    }
    expect(Math.abs(wIncident.yaw)).toBeLessThan(0.05);

    // Downed preserves yaw unchanged
    const wDowned = createRoomWanderState3D(10);
    wDowned.initialized = true;
    wDowned.yaw = 1.23;
    expect(stepRoomWander3D(wDowned, 10, bounds, 0.05, { downed: true })).toBe('downed');
    expect(wDowned.yaw).toBeCloseTo(1.23, 6);
  });
});

describe('Sky & 3D directional lighting synchronizer', () => {
  it('stays within calibrated sRGB lighting bounds across dawn, noon, dusk, and night', () => {
    const samples = [0, 20, 35, 65, 72, 85, 95].map(t => computeSkyWeatherState(t, 95));
    for (const s of samples) {
      expect(s.ambientIntensity).toBeGreaterThanOrEqual(0.10);
      expect(s.ambientIntensity).toBeLessThanOrEqual(0.16);
      expect(s.keyLightIntensity).toBeGreaterThanOrEqual(0.15);
      expect(s.keyLightIntensity).toBeLessThanOrEqual(0.26);
      expect(s.rimLightIntensity).toBeGreaterThanOrEqual(0.05);
      expect(s.rimLightIntensity).toBeLessThanOrEqual(0.09);
      expect(s.sunXNorm).toBeGreaterThanOrEqual(0);
      expect(s.sunXNorm).toBeLessThanOrEqual(1);
      expect(s.sunYNorm).toBeGreaterThanOrEqual(0);
      expect(s.sunYNorm).toBeLessThanOrEqual(1);
      expect(typeof s.horizonHazeColor).toBe('string');
      expect(s.horizonHazeColor.length).toBeGreaterThan(0);
      expect(typeof s.duneColor).toBe('string');
      expect(s.duneColor.length).toBeGreaterThan(0);
      expect(s.dustAlpha).toBeGreaterThan(0);
      expect(s.dustAlpha).toBeLessThanOrEqual(1);
      expect(s.nightGlowFactor).toBeGreaterThanOrEqual(0);
      expect(s.nightGlowFactor).toBeLessThanOrEqual(1);
    }

    const noon = computeSkyWeatherState(34, 95);
    const night = computeSkyWeatherState(82, 95);
    expect(noon.isDay).toBe(true);
    expect(night.isDay).toBe(false);
    expect(noon.keyLightIntensity).toBeGreaterThan(night.keyLightIntensity);
    expect(night.starAlpha).toBeGreaterThan(noon.starAlpha);
    expect(noon.dustAlpha).toBeGreaterThan(night.dustAlpha);
    expect(night.nightGlowFactor).toBeGreaterThan(noon.nightGlowFactor);
  });
});

describe('Automatic sliding doors & routing', () => {
  it('classifies non-task rooms and enforces dweller door permissions', () => {
    expect(isNonTaskRoomType(null)).toBe(true);
    expect(isNonTaskRoomType('quarters')).toBe(true);
    expect(isNonTaskRoomType('diner')).toBe(true);
    expect(isNonTaskRoomType('storage')).toBe(true);
    expect(isNonTaskRoomType('power')).toBe(false);
    expect(isNonTaskRoomType('radio')).toBe(false);
    expect(isNonTaskRoomType('medbay')).toBe(false);

    // Working dweller moving inside production room cannot open doors
    expect(canDwellerOpenDoors({ status: 'vault', downed: false }, 'power')).toBe(false);
    expect(canDwellerOpenDoors({ status: 'vault', downed: false }, 'radio')).toBe(false);
    // Reassigned/traveling dweller MUST be allowed to open doors even if leaving a production room
    expect(canDwellerOpenDoors({ status: 'vault', downed: false, travelState: { targetRoomId: 2, phase: 'toTarget' } }, 'power')).toBe(true);
    // Non-task residents can open doors to roam freely
    expect(canDwellerOpenDoors({ status: 'vault', downed: false }, 'quarters')).toBe(true);
    expect(canDwellerOpenDoors({ status: 'vault', downed: false }, 'diner')).toBe(true);
    expect(canDwellerOpenDoors({ status: 'vault', downed: false }, 'storage')).toBe(true);
    expect(canDwellerOpenDoors({ status: 'vault', downed: false }, null)).toBe(true);
    // Downed or wasteland dwellers never open doors
    expect(canDwellerOpenDoors({ status: 'vault', downed: true, travelState: { targetRoomId: 2, phase: 'toTarget' } }, 'quarters')).toBe(false);
    expect(canDwellerOpenDoors({ status: 'wasteland', downed: false }, null)).toBe(false);
  });

  it('checks doorway proximity and safe pass-through alignment', () => {
    expect(isNearDoorway(-2.0, DOOR_CENTER_Z_GAME, -2.25)).toBe(true);
    expect(isNearDoorway(0.0, DOOR_CENTER_Z_GAME, -2.25)).toBe(false);
    expect(isNearDoorway(-2.2, 1.5, -2.25)).toBe(false);
    expect(isAlignedWithDoorOpening(DOOR_CENTER_Z_GAME, DOOR_CENTER_Z_GAME, DOOR_OPEN_HALF_Z)).toBe(true);
    expect(isAlignedWithDoorOpening(DOOR_CENTER_Z_GAME + DOOR_OPEN_HALF_Z + 0.1, DOOR_CENTER_Z_GAME, DOOR_OPEN_HALF_Z)).toBe(false);
  });

  it('plans same-floor, elevator, and disconnected teleport routes accurately', () => {
    const rooms = [
      { id: 1, type: 'power', row: 1, col: 0, width: 2 },
      { id: 2, type: 'elevator', row: 1, col: 2, width: 1 },
      { id: 3, type: 'quarters', row: 1, col: 3, width: 2 },
      { id: 4, type: 'elevator', row: 2, col: 2, width: 1 },
      { id: 5, type: 'radio', row: 2, col: 3, width: 1 },
      { id: 6, type: 'storage', row: 2, col: 6, width: 1 }, // disconnected island
    ];

    const span1 = findSameRowWalkableSpan(rooms, 1, 0);
    expect(span1.minCol).toBe(0);
    expect(span1.maxCol).toBe(5);
    expect(span1.rooms.map(r => r.id)).toEqual([1, 2, 3]);

    expect(planRouteBetweenRooms(rooms, rooms[0], rooms[2])).toEqual({ kind: 'same-floor' });
    expect(planRouteBetweenRooms(rooms, rooms[0], rooms[4])).toEqual({ kind: 'elevator', elevatorCol: 2 });
    expect(planRouteBetweenRooms(rooms, rooms[0], rooms[5])).toEqual({ kind: 'teleport' });
    expect(planRouteBetweenRooms(rooms, rooms[4], rooms[5])).toEqual({ kind: 'teleport' });
  });
});

describe('24-hour clock & ONI schedule system', () => {
  it('round-trips clock hours and aligns sunrise to 06:00', () => {
    expect(dayTimeToClock(0, DAY_DURATION_SEC).text).toBe('06:00');
    expect(dayTimeToClock(clockHourToDayTime(19, DAY_DURATION_SEC), DAY_DURATION_SEC).hour).toBe(19);
    expect(dayTimeToClock(clockHourToDayTime(23, DAY_DURATION_SEC), DAY_DURATION_SEC).hour).toBe(23);
    expect(dayTimeToClock(clockHourToDayTime(12, DAY_DURATION_SEC), DAY_DURATION_SEC).phase).toBe('day');
    expect(dayTimeToClock(clockHourToDayTime(19, DAY_DURATION_SEC), DAY_DURATION_SEC).phase).toBe('evening');
    expect(dayTimeToClock(clockHourToDayTime(23, DAY_DURATION_SEC), DAY_DURATION_SEC).phase).toBe('night');
  });

  it('sets default dinner at 19:00 and sleep at 23:00 and resolves target rooms', () => {
    const schedules = createDefaultSchedules();
    expect(getActivityAtHour(schedules, 'default', 7)).toBe('eat');
    expect(getActivityAtHour(schedules, 'default', 12)).toBe('work');
    expect(getActivityAtHour(schedules, 'default', 19)).toBe('eat');
    expect(getActivityAtHour(schedules, 'default', 21)).toBe('rest');
    expect(getActivityAtHour(schedules, 'default', 23)).toBe('sleep');
    expect(getActivityAtHour(schedules, 'default', 2)).toBe('sleep');

    const rooms = [
      { id: 1, type: 'power', row: 1, col: 0, width: 2 },
      { id: 2, type: 'diner', row: 1, col: 2, width: 1 },
      { id: 3, type: 'quarters', row: 2, col: 1, width: 2 },
    ];
    expect(resolveTargetRoomForActivity('work', rooms, 1)).toBe(1);
    expect(resolveTargetRoomForActivity('eat', rooms, 1)).toBe(2);
    expect(resolveTargetRoomForActivity('sleep', rooms, 1)).toBe(3);
    expect(resolveTargetRoomForActivity('rest', rooms, 1)).toBe(3);

    const custom = createCustomSchedule(schedules);
    expect(custom.blocks).toHaveLength(24);
    expect(ensureSchedules(null).length).toBeGreaterThanOrEqual(2);
  });

  it('honors per-schedule preferred diner/bathhouse/quarters and falls back safely', () => {
    const rooms = [
      { id: 1, type: 'power', row: 1, col: 0, width: 2 },
      { id: 2, type: 'diner', row: 1, col: 2, width: 1 },
      { id: 3, type: 'diner', row: 4, col: 2, width: 1 },
      { id: 4, type: 'quarters', row: 2, col: 1, width: 2 },
      { id: 5, type: 'quarters', row: 5, col: 1, width: 2 },
      { id: 6, type: 'bathhouse', row: 2, col: 3, width: 1 },
      { id: 7, type: 'bathhouse', row: 5, col: 3, width: 1 },
    ];
    expect(resolveTargetRoomForActivity('eat', rooms, 1, null, { preferredDinerId: 3 })).toBe(3);
    expect(resolveTargetRoomForActivity('bathe', rooms, 1, null, { preferredBathhouseId: 7 })).toBe(7);
    expect(resolveTargetRoomForActivity('sleep', rooms, 1, null, { preferredQuartersId: 5 })).toBe(5);
    expect(resolveTargetRoomForActivity('rest', rooms, 1, null, { preferredQuartersId: 5 })).toBe(5);
    // Deleted or wrong-type preferred IDs fall back to first available matching room
    expect(resolveTargetRoomForActivity('eat', rooms, 1, null, { preferredDinerId: 999 })).toBe(2);
    expect(resolveTargetRoomForActivity('bathe', rooms, 1, null, { preferredBathhouseId: 999 })).toBe(6);
    expect(resolveTargetRoomForActivity('bathe', rooms, 1, null, { preferredBathhouseId: 4 })).toBe(6);
    expect(resolveTargetRoomForActivity('sleep', rooms, 1, null, { preferredQuartersId: 2 })).toBe(4);
    // Schedule normalization preserves valid room preferences
    const norm = ensureSchedules([{ id: 's1', name: 'A组', blocks: [], preferredDinerId: 3, preferredBathhouseId: 7, preferredQuartersId: 5 }]);
    expect(norm[0].preferredDinerId).toBe(3);
    expect(norm[0].preferredBathhouseId).toBe(7);
    expect(norm[0].preferredQuartersId).toBe(5);
  });

  it('computes fed and rested routine efficiency bonuses cleanly', () => {
    expect(computeRoutineEfficiencyMult(0, 0)).toBe(1);
    expect(computeRoutineEfficiencyMult(ROUTINE_BUFF_DURATION_SEC, 0)).toBe(1.1);
    expect(computeRoutineEfficiencyMult(0, ROUTINE_BUFF_DURATION_SEC)).toBe(1.12);
    expect(computeRoutineEfficiencyMult(ROUTINE_BUFF_DURATION_SEC, ROUTINE_BUFF_DURATION_SEC)).toBe(1.22);
  });
});

describe('10x12 underground grid expansion & strata', () => {
  it('expands buildable capacity to 10 cols x 12 rows while preserving 4-row baseline', () => {
    expect(COLS).toBe(10);
    expect(ROWS).toBe(12);
    expect(VISIBLE_ROWS).toBe(4);
    expect(COLS * ROWS).toBe(120);
  });

  it('transitions soil strata across loam (B1-B3), shale (B4-B7), and basalt (B8-B12)', () => {
    expect(getStrataForRow(1).zone).toBe('loam');
    expect(getStrataForRow(3).zone).toBe('loam');
    expect(getStrataForRow(4).zone).toBe('shale');
    expect(getStrataForRow(7).zone).toBe('shale');
    expect(getStrataForRow(8).zone).toBe('basalt');
    expect(getStrataForRow(12).zone).toBe('basalt');
    // Clamps out-of-range inputs safely
    expect(getStrataForRow(0).zone).toBe('loam');
    expect(getStrataForRow(99).zone).toBe('basalt');
  });

  it('supports planning routes down to deep B12 rooms and right-edge column 9', () => {
    const rooms = [
      { id: 1, type: 'power', row: 1, col: 0, width: 2 },
      { id: 2, type: 'elevator', row: 1, col: 2, width: 1 },
      { id: 3, type: 'elevator', row: 12, col: 2, width: 1 },
      { id: 4, type: 'storage', row: 12, col: 9, width: 1 },
    ];
    expect(planRouteBetweenRooms(rooms, rooms[0], rooms[2])).toEqual({ kind: 'elevator', elevatorCol: 2 });
    expect(planRouteBetweenRooms(rooms, rooms[2], rooms[3])).toEqual({ kind: 'teleport' });
    const span = findSameRowWalkableSpan(rooms, 1, 0);
    expect(span.maxCol).toBe(3);
  });
});

describe('Hardcore survival resource system', () => {
  it('aligns 12-min day clock constants and 1h meal grace window', () => {
    expect(DAY_DURATION_SEC).toBe(720);
    expect(HOUR_DURATION_SEC).toBe(30);
    expect(ROUTINE_BUFF_DURATION_SEC).toBe(560);
    expect(MEAL_GRACE_SEC).toBe(30);
  });

  it('scales room power drain by level, occupancy, strata, width, pressure, and manual breaker', () => {
    const r1 = { id: 1, type: 'science', row: 1, col: 0, width: 1, level: 1, progress: 0, ready: false, incident: null, rushRisk: 18, rushCool: 0 };
    const r2 = { ...r1, level: 2 };
    const r3 = { ...r1, level: 3 };
    const d1 = getRoomPowerDrainPerHour(r1, 1);
    const d2 = getRoomPowerDrainPerHour(r2, 1);
    const d3 = getRoomPowerDrainPerHour(r3, 1);
    expect(d1).toBeLessThan(d2);
    expect(d2).toBeLessThan(d3);

    // Standby < Full
    expect(getRoomPowerDrainPerHour(r1, 0)).toBeLessThan(d1);
    // Loam < Shale < Basalt
    expect(getRoomPowerDrainPerHour({ ...r1, row: 1 }, 1)).toBeLessThan(getRoomPowerDrainPerHour({ ...r1, row: 5 }, 1));
    expect(getRoomPowerDrainPerHour({ ...r1, row: 5 }, 1)).toBeLessThan(getRoomPowerDrainPerHour({ ...r1, row: 9 }, 1));
    // Manual breaker drops drain to 0
    expect(getRoomPowerDrainPerHour({ ...r1, manualOff: true }, 2)).toBe(0);
    // Width merge discount: 2 cells < 2x 1 cell
    expect(getRoomPowerDrainPerHour({ ...r1, width: 2 }, 1)).toBeLessThan(d1 * 2);
    // Water plant full-storage auto-breaker shutoff (0.0/h)
    const wp = { ...r1, type: 'water' };
    expect(getRoomPowerDrainPerHour(wp, 0)).toBeGreaterThan(0);
    expect(getRoomPowerDrainPerHour(wp, 1, { waterFull: true })).toBe(0);
  });

  it('enforces tiered power load-shedding hysteresis and power plant cold start', () => {
    expect(resolvePowerLoadShedding(0, 100, 300)).toBe(0); // 33%
    expect(resolvePowerLoadShedding(0, 40, 300)).toBe(1);  // 13.3% -> shed P3
    expect(resolvePowerLoadShedding(1, 55, 300)).toBe(1);  // 18.3% < 20% hysteresis holds
    expect(resolvePowerLoadShedding(1, 65, 300)).toBe(0);  // 21.7% recovers P3
    expect(resolvePowerLoadShedding(1, 10, 300)).toBe(2);  // 3.3% -> shed P2
    expect(resolvePowerLoadShedding(2, 30, 300)).toBe(2);  // 10% < 12% holds
    expect(resolvePowerLoadShedding(2, 1, 300)).toBe(3);   // blackout
    expect(resolvePowerLoadShedding(3, 20, 300)).toBe(3);  // < max(8, 24) holds
    expect(resolvePowerLoadShedding(3, 30, 300)).toBe(2);  // >= 24 wakes P1, holds P2 (<12%)

    const powerRoom = { id: 1, type: 'power', row: 1, col: 0, width: 2, level: 1, progress: 0, ready: false, incident: null, rushRisk: 18, rushCool: 0 };
    const dinerRoom = { ...powerRoom, id: 2, type: 'diner' };
    const gymRoom = { ...powerRoom, id: 3, type: 'gym' };
    expect(isRoomPowered(powerRoom, 3)).toBe(true); // cold start
    expect(isRoomPowered(dinerRoom, 3)).toBe(false); // P1 shed
    expect(isRoomPowered(dinerRoom, 2)).toBe(true);
    expect(isRoomPowered(gymRoom, 1)).toBe(false); // P3 shed
    expect(isRoomPowered({ ...dinerRoom, manualOff: true }, 0)).toBe(false);
  });

  it('computes meal food, water drain, and storage spoilage accurately', () => {
    const baseDweller = makeSampleState().dwellers[0];
    const powerRm = { id: 1, type: 'power', row: 1, col: 0, width: 2, level: 2, progress: 0, ready: false, incident: null, rushRisk: 18, rushCool: 0 };
    const quartersRm = { ...powerRm, type: 'quarters' };
    const basaltRm = { ...powerRm, row: 9 };

    // Heavy > Standard > Light, Lv.3 diner saves food
    expect(getDwellerMealFood(baseDweller, powerRm, 2)).toBeCloseTo(15, 3);
    expect(getDwellerMealFood(baseDweller, quartersRm, 2)).toBeCloseTo(9, 3);
    expect(getDwellerMealFood(baseDweller, powerRm, 3)).toBeLessThan(getDwellerMealFood(baseDweller, powerRm, 1));
    // T-45 power armor +10%
    expect(getDwellerMealFood({ ...baseDweller, outfit: 'power' }, powerRm, 2)).toBeCloseTo(16.5, 3);

    // Water drain multipliers
    expect(getDwellerWaterDrainPerHour({ ...baseDweller, sleeping: true }, quartersRm)).toBeCloseTo(0.45, 3);
    expect(getDwellerWaterDrainPerHour(baseDweller, basaltRm)).toBeGreaterThan(getDwellerWaterDrainPerHour(baseDweller, powerRm));

    // Storage spoilage by max storage room level
    expect(getStorageSpoilageRate([])).toBe(0.03);
    expect(getStorageSpoilageRate([{ ...powerRm, type: 'storage', level: 2 }])).toBe(0.015);
    expect(getStorageSpoilageRate([{ ...powerRm, type: 'storage', level: 3 }])).toBe(0);
  });

  it('hits 1.10x–1.30x daily surplus ratios for 16-dweller benchmark facilities', () => {
    const makeWorkers = (roomId: number, n: number) =>
      Array.from({ length: n }, (_, i) => ({
        ...makeSampleState().dwellers[0],
        id: roomId * 10 + i,
        roomId,
        outfit: 'vault',
        pet: 'none',
        other: 'none',
        downed: false,
        special: { S: 6, P: 6, E: 6, C: 6, I: 6, A: 6, L: 6 },
      }));

    const powerRm = { id: 1, type: 'power', row: 1, col: 0, width: 2, level: 2, progress: 0, ready: false, incident: null, rushRisk: 18, rushCool: 0 };
    const waterRm = { ...powerRm, id: 2, type: 'water' };
    const dinerRm = { ...powerRm, id: 3, type: 'diner' };

    const powerDayProd = getRoomProdPerHour(powerRm, makeWorkers(1, 4)) * 10;
    const waterDayProd = getRoomProdPerHour(waterRm, makeWorkers(2, 4)) * 10;
    const foodDayProd = getRoomProdPerHour(dinerRm, makeWorkers(3, 4)) * 10;

    // Benchmark daily drains from PRD 4.5 (422.5 / 416.0 / 451.0)
    expect(powerDayProd / 422.5).toBeGreaterThanOrEqual(1.10);
    expect(powerDayProd / 422.5).toBeLessThanOrEqual(1.30);
    expect(foodDayProd / 416.0).toBeGreaterThanOrEqual(1.10);
    expect(foodDayProd / 416.0).toBeLessThanOrEqual(1.30);
    expect(waterDayProd / 451.0).toBeGreaterThanOrEqual(1.10);
    expect(waterDayProd / 451.0).toBeLessThanOrEqual(1.30);
  });

  it('stops offline resource deficit cleanly at the 15% safety floor with zero damage', () => {
    const s = makeSampleState();
    s.pauseDrain = false;
    s.power = 120;
    s.food = 80;
    s.water = 45;
    // Add an auto-running farm and switch power plant breaker off so net power/food/water are strictly negative
    s.rooms[1].manualOff = true;
    s.rooms.push({ id: 4, type: 'farm', row: 1, col: 4, width: 1, level: 1, progress: 0, ready: false, rushRisk: 0, incident: null, mode: 'growing', wilted: false });
    // Remove workers from diner so food net flow is strictly negative
    s.dwellers = s.dwellers.filter(d => d.status === 'vault').map(d => ({ ...d, roomId: s.rooms[0].id, homeRoomId: s.rooms[0].id }));
    const nowMs = s.lastSaveTime! + OFFLINE_MAX_SEC * 1000;
    const report = resolveOfflineProgress(s, nowMs, createSeededRng(7));
    expect(report).not.toBeNull();
    // Safety floor is 15% of maxR: power max = 180 -> 27, food max = 100 -> 15, water max = 50 -> 7.5
    expect(s.power).toBeCloseTo(180 * 0.15, 3);
    expect(s.food).toBeCloseTo(100 * 0.15, 3);
    expect(s.water).toBeCloseTo(50 * 0.15, 3);
    expect(s.dwellers[0].hp).toBe(100);
    expect(s.dwellers[0].rad).toBe(0);
  });
});

describe('Phase 1+2 Expansion: Radio Gacha, Bathe Schedule & 4 New Rooms', () => {
  it('migrates v4 saves forward to SCHEMA_VERSION 5 with materials, btc, radioGacha, and prison fields', () => {
    expect(SCHEMA_VERSION).toBe(5);
    const v4 = makeSampleState();
    delete v4.materials;
    delete v4.radioGacha;
    delete v4.btc;
    const migrated = migrateSaveState(v4, 4);
    expect(migrated.btc).toBe(0);
    expect(migrated.materials?.rawFood).toBe(12);
    expect(migrated.materials?.ammo9mm).toBe(24);
    expect(migrated.radioGacha?.failStreak).toBe(0);
    expect(migrated.prisonState).toEqual({});
    expect(migrated.dwellers[0].detained).toBe(false);
    expect(migrated.dwellers[0].cleanTimer).toBe(0);
  });

  it('computes radio gacha odds accurately with fail floor at 15% and enforces 3-fail & 20-pull pity', () => {
    const radioRm = { id: 10, type: 'radio', row: 2, col: 5, width: 1, level: 1, progress: 0, ready: false, incident: null, rushRisk: 0 };
    const worker = {
      ...makeSampleState().dwellers[0],
      special: { S: 2, P: 2, E: 2, C: 3, I: 2, A: 2, L: 3 },
      outfit: 'vault',
      detained: false,
      downed: false,
    };
    const baseOdds = computeRadioGachaOdds(radioRm, [worker], false);
    expect(baseOdds.fail).toBeCloseTo(0.37, 2); // 0.40 - 3/100
    expect(baseOdds.cooldownSec).toBe(15);

    const maxedRm = { ...radioRm, level: 3, width: 3 };
    const maxedWorker = { ...worker, special: { S: 5, P: 5, E: 5, C: 10, I: 5, A: 5, L: 10 } };
    const minOdds = computeRadioGachaOdds(maxedRm, [maxedWorker], true);
    expect(minOdds.fail).toBeCloseTo(0.15, 5);
    expect(minOdds.cooldownSec).toBe(9);

    // 3 consecutive fails force a guaranteed success on pull #4 even when rng returns 0.0 (would normally fail)
    const gacha = createDefaultRadioGacha();
    gacha.failStreak = 3;
    const rngZero = { next: () => 0.0, range: (a: number) => a, int: (a: number) => a, pick: <T,>(arr: T[]) => arr[0] };
    const pityOut = rollRadioGachaOutcome(baseOdds, gacha, rngZero);
    expect(pityOut).not.toBe('fail');
    expect(gacha.failStreak).toBe(0);

    // 20th pull without rare+ forces rare or legend
    const g2 = createDefaultRadioGacha();
    g2.failStreak = 3;
    g2.rarePityCounter = 19;
    const rngHigh = { next: () => 0.99, range: (a: number) => a, int: (a: number) => a, pick: <T,>(arr: T[]) => arr[0] };
    const rareOut = rollRadioGachaOutcome(baseOdds, g2, rngHigh);
    expect(rareOut === 'rare' || rareOut === 'legend').toBe(true);
    expect(g2.rarePityCounter).toBe(0);
  });

  it('includes bathe in default/night schedules and routes to bathhouse with quarters fallback', () => {
    const schedules = createDefaultSchedules();
    expect(getActivityAtHour(schedules, 'default', 20)).toBe('bathe');
    expect(getActivityAtHour(schedules, 'night', 4)).toBe('bathe');

    const withBath = [
      { id: 1, type: 'power', row: 1, col: 0, width: 1 },
      { id: 2, type: 'quarters', row: 2, col: 0, width: 1 },
      { id: 3, type: 'bathhouse', row: 2, col: 1, width: 1 },
    ];
    expect(resolveTargetRoomForActivity('bathe', withBath, 1)).toBe(3);

    const noBath = withBath.slice(0, 2);
    expect(resolveTargetRoomForActivity('bathe', noBath, 1)).toBe(2);
  });

  it('scales farm rawFood yield by level spectrum and diner conversion ratio, and boosts prison lockdown power', () => {
    const baseWorker = {
      ...makeSampleState().dwellers[0],
      roomId: 20,
      status: 'vault' as const,
      detained: false,
      downed: false,
      outfit: 'vault',
      special: { S: 3, P: 4, E: 3, C: 3, I: 3, A: 3, L: 3 },
    };
    const f1 = { id: 20, type: 'farm', row: 1, col: 6, width: 1, level: 1, progress: 0, ready: false, incident: null, rushRisk: 0, mode: 'growing', wilted: false };
    const f2 = { ...f1, level: 2 };
    const f3 = { ...f1, level: 3 };
    const y1 = getFarmRawFoodPerHour(f1, [baseWorker]);
    const y2 = getFarmRawFoodPerHour(f2, [baseWorker]);
    const y3 = getFarmRawFoodPerHour(f3, [baseWorker]);
    expect(y2 / y1).toBeCloseTo(1.55, 2);
    expect(y3 / y1).toBeCloseTo(2.25, 2);
    expect(getDinerRawFoodRatio(1)).toBe(9.0);
    expect(getDinerRawFoodRatio(2)).toBe(10.5);
    expect(getDinerRawFoodRatio(3)).toBe(12.0);

    const pGuard = { id: 21, type: 'prison', row: 1, col: 7, width: 1, level: 1, progress: 0, ready: false, incident: null, rushRisk: 0, mode: 'guard' };
    const pLock = { ...pGuard, mode: 'lockdown' };
    expect(getRoomPowerDrainPerHour(pLock, 1) / getRoomPowerDrainPerHour(pGuard, 1)).toBeCloseTo(1.25, 3);
    expect(getDwellerWaterDrainPerHour({ ...baseWorker, detained: true }, pGuard)).toBeCloseTo(0.75 * 0.6, 3);
  });
});

describe('Phase 3+4 Expansion: Industrial Rooms, Ammo Split, BTC & Offline Settlement', () => {
  it('enforces P2/P3 power shedding order and overdrive/overheat drain multipliers', () => {
    const ws = { id: 30, type: 'workshop', row: 1, col: 0, width: 1, level: 1, progress: 0, ready: false, incident: null, rushRisk: 0, mode: 'normal' };
    const wsOd = { ...ws, mode: 'overdrive' };
    const dc = { id: 31, type: 'datacenter', row: 1, col: 1, width: 1, level: 1, progress: 0, ready: false, incident: null, rushRisk: 0, mode: 'normal' };
    const rc = { id: 32, type: 'recycling', row: 1, col: 2, width: 1, level: 1, progress: 0, ready: false, incident: null, rushRisk: 0, mode: 'auto' };
    const mn = { id: 33, type: 'mining', row: 1, col: 3, width: 1, level: 1, progress: 0, ready: false, incident: null, rushRisk: 0, mode: 'full' };
    const mnHot = { ...mn, mode: 'overheat' };
    const farm = { id: 34, type: 'farm', row: 1, col: 4, width: 1, level: 1, progress: 0, ready: false, incident: null, rushRisk: 0, mode: 'growing' };

    expect(isRoomPowered(mn, 1)).toBe(false);
    expect(isRoomPowered(ws, 1)).toBe(true);
    expect(isRoomPowered(dc, 1)).toBe(true);
    expect(isRoomPowered(rc, 1)).toBe(true);
    expect(isRoomPowered(ws, 2)).toBe(false);
    expect(isRoomPowered(dc, 2)).toBe(false);
    expect(isRoomPowered(rc, 2)).toBe(false);
    expect(isRoomPowered(farm, 2)).toBe(true);

    expect(getRoomPowerDrainPerHour(wsOd, 1) / getRoomPowerDrainPerHour(ws, 1)).toBeCloseTo(1.6, 3);
    expect(getRoomPowerDrainPerHour(mnHot, 1) / getRoomPowerDrainPerHour(mn, 1)).toBeCloseTo(1.15, 3);
  });

  it('splits 9mm/5.56mm ammo by weapon, keeps energy/melee ammo-free, and bounds BTC exchange rate', () => {
    expect(getWeaponAmmoKind('pistol')).toBe('ammo9mm');
    expect(getWeaponAmmoKind('shotgun')).toBe('ammo556');
    expect(getWeaponAmmoKind('laser')).toBeNull();
    expect(getWeaponAmmoKind('plasma')).toBeNull();
    expect(getWeaponAmmoKind('fist')).toBeNull();

    for (let day = 1; day <= 30; day++) {
      const rate = getBtcExchangeRate(day);
      expect(rate).toBeGreaterThanOrEqual(80);
      expect(rate).toBeLessThanOrEqual(160);
    }

    expect(getScrapYieldForGear('weapon', 'pistol').scrapMetal).toBeGreaterThanOrEqual(1);
    expect(getScrapYieldForGear('weapon', 'plasma').scrapMetal).toBeGreaterThan(getScrapYieldForGear('weapon', 'pistol').scrapMetal);
    expect(getScrapYieldForGear('outfit', 'power').recycledPlastic).toBeGreaterThan(getScrapYieldForGear('outfit', 'vault').recycledPlastic);
  });

  it('computes recycling, datacenter, and mining yields with boost/overheat and settles them offline safely', () => {
    const baseState = makeSampleState();
    const nowMs = Date.now();
    baseState.lastSaveTime = nowMs - 2 * 3600 * 1000;
    baseState.pauseDrain = true;
    baseState.btc = 0;
    baseState.materials = { rawFood: 0, ammo9mm: 24, ammo556: 0, computeUnit: 0, scrapMetal: 0, recycledPlastic: 0, wasteScrap: 10 };

    const worker = {
      ...baseState.dwellers[0],
      id: 90,
      status: 'vault' as const,
      detained: false,
      downed: false,
      outfit: 'vault',
      special: { S: 5, P: 5, E: 3, C: 3, I: 5, A: 3, L: 3 },
    };

    const farm = { id: 40, type: 'farm', row: 1, col: 6, width: 1, level: 1, progress: 0, ready: false, incident: null, rushRisk: 0, mode: 'growing', wilted: false };
    const rc = { id: 41, type: 'recycling', row: 2, col: 0, width: 1, level: 1, progress: 0, ready: false, incident: null, rushRisk: 0, mode: 'auto' };
    const dc = { id: 42, type: 'datacenter', row: 2, col: 1, width: 1, level: 1, progress: 0, ready: false, incident: null, rushRisk: 0, mode: 'normal' };
    const mn = { id: 43, type: 'mining', row: 2, col: 2, width: 1, level: 1, progress: 0, ready: false, incident: null, rushRisk: 0, mode: 'full' };

    baseState.rooms.push(farm, rc, dc, mn);
    baseState.dwellers.push(
      { ...worker, id: 91, roomId: 40 },
      { ...worker, id: 92, roomId: 41 },
      { ...worker, id: 93, roomId: 42 },
      { ...worker, id: 94, roomId: 43 },
    );

    expect(getRecyclingRates(rc, baseState.dwellers).metalPerHour).toBeGreaterThan(0);
    expect(getRecyclingRates({ ...rc, mode: 'jam' }, baseState.dwellers).metalPerHour).toBe(0);
    expect(getDataCenterComputePerHour({ ...dc, mode: 'overload' }, baseState.dwellers)).toBeCloseTo(
      getDataCenterComputePerHour(dc, baseState.dwellers) * 0.5,
      4,
    );
    expect(getMiningBtcPerHour(mn, baseState.dwellers, { boost: true })).toBeGreaterThan(
      getMiningBtcPerHour(mn, baseState.dwellers, { boost: false }),
    );
    expect(getMiningBtcPerHour(mn, baseState.dwellers, { overheat: true })).toBeLessThan(
      getMiningBtcPerHour(mn, baseState.dwellers, { overheat: false }),
    );

    const report = resolveOfflineProgress(baseState, nowMs);
    expect(report).not.toBeNull();
    expect(report!.gains.rawFood || 0).toBeGreaterThan(0);
    expect(report!.gains.computeUnit || 0).toBeGreaterThan(0);
    expect(report!.gains.scrapMetal || 0).toBeGreaterThan(0);
    expect(report!.gains.recycledPlastic || 0).toBeGreaterThan(0);
    expect(report!.gains.btc || 0).toBeGreaterThan(0);
  });
});

describe('PRD1 Bugfix & Motion Polish', () => {
  it('preserves tiny per-frame BTC mining increments without rounding underflow', () => {
    const s = makeSampleState();
    const worker = {
      ...s.dwellers[0],
      id: 201,
      status: 'vault' as const,
      roomId: 60,
      downed: false,
      detained: false,
      outfit: 'vault',
      special: { S: 3, P: 3, E: 3, C: 3, I: 5, A: 3, L: 3 },
    };
    const mn = { id: 60, type: 'mining', row: 2, col: 2, width: 1, level: 1, progress: 0, ready: false, incident: null, rushRisk: 0, mode: 'full' };
    const rate = getMiningBtcPerHour(mn, [worker], { overheat: true });
    expect(rate).toBeCloseTo(0.0002 * 1.2 * 0.45, 8);
    expect(rate).not.toBe(Math.round(rate * 100000) / 100000);

    // Simulate 3,600 frames at 60 FPS (60 real seconds = 2 game hours at 30s/hour)
    const normalRate = getMiningBtcPerHour(mn, [worker]);
    let btc = 0;
    const sdt = 1 / 60;
    for (let i = 0; i < 3600; i++) {
      btc = Math.max(0, btc + (normalRate / HOUR_DURATION_SEC) * sdt);
    }
    expect(btc).toBeCloseTo(normalRate * 2, 7);
    expect(btc).toBeGreaterThan(0.0004);
  });

  it('reports exact workshop missing cost details, near-ready state, and lock/power/worker causes', () => {
    const r556 = WORKSHOP_RECIPES.find(r => r.id === 'ammo556');
    expect(r556).toBeDefined();

    const near = getWorkshopMissingCostInfo(r556, {
      roomLevel: 2,
      roomWidth: 1,
      powered: true,
      workerCount: 1,
      materials: { scrapMetal: 1.6, recycledPlastic: 0.8 },
      caps: 0,
      btc: 0,
    });
    expect(near.canAfford).toBe(false);
    expect(near.canCraft).toBe(false);
    expect(near.nearReady).toBe(true);
    expect(near.reasonKind).toBe('materials');
    expect(near.shortText).toBe('缺 金属 0.4 · 塑料 0.2');

    const lv1Locked = getWorkshopMissingCostInfo(r556, {
      roomLevel: 1,
      roomWidth: 1,
      powered: true,
      workerCount: 1,
      materials: { scrapMetal: 5, recycledPlastic: 5 },
    });
    expect(lv1Locked.locked).toBe(true);
    expect(lv1Locked.reasonKind).toBe('level');
    expect(lv1Locked.shortText).toBe('需车间 Lv.2');

    const unpowered = getWorkshopMissingCostInfo(r556, {
      roomLevel: 2,
      roomWidth: 1,
      powered: false,
      workerCount: 1,
      materials: { scrapMetal: 5, recycledPlastic: 5 },
    });
    expect(unpowered.reasonKind).toBe('power');
    expect(unpowered.shortText).toBe('已限电/断电');

    const noWorkers = getWorkshopMissingCostInfo(r556, {
      roomLevel: 2,
      roomWidth: 1,
      powered: true,
      workerCount: 0,
      materials: { scrapMetal: 2, recycledPlastic: 1 },
    });
    expect(noWorkers.canAfford).toBe(true);
    expect(noWorkers.canCraft).toBe(false);
    expect(noWorkers.reasonKind).toBe('workers');
    expect(noWorkers.shortText).toBe('需驻守居民');

    const ready = getWorkshopMissingCostInfo(r556, {
      roomLevel: 2,
      roomWidth: 1,
      powered: true,
      workerCount: 1,
      materials: { scrapMetal: 2, recycledPlastic: 1 },
    });
    expect(ready.canCraft).toBe(true);
    expect(ready.reasonKind).toBe('ok');
  });

  it('steps horizontal dweller travel at constant linear velocity without deceleration slide', () => {
    let x = 100;
    let dir = 1;
    const speedPx = 60;
    const sdt = 1 / 30; // 2 px per tick
    const steps: number[] = [];

    for (let i = 0; i < 6; i++) {
      const res = stepLinearHorizontalMotion(x, 220, speedPx, sdt, dir);
      x = res.x;
      dir = res.dir;
      steps.push(res.stepDist);
      expect(res.moving).toBe(true);
    }
    expect(steps[0]).toBeCloseTo(2, 6);
    expect(steps[steps.length - 1]).toBeCloseTo(steps[0], 6);

    const snap = stepLinearHorizontalMotion(219.2, 220, speedPx, sdt, 1);
    expect(snap.x).toBe(220);
    expect(snap.moving).toBe(false);
    expect(snap.stepDist).toBeCloseTo(0.8, 6);
  });
});

describe('UI-07 / UI-08 / UI-10 Core Extensions', () => {
  it('computes melee/ranged classification and agility-scaled attack speed capped at +45%', () => {
    const base = makeSampleState().dwellers[0];
    const meleeLowA = getCombatStats({
      ...base,
      weapon: 'hammer',
      outfit: 'vault',
      special: { ...base.special, A: 1 },
    });
    expect(meleeLowA.rangeType).toBe('近战');
    expect(meleeLowA.atkSpeed).toBeCloseTo(0.65, 2);

    const rangedHighA = getCombatStats({
      ...base,
      weapon: 'laser',
      outfit: 'vault',
      special: { ...base.special, A: 10 },
    });
    expect(rangedHighA.rangeType).toBe('远程');
    // A=10 => (10-1)*0.035 = 0.315 => 1.35 * 1.315 = 1.77525 -> 1.78
    expect(rangedHighA.atkSpeed).toBeCloseTo(1.78, 2);

    const agileCapped = getCombatStats({
      ...base,
      weapon: 'pistol',
      outfit: 'ranger', // +2 A -> effective A >= 15 => capped at +45%
      special: { ...base.special, A: 15 },
    });
    expect(agileCapped.atkSpeed).toBeCloseTo(Math.round(1.15 * 1.45 * 100) / 100, 2);
  });

  it('defines all 5 enemy codex entries, migrates codex.enemy safely, and unlocks idempotently', () => {
    expect(ENEMY_CODEX.map(e => e.id)).toEqual(['raider', 'raider_elite', 'roach', 'fire', 'ghoul']);

    const s = makeSampleState();
    delete s.codex;
    const migrated = migrateSaveState(s, 4);
    expect(Array.isArray(migrated.codex?.enemy)).toBe(true);
    expect(migrated.codex?.enemy).toEqual([]);

    expect(unlockEnemyCodex(migrated, 'raider')).toBe(true);
    expect(unlockEnemyCodex(migrated, 'raider')).toBe(false);
    expect(unlockEnemyCodex(migrated, 'ghoul')).toBe(true);
    expect(migrated.codex?.enemy).toEqual(['raider', 'ghoul']);
  });

  it('computes 24-hour resource flow buckets with work surpluses and 07/19 meal peaks', () => {
    const s = makeSampleState();
    s.schedules = createDefaultSchedules();
    const powerRoom = s.rooms.find(r => r.type === 'power')!;
    const dinerRoom = s.rooms.find(r => r.type === 'diner')!;
    s.rooms.push({ id: 4, type: 'water', row: 1, col: 4, width: 1, level: 1, progress: 0, ready: false, rushRisk: 0, incident: null });
    s.dwellers = [
      { ...s.dwellers[0], id: 101, roomId: powerRoom.id, homeRoomId: powerRoom.id, scheduleId: 'default' },
      { ...s.dwellers[0], id: 102, roomId: dinerRoom.id, homeRoomId: dinerRoom.id, scheduleId: 'default' },
      { ...s.dwellers[0], id: 103, roomId: 4, homeRoomId: 4, scheduleId: 'default' },
    ];

    const profile = computeHourlyResourceProfile(s);
    expect(profile.hours).toHaveLength(24);
    // Hour 12 is active work hour => positive power & food production
    expect(profile.hours[12].workingCount).toBe(3);
    expect(profile.hours[12].powerProd).toBeGreaterThan(0);
    expect(profile.hours[12].foodProd).toBeGreaterThan(0);
    // Hour 7 and 19 are meal hours => sharp food deficit compared to hour 12
    expect(profile.hours[7].eatingCount).toBe(3);
    expect(profile.hours[19].eatingCount).toBe(3);
    expect(profile.hours[19].foodDrain).toBeGreaterThan(profile.hours[12].foodDrain);
    expect(profile.hours[19].foodNet).toBeLessThan(0);
    expect(profile.worstGap).not.toBeNull();
  });
});

describe('Vault Spatial Layout Redesign (Shifted Elevator, 3-Cell Door, Forecourt & All 19 Rooms)', () => {
  it('places initial elevator at col 0 across G and B1-B4, expands door to 3 cells, and includes at least 1 cell of every ROOM_TYPES key with zero overlaps', () => {
    const { rooms, nextId } = createInitialRooms(1);
    expect(nextId).toBe(rooms.length + 1);

    const door = getDoorRoom(rooms);
    expect(door).not.toBeNull();
    expect(door!.row).toBe(0);
    expect(door!.col).toBe(1);
    expect(door!.width).toBe(3);

    const elevators = rooms.filter(r => r.type === 'elevator');
    expect(elevators.map(e => e.row).sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4]);
    for (const elev of elevators) {
      expect(elev.col).toBe(0);
      expect(elev.width).toBe(1);
    }

    // Preserves B1-B4 core rooms
    expect(rooms.some(r => r.row === 1 && r.type === 'power')).toBe(true);
    expect(rooms.some(r => r.row === 1 && r.type === 'water')).toBe(true);
    expect(rooms.some(r => r.row === 1 && r.type === 'diner')).toBe(true);
    expect(rooms.some(r => r.row === 2 && r.type === 'quarters')).toBe(true);
    expect(rooms.some(r => r.row === 2 && r.type === 'medbay')).toBe(true);
    expect(rooms.some(r => r.row === 2 && r.type === 'radio')).toBe(true);
    expect(rooms.some(r => r.row === 3)).toBe(true);
    expect(rooms.some(r => r.row === 4)).toBe(true);

    // Every ROOM_TYPES entry has at least 1 cell
    const cellCounts: Record<string, number> = {};
    const occupied = new Set<string>();
    for (const r of rooms) {
      expect(r.col).toBeGreaterThanOrEqual(0);
      expect(r.col + r.width).toBeLessThanOrEqual(COLS);
      cellCounts[r.type] = (cellCounts[r.type] || 0) + r.width;
      for (let c = r.col; c < r.col + r.width; c++) {
        const key = `${r.row},${c}`;
        expect(occupied.has(key)).toBe(false);
        occupied.add(key);
      }
    }
    for (const typeKey of Object.keys(ROOM_TYPES)) {
      expect(cellCounts[typeKey] || 0).toBeGreaterThanOrEqual(1);
    }

    // Every room in the initial save is reachable from the Vault Door via the shifted col-0 elevator
    for (const target of rooms) {
      if (target.id === door!.id) continue;
      const route = planRouteBetweenRooms(rooms, door!, target);
      if (target.row === 0) {
        expect(route.kind).toBe('same-floor');
      } else {
        expect(route.kind).toBe('elevator');
        expect(route.elevatorCol).toBe(0);
      }
    }
  });

  it('keeps shifted highway behind the Vault Door zone, frames open forecourt bays cleanly, and keeps bollards clear of entrance and plaza', () => {
    // Highway sits cleanly inward (-Z) without intersecting rooms [-2.80, +1.20] or forecourt
    expect(SURFACE_LAYOUT.highwayMaxZ).toBeLessThan(SURFACE_LAYOUT.roomBackZ);
    expect(SURFACE_LAYOUT.highwayMaxZ).toBeLessThanOrEqual(SURFACE_LAYOUT.plazaMinZ);
    expect(SURFACE_LAYOUT.plazaRearMaxZ).toBeLessThan(SURFACE_LAYOUT.roomBackZ);

    // Right forecourt starts at exact right edge of cols 1..3 door (x = -4.5m)
    expect(SURFACE_LAYOUT.plazaRightMinX).toBeCloseTo(-4.5, 4);

    // Defense, loading, and vehicle parking bays lie sequentially inside open forecourt cols 4..9
    const { defenseZone, loadingZone, vehicleZone } = SURFACE_LAYOUT;
    expect(defenseZone.xMin).toBeGreaterThan(SURFACE_LAYOUT.plazaRightMinX);
    expect(defenseZone.xMax).toBeLessThan(loadingZone.xMin);
    expect(loadingZone.xMax).toBeLessThan(vehicleZone.xMin);
    expect(vehicleZone.xMax).toBeLessThanOrEqual(SURFACE_LAYOUT.plazaRightMaxX);

    // No bollard obstructs elevator (col 0: [-22.5,-18]), door (cols 1..3: [-18,-4.5]), or forecourt (cols 4..9: [-4.5,22.5])
    for (const bx of SURFACE_LAYOUT.bollardXPositions) {
      expect(bx < -22.5 || bx > 22.5).toBe(true);
    }
  });

  it('synchronizes 2D door click zones, visitor wait slots, and wasteland walk paths for both new and legacy layouts', () => {
    const { rooms } = createInitialRooms(1);
    const layout = { x0: 100, y0: 150, cellW: 100, cellH: 70, groundY: 150 };
    const span = getDoorWorldSpan2D(rooms, layout);
    // Door spans col 1..4 => x in [200, 500], center 350
    expect(span.xMin).toBe(200);
    expect(span.xMax).toBe(500);
    expect(span.xCenter).toBe(350);

    // Clicking row-0 col-0 elevator must NOT trigger door zone, while clicking any of cols 1..3 MUST
    expect(isPointInDoorZone2D(150, 120, layout, rooms)).toBe(false);
    expect(isPointInDoorZone2D(250, 120, layout, rooms)).toBe(true);
    expect(isPointInDoorZone2D(450, 120, layout, rooms)).toBe(true);
    expect(isPointInDoorZone2D(550, 120, layout, rooms)).toBe(false);

    // Visitor waits right outside the 3-cell Vault Door on the open forecourt, facing left
    const slot0 = getDoorVisitorSlot2D(rooms, layout, 0);
    expect(slot0.x).toBeGreaterThan(span.xMax);
    expect(slot0.dir).toBe(-1);
    expect(getDoorAcceptSpawnX2D(rooms, layout)).toBe(350);

    // Wasteland departure walks rightward from Vault Door across open forecourt
    const walk = getWastelandWalkPath2D(rooms, layout);
    expect(walk.endX).toBeGreaterThan(walk.startX);
    expect(walk.departDir).toBe(1);

    // Legacy layout backward compatibility (col 0 door, width 1)
    const legacyRooms = [
      { id: 1, type: 'door', row: 0, col: 0, width: 1 },
      { id: 2, type: 'elevator', row: 0, col: 1, width: 1 },
    ];
    expect(isPointInDoorZone2D(150, 120, layout, legacyRooms)).toBe(true);
    expect(isPointInDoorZone2D(250, 120, layout, legacyRooms)).toBe(false);
    const legacySlot = getDoorVisitorSlot2D(legacyRooms, layout, 0);
    expect(legacySlot.x).toBeLessThan(layout.x0);
    expect(legacySlot.dir).toBe(1);
  });
});

describe('Auto-Breaker Power Management, Automatic Hydroponic Farm & Usage-Gated Bathhouse', () => {
  it('cuts power & water drain to zero when rooms have no workers or zero active output', () => {
    const base = { row: 1, col: 0, width: 1, level: 1, progress: 0, ready: false, rushRisk: 0, incident: null };
    const dc = { ...base, id: 1, type: 'datacenter' };
    const mn = { ...base, id: 2, type: 'mining', mode: 'full' };
    const ws = { ...base, id: 3, type: 'workshop', mode: 'normal', craftActive: false };
    const rc = { ...base, id: 4, type: 'recycling', mode: 'auto' };
    const sci = { ...base, id: 5, type: 'science' };
    const gym = { ...base, id: 6, type: 'gym' };
    const qtr = { ...base, id: 7, type: 'quarters' };
    const stg = { ...base, id: 8, type: 'storage' };

    for (const room of [dc, mn, ws, rc, sci, gym, qtr, stg]) {
      expect(isRoomAutoCutOff(room, 0)).toBe(true);
      expect(getRoomPowerDrainPerHour(room, 0)).toBe(0);
      expect(getRoomWaterDrainPerHour(room, 0, true)).toBe(0);
      expect(isRoomPowered(room, 0, 0)).toBe(false);
    }

    // Data center & mining resume power when workers are present and output capacity exists
    expect(isRoomAutoCutOff(dc, 1)).toBe(false);
    expect(getRoomPowerDrainPerHour(dc, 1)).toBeGreaterThan(0);
    expect(getRoomWaterDrainPerHour(dc, 1, true)).toBeGreaterThan(0);
    // Full compute storage auto-cuts datacenter
    expect(isRoomAutoCutOff(dc, 1, { computeFull: true })).toBe(true);
    expect(getRoomPowerDrainPerHour(dc, 1, { computeFull: true })).toBe(0);

    expect(isRoomAutoCutOff(mn, 1)).toBe(false);
    expect(getRoomPowerDrainPerHour(mn, 1)).toBeGreaterThan(0);

    // Jammed recycling & non-crafting workshop auto-cut even if someone stands inside
    expect(getRoomPowerDrainPerHour({ ...rc, mode: 'jam' }, 1)).toBe(0);
    expect(getRoomPowerDrainPerHour(ws, 1, { craftCanRun: false })).toBe(0);
    expect(getRoomPowerDrainPerHour({ ...ws, craftActive: true }, 1, { craftCanRun: false })).toBeGreaterThan(0);
  });

  it('runs vertical hydroponic farm automatically without workers and consumes water & power', () => {
    const farm = { id: 50, type: 'farm', row: 1, col: 5, width: 1, level: 1, progress: 0, ready: false, rushRisk: 0, incident: null, mode: 'growing', wilted: false };

    // Unmanned growing farm auto-produces rawFood and consumes water & power
    expect(isRoomAutoCutOff(farm, 0)).toBe(false);
    expect(isRoomPowered(farm, 0, 0)).toBe(true);
    expect(getFarmRawFoodPerHour(farm, [])).toBeGreaterThan(1.0);
    expect(getRoomPowerDrainPerHour(farm, 0)).toBeGreaterThan(0);
    expect(getRoomWaterDrainPerHour(farm, 0, true)).toBeGreaterThan(0);

    // Optional worker bonus increases output above unmanned baseline
    const worker = { ...makeSampleState().dwellers[0], id: 51, roomId: 50, status: 'vault' as const, downed: false, detained: false };
    expect(getFarmRawFoodPerHour(farm, [worker])).toBeGreaterThan(getFarmRawFoodPerHour(farm, []));

    // Wilted, out-of-water, or full-storage farm auto-cuts power and water
    expect(getRoomPowerDrainPerHour({ ...farm, wilted: true }, 0)).toBe(0);
    expect(getRoomWaterDrainPerHour({ ...farm, wilted: true }, 0, true)).toBe(0);
    expect(getRoomPowerDrainPerHour(farm, 0, { waterZero: true })).toBe(0);
    expect(getRoomPowerDrainPerHour(farm, 0, { rawFoodFull: true })).toBe(0);

    // Offline settlement also accumulates rawFood from unmanned farm
    const s = makeSampleState();
    s.pauseDrain = true;
    s.materials = { rawFood: 0, ammo9mm: 0, ammo556: 0, computeUnit: 0, scrapMetal: 0, recycledPlastic: 0, wasteScrap: 0 };
    s.rooms.push(farm);
    s.lastSaveTime = Date.now() - 3600 * 1000;
    const report = resolveOfflineProgress(s, Date.now());
    expect(report).not.toBeNull();
    expect(s.materials.rawFood).toBeGreaterThan(0);
  });

  it('powers public bathhouse only when actively used or sanitizing', () => {
    const bath = { id: 60, type: 'bathhouse', row: 2, col: 4, width: 1, level: 1, progress: 0, ready: false, rushRisk: 0, incident: null, mode: 'open', hygiene: 100 };

    // Empty bathhouse draws 0 power and 0 water
    expect(isRoomAutoCutOff(bath, 0, { occupants: 0 })).toBe(true);
    expect(getRoomPowerDrainPerHour(bath, 0, { occupants: 0 })).toBe(0);
    expect(getRoomWaterDrainPerHour(bath, 0, true, { occupants: 0 })).toBe(0);

    // Occupied bathhouse turns power and water on
    expect(isRoomAutoCutOff(bath, 0, { occupants: 1 })).toBe(false);
    expect(getRoomPowerDrainPerHour(bath, 0, { occupants: 1 })).toBeGreaterThan(0);
    expect(getRoomWaterDrainPerHour(bath, 0, true, { occupants: 1 })).toBeGreaterThan(0);

    // Sanitizing dirty bathhouse draws power until hygiene reaches 100
    expect(isRoomAutoCutOff({ ...bath, mode: 'clean', hygiene: 60 }, 0, { occupants: 0 })).toBe(false);
    expect(getRoomPowerDrainPerHour({ ...bath, mode: 'clean', hygiene: 60 }, 0, { occupants: 0 })).toBeGreaterThan(0);

    // 24h profile charges bathhouse power only on bathe hours (default 20:00)
    const s = makeSampleState();
    s.schedules = createDefaultSchedules();
    s.rooms.push(bath);
    s.dwellers = [
      { ...s.dwellers[0], id: 70, roomId: s.rooms[1].id, homeRoomId: s.rooms[1].id, scheduleId: 'default' },
    ];
    const prof = computeHourlyResourceProfile(s);
    // At 12:00 (work), only diner (idle=0), power (0), and bathhouse (empty=0) -> 0 power drain
    expect(prof.hours[12].powerDrain).toBe(0);
    // At 20:00 (bathe), dweller uses bathhouse -> positive power & water drain
    expect(prof.hours[20].bathingCount).toBe(1);
    expect(prof.hours[20].powerDrain).toBeGreaterThan(0);
  });
});

describe('Vault Door Automated Defense & Farm-Style Power/Water Plants', () => {
  it('supports weapon-dependent auto-defense attributes, Lv.3 dual-weapon slots, and upgrade costs', () => {
    const doorLv1 = { id: 1, type: 'door', row: 0, col: 1, width: 3, level: 1, progress: 0, ready: false, rushRisk: 0, incident: null, doorWeapons: ['pistol', 'laser'] };
    const doorLv2 = { ...doorLv1, level: 2 };
    const doorLv3 = { ...doorLv1, level: 3, doorWeapons: ['laser', 'seele_scythe'] };

    // Lv.1 & Lv.2 allow 1 weapon slot; Lv.3 unlocks dual weapons
    expect(getDoorMaxWeaponSlots(doorLv1)).toBe(1);
    expect(getDoorMaxWeaponSlots(doorLv2)).toBe(1);
    expect(getDoorMaxWeaponSlots(doorLv3)).toBe(2);
    expect(getDoorMountedWeapons(doorLv1)).toEqual(['pistol']);
    expect(getDoorMountedWeapons({ ...doorLv3, doorWeapons: ['fist', 'plasma'] })).toEqual(['plasma']);
    expect(getDoorMountedWeapons(doorLv3)).toEqual(['laser', 'seele_scythe']);

    // Upgrade costs: Lv.2 = 240, Lv.3 = 520, Lv.3 -> null
    expect(getRoomUpgradeCost(doorLv1)).toBe(240);
    expect(getRoomUpgradeCost(doorLv2)).toBe(520);
    expect(getRoomUpgradeCost(doorLv3)).toBeNull();

    // Attack attributes derive strictly from mounted weapons
    const pistolStats = getDoorTurretWeaponStats('pistol');
    const laserStats = getDoorTurretWeaponStats('laser');
    const scytheStats = getDoorTurretWeaponStats('seele_scythe');
    expect(pistolStats.atk).toBe(6);
    expect(pistolStats.atkType).toBe('物理');
    expect(pistolStats.ammoKind).toBe('ammo9mm');
    expect(laserStats.atk).toBe(14);
    expect(laserStats.atkType).toBe('能量');
    expect(laserStats.ammoKind).toBeNull();
    expect(scytheStats.atk).toBe(24);
    expect(scytheStats.atkType).toBe('量子');
    expect(scytheStats.rangeType).toBe('近战');

    const dualSum = getDoorDefenseSummary(doorLv3, { ammo9mm: 0, ammo556: 0 }, 'raider');
    expect(dualSum.mountedCount).toBe(2);
    expect(dualSum.totalAtk).toBe(14 + 24);
    expect(dualSum.atkTypes).toEqual(['能量', '量子']);
    expect(dualSum.combinedDps).toBeGreaterThan(laserStats.baseDps + scytheStats.baseDps);
  });

  it('keeps Vault Door at 0.0/h idle standby and draws exact full rated load when attacking', () => {
    const door = { id: 1, type: 'door', row: 0, col: 1, width: 3, level: 3, progress: 0, ready: false, rushRisk: 0, incident: null, doorWeapons: ['pistol', 'laser'] };
    // Idle: 0.0/h
    expect(isRoomAutoCutOff(door, 0)).toBe(true);
    expect(getRoomPowerDrainPerHour(door, 0)).toBe(0);

    // Attacking without weapons or without electricity: 0.0/h
    const raid = { type: 'raider' as const, hp: 120, maxHp: 120 };
    expect(isRoomAutoCutOff({ ...door, doorWeapons: [], incident: raid }, 0)).toBe(true);
    expect(getRoomPowerDrainPerHour({ ...door, doorWeapons: [], incident: raid }, 0)).toBe(0);
    expect(isRoomAutoCutOff({ ...door, incident: raid }, 0, { powerZero: true })).toBe(true);
    expect(getRoomPowerDrainPerHour({ ...door, incident: raid }, 0, { powerZero: true })).toBe(0);

    // Attacking with mounted weapon & power online: exact full rated load (Lv.3 3.8/cell * 2.65 widthMult = 10.07/h, no 1.25x extra surge)
    const activeDoor = { ...door, incident: raid };
    expect(isRoomAutoCutOff(activeDoor, 0)).toBe(false);
    expect(isRoomPowered(activeDoor, 3, 0)).toBe(true);
    expect(getRoomPowerDrainPerHour(activeDoor, 0)).toBeCloseTo(3.8 * 2.65, 5);
  });

  it('runs Power and Water plants automatically like Farm and auto-cuts on full storage or blackout', () => {
    const powerRm = { id: 2, type: 'power', row: 1, col: 1, width: 2, level: 1, progress: 0, ready: false, rushRisk: 0, incident: null };
    const waterRm = { id: 3, type: 'water', row: 1, col: 3, width: 2, level: 1, progress: 0, ready: false, rushRisk: 0, incident: null };
    const worker = { ...makeSampleState().dwellers[0], id: 88, status: 'vault' as const, downed: false, detained: false };

    // Unmanned auto-production > 0, and assigned workers boost output further
    expect(isRoomAutoCutOff(powerRm, 0)).toBe(false);
    expect(isRoomPowered(powerRm, 3, 0)).toBe(true);
    expect(getRoomProductionRate(powerRm, [])).toBeGreaterThan(0);
    expect(getRoomProdPerHour(powerRm, [])).toBeGreaterThan(0);
    expect(getRoomProdPerHour(powerRm, [{ ...worker, roomId: 2 }])).toBeGreaterThan(getRoomProdPerHour(powerRm, []));

    expect(isRoomAutoCutOff(waterRm, 0)).toBe(false);
    expect(isRoomPowered(waterRm, 0, 0)).toBe(true);
    expect(getRoomProductionRate(waterRm, [])).toBeGreaterThan(0);
    expect(getRoomProdPerHour(waterRm, [])).toBeGreaterThan(0);
    expect(getRoomProdPerHour(waterRm, [{ ...worker, roomId: 3 }])).toBeGreaterThan(getRoomProdPerHour(waterRm, []));
    expect(getRoomPowerDrainPerHour(waterRm, 0)).toBeGreaterThan(0);

    // Full storage / powerZero cuts power cleanly to 0
    expect(isRoomAutoCutOff(powerRm, 1, { powerFull: true })).toBe(true);
    expect(isRoomPowered(powerRm, 0, 1, { powerFull: true })).toBe(false);
    expect(isRoomAutoCutOff(waterRm, 1, { waterFull: true })).toBe(true);
    expect(getRoomPowerDrainPerHour(waterRm, 1, { waterFull: true })).toBe(0);
    expect(getRoomPowerDrainPerHour(waterRm, 1, { powerZero: true })).toBe(0);

    // Offline settlement produces power & water with zero workers
    const s = makeSampleState();
    s.pauseDrain = true;
    s.power = 10;
    s.water = 10;
    s.rooms = [
      { id: 1, type: 'door', row: 0, col: 1, width: 3, level: 1, progress: 0, ready: false, rushRisk: 0, incident: null, doorWeapons: ['pistol'] },
      powerRm,
      waterRm,
    ];
    s.dwellers = [];
    s.lastSaveTime = Date.now() - 3600 * 1000;
    const report = resolveOfflineProgress(s, Date.now());
    expect(report).not.toBeNull();
    expect(s.power).toBeGreaterThan(10);
    expect(s.water).toBeGreaterThan(10);
  });
});







