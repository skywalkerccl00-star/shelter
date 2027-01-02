import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { MOTION_LIGHT_CONFIG, OPS_MAINT_CONFIG } from '../core/config';
import {
  applyManualCleanTrashStep,
  applyManualMaintainStep,
  clearRoomTrashByCrew,
  getRoomAgingEfficiencyMult,
  getRoomTrashHappinessPenalty,
  pickNextCleanupRoomId,
  pickNextMaintenanceRoomId,
  stepRoomAgingMaintenance,
  stepRoomMotionLight,
} from '../core/rules';
import { migrateSaveState } from '../core/save-repository';
import type { GameState, RoomState } from '../types/game';

function makeRoom(overrides: Partial<RoomState> = {}): RoomState {
  return {
    id: 10,
    type: 'power',
    row: 1,
    col: 0,
    width: 2,
    level: 1,
    progress: 0,
    ready: false,
    rushRisk: 18,
    incident: null,
    hp: 100,
    maxHp: 100,
    damaged: false,
    ...overrides,
  };
}

function makeState(rooms: RoomState[] = [makeRoom()]): GameState {
  return {
    power: 100,
    food: 80,
    water: 80,
    caps: 500,
    stim: 4,
    radaway: 3,
    day: 1,
    rooms,
    dwellers: [
      {
        id: 1,
        name: '维修员',
        gender: 'M',
        level: 2,
        xp: 0,
        hp: 100,
        maxHp: 100,
        rad: 0,
        happy: 85,
        special: { S: 6, P: 4, E: 4, C: 3, I: 5, A: 3, L: 3 },
        weapon: 'fist',
        outfit: 'vault',
        pet: 'none',
        other: 'none',
        status: 'vault',
        roomId: 10,
        homeRoomId: 10,
      },
    ],
    invWeapons: [],
    invOutfits: [],
    invPets: [],
    invOthers: [],
    unlockedOutposts: [],
    tempC: 22,
  };
}

