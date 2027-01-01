import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { HARDCORE_ROOM_ENERGY, ROOM_TYPES, VAULT_TEMP_CONFIG } from '../core/config';
import { createInitialRooms } from '../core/layout-coords';
import {
  MANUAL_AUTO_COLLECT_SEC,
  applyPostIncidentRoomDamage,
  ensureVaultTempState,
  getRoomDamageEfficiencyMult,
  getRoomPowerDrainPerHour,
  getVaultTempStatus,
  isRoomAutoCutOff,
  pickNextEmergencyPatrolRoomId,
  stepManualRoomAutoCollect,
  stepRoomRepair,
  stepVaultTemperature,
} from '../core/rules';
import { migrateSaveState } from '../core/save-repository';
import { roomIcon } from '../ui/icons';
import type { DwellerState, GameState, RoomState } from '../types/game';

function makeWorker(overrides: Partial<DwellerState> = {}): DwellerState {
  return {
    id: 1,
    name: '测试员',
    gender: 'M',
    level: 1,
    xp: 0,
    hp: 100,
    maxHp: 100,
    rad: 0,
    happy: 85,
    status: 'vault',
    roomId: 10,
    homeRoomId: 10,
    weapon: 'pistol',
    outfit: 'vault',
    pet: 'none',
    other: 'none',
    special: { S: 6, P: 5, E: 5, C: 4, I: 6, A: 6, L: 4 },
    ...overrides,
  };
}

function makeRoom(overrides: Partial<RoomState> = {}): RoomState {
  return {
    id: 10,
    type: 'medbay',
    row: 2,
    col: 2,
    width: 1,
    level: 1,
    progress: 0,
    ready: false,
    rushRisk: 10,
    incident: null,
    hp: 100,
    maxHp: 100,
    damaged: false,
    ...overrides,
  };
}

