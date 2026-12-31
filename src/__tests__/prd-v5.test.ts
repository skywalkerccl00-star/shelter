import { describe, expect, it } from 'vitest';
import {
  AUTO_MEDBAY_HP_RATIO,
  DINER_OCCUPANT_CAP,
  MEDBAY_REGEN_MULT,
  NO_STIMPAK_HP_RATIO,
  STIMPAK_HEAL_RATIO,
} from '../core/config';
import {
  countRoomOccupants,
  getMaxResources,
  getQuartersPopCap,
  getRoomOccupantCapacity,
  getRoomWorkerCapacity,
  getStimpakHealAmount,
  isStimpakBlocked,
  needsAutoMedbay,
} from '../core/rules';
import { resolveTargetRoomForActivity } from '../core/schedule';
import type { DwellerState, GameState, RoomState } from '../types/game';

function mkRoom(overrides: Partial<RoomState> & { id: number; type: string }): RoomState {
  return {
    row: 1,
    col: 0,
    width: 1,
    level: 1,
    progress: 0,
    ready: false,
    rushRisk: 0,
    incident: null,
    ...overrides,
  };
}

function mkDweller(overrides: Partial<DwellerState> & { id: number }): DwellerState {
  return {
    name: `居民${overrides.id}`,
    gender: 'M',
    level: 1,
    xp: 0,
    hp: 100,
    maxHp: 100,
    rad: 0,
    happy: 85,
    special: { S: 3, P: 3, E: 3, C: 3, I: 3, A: 3, L: 3 },
    weapon: 'fist',
    outfit: 'vault',
    pet: 'none',
    other: 'none',
    status: 'vault',
    roomId: 1,
    ...overrides,
  };
}

describe('PRD v5 — room capacities and dual-pool occupancy', () => {
  it('enforces non-linear diner occupant cap 4 / 8 / 16', () => {
    expect(DINER_OCCUPANT_CAP[1]).toBe(4);
    expect(DINER_OCCUPANT_CAP[2]).toBe(8);
    expect(DINER_OCCUPANT_CAP[3]).toBe(16);
    expect(getRoomOccupantCapacity(mkRoom({ id: 1, type: 'diner', width: 1 }), 'diner')).toBe(4);
    expect(getRoomOccupantCapacity(mkRoom({ id: 2, type: 'diner', width: 2 }), 'diner')).toBe(8);
    expect(getRoomOccupantCapacity(mkRoom({ id: 3, type: 'diner', width: 3 }), 'diner')).toBe(16);
  });

  it('enforces bathhouse capacity 2 / 4 / 6 and worker capacity rules', () => {
    expect(getRoomOccupantCapacity(mkRoom({ id: 1, type: 'bathhouse', width: 1 }), 'bather')).toBe(2);
    expect(getRoomOccupantCapacity(mkRoom({ id: 2, type: 'bathhouse', width: 2 }), 'bather')).toBe(4);
    expect(getRoomOccupantCapacity(mkRoom({ id: 3, type: 'bathhouse', width: 3 }), 'bather')).toBe(6);
    expect(getRoomWorkerCapacity(mkRoom({ id: 4, type: 'door', width: 3 }))).toBe(0);
    expect(getRoomWorkerCapacity(mkRoom({ id: 5, type: 'elevator', width: 1 }))).toBe(0);
    expect(getRoomWorkerCapacity(mkRoom({ id: 6, type: 'power', width: 2 }))).toBe(4);
  });

  it('matches quarters occupancy cap with vault pop cap source of truth', () => {
    const q1 = mkRoom({ id: 1, type: 'quarters', width: 1, level: 1 });
    const q2 = mkRoom({ id: 2, type: 'quarters', width: 2, level: 2 });
    const state = { rooms: [q1, q2] } as unknown as GameState;
    expect(getRoomOccupantCapacity(q1, 'sleep')).toBe(getQuartersPopCap(q1));
    expect(getRoomOccupantCapacity(q2, 'sleep')).toBe(getQuartersPopCap(q2));
    expect(getMaxResources(state).pop).toBe(4 + getQuartersPopCap(q1) + getQuartersPopCap(q2));
  });

  it('keeps medbay worker and patient pools independent and counts travel reservations', () => {
    const med1 = mkRoom({ id: 10, type: 'medbay', width: 1 });
    expect(getRoomOccupantCapacity(med1, 'worker')).toBe(2);
    expect(getRoomOccupantCapacity(med1, 'patient')).toBe(1);

    const dwellers: DwellerState[] = [
      mkDweller({ id: 1, roomId: 10, medbayPatient: false }),
      mkDweller({ id: 2, roomId: 99, travelTargetRoomId: 10, medbayPatient: false }),
      mkDweller({ id: 3, roomId: 10, medbayPatient: true }),
    ];
    expect(countRoomOccupants(med1, dwellers, 'worker')).toBe(2);
    expect(countRoomOccupants(med1, dwellers, 'patient')).toBe(1);
    expect(countRoomOccupants(med1, dwellers, 'any')).toBe(3);
  });

  it('falls back to non-full bathhouse or returns null when all full', () => {
    const b1 = mkRoom({ id: 1, type: 'bathhouse', width: 1 });
    const b2 = mkRoom({ id: 2, type: 'bathhouse', width: 1 });
    const home = mkRoom({ id: 3, type: 'power', width: 1 });
    const rooms = [home, b1, b2];

    const pickB2 = resolveTargetRoomForActivity(
      'bathe',
      rooms,
      home.id,
      home.id,
      { preferredBathhouseId: b1.id },
      rm => rm.id !== b1.id,
    );
    expect(pickB2).toBe(b2.id);

    const allFull = resolveTargetRoomForActivity(
      'bathe',
      rooms,
      home.id,
      home.id,
      { preferredBathhouseId: b1.id },
      () => false,
    );
    expect(allFull).toBeNull();
  });
});

describe('PRD v5 — medical thresholds and stimpak healing', () => {
  it('uses exact PRD constants', () => {
    expect(STIMPAK_HEAL_RATIO).toBe(0.20);
    expect(AUTO_MEDBAY_HP_RATIO).toBe(0.75);
    expect(NO_STIMPAK_HP_RATIO).toBe(0.90);
    expect(MEDBAY_REGEN_MULT).toBe(2.0);
  });

  it('heals 20% maxHp per stimpak', () => {
    expect(getStimpakHealAmount(100)).toBe(20);
    expect(getStimpakHealAmount(150)).toBe(30);
  });

  it('triggers auto-medbay only below 75% HP for active vault dwellers', () => {
    expect(needsAutoMedbay({ status: 'vault', hp: 74, maxHp: 100 })).toBe(true);
    expect(needsAutoMedbay({ status: 'vault', hp: 75, maxHp: 100 })).toBe(false);
    expect(needsAutoMedbay({ status: 'vault', hp: 50, maxHp: 100, downed: true })).toBe(false);
    expect(needsAutoMedbay({ status: 'vault', hp: 50, maxHp: 100, detained: true })).toBe(false);
    expect(needsAutoMedbay({ status: 'wasteland', hp: 20, maxHp: 100 })).toBe(false);
  });

  it('blocks stimpak usage above 90% HP unless downed', () => {
    expect(isStimpakBlocked({ hp: 95, maxHp: 100 })).toBe(true);
    expect(isStimpakBlocked({ hp: 90, maxHp: 100 })).toBe(false);
    expect(isStimpakBlocked({ hp: 95, maxHp: 100, downed: true })).toBe(false);
  });
});