describe('PRD v8.1: Motion-Sensor Lighting & Maintenance/Trash Loops', () => {
  it('PRD8-13: dims empty powered rooms after 5s and fades smoothly', () => {
    const room = makeRoom({ lightOn: true, lightOffTimer: 0, lightLevel: 1 });
    // Empty for 4.9s -> still ON
    const mid = stepRoomMotionLight(room, false, false, 4.9, true);
    expect(mid.lightOn).toBe(true);
    expect(mid.lightLevel).toBe(1);

    // Reach 5.0s -> light switches OFF and starts smooth fade
    const offStart = stepRoomMotionLight(room, false, false, 0.1, true);
    expect(offStart.lightOn).toBe(false);
    expect(offStart.lightLevel).toBeGreaterThan(0);
    expect(offStart.lightLevel).toBeLessThan(1);

    // Finish fade
    const offDone = stepRoomMotionLight(room, false, false, MOTION_LIGHT_CONFIG.fadeSec + 0.1, true);
    expect(offDone.lightOn).toBe(false);
    expect(offDone.lightLevel).toBe(0);

    // Someone enters/passes through -> immediately ON, resets countdown
    const backOn = stepRoomMotionLight(room, true, false, 0.1, true);
    expect(backOn.lightOn).toBe(true);
    expect(backOn.lightOffTimer).toBe(0);
    expect(backOn.lightLevel).toBeGreaterThan(0);
  });

  it('PRD8-13: honors exemptions and keeps unpowered rooms dark', () => {
    const exemptRoom = makeRoom({ lightOn: false, lightOffTimer: 5, lightLevel: 0 });
    const exemptRes = stepRoomMotionLight(exemptRoom, false, true, 1.0, true);
    expect(exemptRes.lightOn).toBe(true);
    expect(exemptRes.lightOffTimer).toBe(0);
    expect(exemptRes.lightLevel).toBe(1);

    const blackoutRoom = makeRoom({ lightOn: true, lightOffTimer: 0, lightLevel: 1 });
    const darkRes = stepRoomMotionLight(blackoutRoom, true, true, 0.5, false);
    expect(darkRes.lightOn).toBe(false);
    expect(darkRes.lightLevel).toBe(0);
  });

  it('PRD8-14: keeps aged strictly independent from post-incident damaged', () => {
    const room = makeRoom({ aged: true, agedProg: 0, damaged: false, hp: 100, maxHp: 100 });
    expect(getRoomAgingEfficiencyMult(room)).toBe(OPS_MAINT_CONFIG.agedEffMult);
    expect(room.damaged).toBe(false);
    expect(room.hp).toBe(100);

    const state = makeState([room]);
    // Free slower manual maintenance takes multiple steps with cooldown
    const step1 = applyManualMaintainStep(room);
    expect(step1.ok).toBe(true);
    expect(step1.completed).toBe(false);
    expect(step1.prog).toBe(OPS_MAINT_CONFIG.manualMaintStepProg);

    // During cooldown -> rejected
    const blocked = applyManualMaintainStep(room);
    expect(blocked.ok).toBe(false);

    // Finish manual maintenance
    room.manualMaintCd = 0;
    applyManualMaintainStep(room);
    room.manualMaintCd = 0;
    const finalStep = applyManualMaintainStep(room);
    expect(finalStep.completed).toBe(true);
    expect(room.aged).toBe(false);
    expect(getRoomAgingEfficiencyMult(room)).toBe(1);
    expect(room.damaged).toBe(false);

    // Repair center crew finishes aged room smoothly
    const agedRoom2 = makeRoom({ id: 11, aged: true, agedProg: 0 });
    const progRes = stepRoomAgingMaintenance(agedRoom2, state.dwellers, 10, 2);
    expect(progRes.completed).toBe(true);
    expect(agedRoom2.aged).toBe(false);
  });

  it('PRD8-14: handles household trash clamping, happiness penalty, manual vs crew cleanup', () => {
    const room = makeRoom({ trashCount: 1 });
    expect(getRoomTrashHappinessPenalty(room)).toBe(0);

    room.trashCount = 2;
    expect(getRoomTrashHappinessPenalty(room)).toBe(OPS_MAINT_CONFIG.trashHappyPenalty);

    const state = makeState([room]);
    const manual = applyManualCleanTrashStep(state, room);
    expect(manual.ok).toBe(true);
    expect(manual.remaining).toBe(1);
    expect(manual.scrapGained).toBeCloseTo(OPS_MAINT_CONFIG.scrapPerTrash * OPS_MAINT_CONFIG.manualCleanScrapMult, 3);

    // Crew cleanup yields full scrap per unit and zeroes trash
    room.trashCount = 3;
    const prevScrap = (state.materials?.wasteScrap || 0);
    const crew = clearRoomTrashByCrew(state, room);
    expect(crew.clearedUnits).toBe(3);
    expect(room.trashCount).toBe(0);
    expect((state.materials?.wasteScrap || 0) - prevScrap).toBeCloseTo(3 * OPS_MAINT_CONFIG.scrapPerTrash, 3);
  });

  it('PRD8-14: prioritizes damaged before aged and picks dirtiest room for cleanup', () => {
    const rAged = makeRoom({ id: 1, aged: true, damaged: false, trashCount: 1 });
    const rDmg = makeRoom({ id: 2, aged: false, damaged: true, trashCount: 3 });
    const rClean = makeRoom({ id: 3, aged: false, damaged: false, trashCount: 0 });

    expect(pickNextMaintenanceRoomId([rAged, rClean])).toBe(1);
    expect(pickNextMaintenanceRoomId([rAged, rDmg, rClean])).toBe(2);
    expect(pickNextCleanupRoomId([rAged, rDmg, rClean])).toBe(2);
    expect(pickNextCleanupRoomId([rClean])).toBeNull();
  });

  it('migrateSaveState defaults PRD v8.1 fields safely on older saves', () => {
    const legacy = makeState([
      { id: 1, type: 'power', row: 1, col: 0, width: 2, level: 1, progress: 0, ready: false, rushRisk: 18, incident: null },
    ]);
    const migrated = migrateSaveState(legacy, 4);
    const rm = migrated.rooms[0];
    expect(rm.aged).toBe(false);
    expect(rm.agedProg).toBe(0);
    expect(rm.trashCount).toBe(0);
    expect(rm.lightOn).toBe(true);
    expect(rm.lightOffTimer).toBe(0);
    expect(rm.lightLevel).toBe(1);
  });

  it('keeps guardrails intact: no .force-landscape or P0-P3 labels in UI', () => {
    const mainCss = readFileSync(resolve('css/main.css'), 'utf8');
    const modalsCss = readFileSync(resolve('css/modals.css'), 'utf8');
    const html = readFileSync(resolve('index.html'), 'utf8');
    expect(mainCss).not.toContain('.force-landscape');
    expect(modalsCss).not.toContain('.force-landscape');
    expect(html).not.toMatch(/\bP[0-3]\b/);
  });
});