describe('PRD v7 features & regressions', () => {
  it('PRD7-06: ships compact Minecraft zombie GLB asset under 200KB', () => {
    const glbPath = path.resolve(process.cwd(), 'public/assets/models/zombie.glb');
    expect(fs.existsSync(glbPath)).toBe(true);
    const stat = fs.statSync(glbPath);
    expect(stat.size).toBeGreaterThan(500);
    expect(stat.size).toBeLessThan(200 * 1024);
  });

  it('PRD7-07: removes player-facing P0–P3 power priority badges from HTML & room copy', () => {
    const html = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
    expect(html).not.toMatch(/P[0-3]\s*[·•·]/);
    expect(html).not.toMatch(/P[0-3]\s*关键|P[0-3]\s*基础|P[0-3]\s*工业|P[0-3]\s*算力/);
    for (const cfg of Object.values(ROOM_TYPES)) {
      expect(cfg.desc).not.toMatch(/P[0-3]/);
    }
  });

  it('PRD7-09: manual room auto-collect triggers at 5s and pauses during incidents', () => {
    const med = makeRoom({ type: 'medbay', ready: true, readyElapsed: 0 });
    expect(stepManualRoomAutoCollect(med, 2.5)).toBe(false);
    expect(med.readyElapsed).toBeCloseTo(2.5, 4);

    // Pauses cleanly during active incident
    med.incident = { type: 'fire', hp: 50, maxHp: 50, shotT: 0 };
    expect(stepManualRoomAutoCollect(med, 10)).toBe(false);
    expect(med.readyElapsed).toBeCloseTo(2.5, 4);

    med.incident = null;
    expect(stepManualRoomAutoCollect(med, MANUAL_AUTO_COLLECT_SEC - 2.5)).toBe(true);

    // Stream / auto-bank rooms never trigger manual collect
    const diner = makeRoom({ type: 'diner', ready: true, readyElapsed: 0 });
    expect(stepManualRoomAutoCollect(diner, 10)).toBe(false);
  });

  it('PRD7-08: registers emergency, repair, and hvac rooms in config, energy, layout, and icons', () => {
    const { rooms } = createInitialRooms(1);
    for (const t of ['emergency', 'repair', 'hvac'] as const) {
      expect(ROOM_TYPES[t]).toBeTruthy();
      expect(ROOM_TYPES[t].buildable).toBe(true);
      expect(HARDCORE_ROOM_ENERGY[t]).toBeTruthy();
      expect(roomIcon(t)).toContain('<svg');
      expect(rooms.some(r => r.type === t)).toBe(true);
    }
  });

  it('PRD7-08: HVAC steps temperature toward comfort or forced heating/cooling and clamps bounds', () => {
    const hvac = makeRoom({ id: 30, type: 'hvac', width: 1, level: 2 });
    const state: GameState = {
      power: 100,
      food: 100,
      water: 100,
      caps: 300,
      stim: 2,
      radaway: 2,
      day: 1,
      tempC: 15.5,
      invWeapons: [],
      invOutfits: [],
      invPets: [],
      invOthers: [],
      unlockedOutposts: [],
      rooms: [hvac],
      dwellers: [makeWorker({ roomId: 30, homeRoomId: 30, special: { S: 3, P: 3, E: 3, C: 3, I: 8, A: 3, L: 3 } })],
      quests: [],
      nextId: 40,
    };

    const coldStatus = getVaultTempStatus(state.tempC!);
    expect(coldStatus.zone).toBe('cold');
    expect(coldStatus.happyPenalty).toBeGreaterThan(0);
    expect(coldStatus.prodMult).toBeLessThan(1);

    const res = stepVaultTemperature(state, 5, {
      phase: 'night',
      rooms: state.rooms,
      dwellers: state.dwellers,
      poweredRoomIds: new Set([30]),
    });
    expect(res.hvacMode).toBe('heating');
    expect(hvac.mode).toBe('heating');
    expect(res.tempC).toBeGreaterThan(15.5);

    // Forced cooling lowers temp
    hvac.hvacOverride = 'cooling';
    const beforeCool = state.tempC!;
    const coolRes = stepVaultTemperature(state, 10, {
      phase: 'day',
      rooms: state.rooms,
      dwellers: state.dwellers,
      poweredRoomIds: new Set([30]),
    });
    expect(coolRes.hvacMode).toBe('cooling');
    expect(coolRes.tempC).toBeLessThan(beforeCool);

    // Bounds clamping
    state.tempC = 99;
    expect(ensureVaultTempState(state)).toBe(VAULT_TEMP_CONFIG.maxTempC);
    state.tempC = -20;
    expect(ensureVaultTempState(state)).toBe(VAULT_TEMP_CONFIG.minTempC);
  });

  it('PRD7-08: post-incident room damage reduces efficiency and repair workers restore 100% HP', () => {
    const powerRm = makeRoom({ id: 5, type: 'power', hp: 100, maxHp: 100, damaged: false });
    const dmg = applyPostIncidentRoomDamage(powerRm, 'fire', true);
    expect(dmg.damaged).toBe(true);
    expect(powerRm.damaged).toBe(true);
    expect(powerRm.hp).toBeLessThan(100);
    expect(getRoomDamageEfficiencyMult(powerRm)).toBeLessThan(1);
    expect(getRoomDamageEfficiencyMult(powerRm)).toBeGreaterThanOrEqual(0.45);

    // Door & elevator do not take post-incident structural damage
    const door = makeRoom({ id: 1, type: 'door', hp: 100, maxHp: 100 });
    expect(applyPostIncidentRoomDamage(door, 'raider', true).damaged).toBe(false);

    // Repair workers restore room HP to 100% and clear damaged
    const repWorker = makeWorker({ id: 7, special: { S: 8, P: 4, E: 5, C: 3, I: 6, A: 4, L: 4 } });
    const repOut = stepRoomRepair(powerRm, [repWorker], 10, 2);
    expect(repOut.repaired).toBe(true);
    expect(powerRm.hp).toBe(100);
    expect(powerRm.damaged).toBe(false);
    expect(getRoomDamageEfficiencyMult(powerRm)).toBe(1);
  });

  it('PRD7-08: emergency patrol picker skips elevators and ops rooms scale power drain by dispatch/mode', () => {
    const rooms = [
      makeRoom({ id: 1, type: 'door', row: 0, col: 0 }),
      makeRoom({ id: 2, type: 'elevator', row: 1, col: 1 }),
      makeRoom({ id: 3, type: 'emergency', row: 2, col: 7, mode: 'patrol' }),
      makeRoom({ id: 4, type: 'hvac', row: 4, col: 3, mode: 'heating' }),
    ];
    const picked = pickNextEmergencyPatrolRoomId(rooms, 3, 1);
    expect(picked).not.toBeNull();
    expect(picked).not.toBe(2);
    expect(picked).not.toBe(3);

    expect(isRoomAutoCutOff(rooms[2], 0, { activeDispatch: false })).toBe(true);
    expect(isRoomAutoCutOff(rooms[2], 0, { activeDispatch: true })).toBe(false);
    expect(isRoomAutoCutOff(rooms[3], 0, {})).toBe(false);

    const standbyDrain = getRoomPowerDrainPerHour({ ...rooms[3], mode: 'standby' }, 0, {});
    const heatingDrain = getRoomPowerDrainPerHour({ ...rooms[3], mode: 'heating' }, 1, {});
    expect(heatingDrain).toBeGreaterThan(standbyDrain);
  });

  it('PRD7-08: migrateSaveState backfills tempC, room hp/maxHp/damaged, and ops room modes', () => {
    const legacy = {
      power: 80,
      food: 80,
      water: 80,
      caps: 200,
      stim: 1,
      rooms: [
        { id: 1, type: 'emergency', row: 2, col: 7, width: 1, level: 1, progress: 0, ready: false, rushRisk: 10 },
        { id: 2, type: 'repair', row: 3, col: 6, width: 1, level: 1, progress: 0, ready: false, rushRisk: 10 },
        { id: 3, type: 'hvac', row: 4, col: 3, width: 1, level: 1, progress: 0, ready: false, rushRisk: 10 },
      ],
      dwellers: [],
      nextId: 10,
    };
    const migrated = migrateSaveState(legacy, 4);
    expect(migrated.tempC).toBe(VAULT_TEMP_CONFIG.initialTempC);
    expect(migrated.rooms[0].hp).toBe(100);
    expect(migrated.rooms[0].maxHp).toBe(100);
    expect(migrated.rooms[0].damaged).toBe(false);
    expect(migrated.rooms[0].mode).toBe('patrol');
    expect(migrated.rooms[1].mode).toBe('routine');
    expect(migrated.rooms[2].mode).toBe('standby');
  });
});
