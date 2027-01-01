import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  BUILD_CATEGORIES,
  CARAVAN_ESCORT_CONFIG,
  STRATA_MILESTONES,
  WATER_BUFFER_CONFIG,
  ZOMBIE_VARIANTS,
} from '../core/config';
import {
  checkStrataMilestone,
  computeStrataTemps,
  ensureForecourtState,
  getCaravanOfferList,
  getControlPanelQuickActionState,
  getHardcoreWaterBufferMult,
  getRoomBuildCategory,
  pickZombieVariant,
  resolveCaravanEscortOutcome,
} from '../core/rules';
import { migrateSaveState } from '../core/save-repository';
import type { GameState } from '../types/game';

function makeBaseState(overrides: Partial<GameState> = {}): GameState {
  return {
    power: 100,
    food: 80,
    water: 80,
    caps: 500,
    stim: 4,
    radaway: 3,
    day: 1,
    rooms: [
      { id: 1, type: 'door', row: 0, col: 0, width: 3, level: 1, progress: 0, ready: false, rushRisk: 0, incident: null },
      { id: 2, type: 'elevator', row: 0, col: 3, width: 1, level: 1, progress: 0, ready: false, rushRisk: 0, incident: null },
      { id: 3, type: 'water', row: 1, col: 4, width: 2, level: 1, progress: 0, ready: false, rushRisk: 18, incident: null },
      { id: 4, type: 'diner', row: 1, col: 6, width: 2, level: 1, progress: 0, ready: false, rushRisk: 18, incident: null },
      { id: 5, type: 'mining', row: 8, col: 4, width: 2, level: 1, progress: 0, ready: false, rushRisk: 18, incident: null },
    ],
    dwellers: [
      {
        id: 1, name: '测试员', gender: 'F', level: 1, xp: 0, hp: 100, maxHp: 100, rad: 0, happy: 80,
        special: { S: 3, P: 5, E: 3, C: 3, I: 4, A: 4, L: 3 },
        weapon: 'fist', outfit: 'vault', pet: 'none', other: 'none',
        status: 'vault', roomId: 4, homeRoomId: null,
      },
    ],
    invWeapons: [],
    invOutfits: [],
    invPets: [],
    invOthers: [],
    unlockedOutposts: [],
    tempC: 22,
    ...overrides,
  };
}

describe('PRD v8 core logic & guardrails', () => {
  it('PRD8-04: zombie variant metadata & picker cover all 4 archetypes', () => {
    expect(Object.keys(ZOMBIE_VARIANTS).sort()).toEqual(['alpha', 'brute', 'runner', 'walker']);
    expect(pickZombieVariant('raider', true, 5, 1, 1)).toBe('alpha');
    expect(pickZombieVariant('roach', false, 1, 1, 2)).toBe('runner');
    const seen = new Set<string>();
    for (let s = 0; s < 40; s++) {
      seen.add(pickZombieVariant('raider', false, 4, 6, s));
    }
    expect(seen.has('walker') || seen.has('brute') || seen.has('runner')).toBe(true);
    expect(seen.has('brute')).toBe(true);
  });

  it('PRD8-05: build category tabs & one-time strata milestones work cleanly', () => {
    expect(BUILD_CATEGORIES.length).toBe(5);
    expect(getRoomBuildCategory('power')).toBe('survival');
    expect(getRoomBuildCategory('medbay')).toBe('comfort');
    expect(getRoomBuildCategory('hvac')).toBe('ops');
    expect(getRoomBuildCategory('mining')).toBe('industry');

    const st = makeBaseState({ caps: 100, lunchboxes: 0 });
    const shale = checkStrataMilestone(st, 4);
    expect(shale?.id).toBe('shale');
    expect(st.caps).toBe(100 + STRATA_MILESTONES[0].caps);
    expect(st.lunchboxes).toBe(1);
    expect(checkStrataMilestone(st, 5)).toBeNull();

    const basalt = checkStrataMilestone(st, 8);
    expect(basalt?.id).toBe('basalt');
    expect(st.strataMilestones).toEqual(['shale', 'basalt']);
  });

  it('PRD8-06: legacy js/ directory removed and vite.config.mts splits room chunks', () => {
    expect(existsSync(resolve(process.cwd(), 'js'))).toBe(false);
    const viteCfg = readFileSync(resolve(process.cwd(), 'vite.config.mts'), 'utf-8');
    expect(viteCfg).toContain('vault-rooms-core');
    expect(viteCfg).toContain('vault-world3d');
    expect(viteCfg).toContain('vault-rooms-exp');
  });

  it('PRD8-07: Day 1-2 hardcore water buffer & optional low-water saving mode', () => {
    const d1 = getHardcoreWaterBufferMult(1, 0.8, false);
    expect(d1.inGrace).toBe(true);
    expect(d1.mult).toBeCloseTo(WATER_BUFFER_CONFIG.graceDrainMult, 4);

    const d3Normal = getHardcoreWaterBufferMult(3, 0.8, true);
    expect(d3Normal.inGrace).toBe(false);
    expect(d3Normal.savingActive).toBe(false);
    expect(d3Normal.mult).toBe(1.0);

    const d3Save = getHardcoreWaterBufferMult(3, 0.25, true);
    expect(d3Save.savingActive).toBe(true);
    expect(d3Save.mult).toBeCloseTo(WATER_BUFFER_CONFIG.saveModeDrainMult, 4);
  });

  it('PRD8-09: control panel quick actions report state accurately', () => {
    const st = makeBaseState();
    const qa = getControlPanelQuickActionState(st);
    expect(qa.canAddWater).toBe(true);
    expect(qa.canAddDiner).toBe(true);
    expect(qa.canShutIndustry).toBe(true);
    expect(qa.canRecallIdle).toBe(true);
    expect(qa.activeIndustryCount).toBe(1);
    expect(qa.idleCount).toBe(1);
  });

  it('PRD8-10: caravan escort victory grants bonus & 20% discount; defeat trims stay only', () => {
    const st = makeBaseState({ caps: 100, lunchboxes: 0 });
    const fc = ensureForecourtState(st);
    fc.caravanDocked = true;
    fc.caravanStaySec = 45;
    const beforeCost = getCaravanOfferList(fc)[0].cost;

    const win = resolveCaravanEscortOutcome(st, true);
    expect(win.capsDelta).toBe(CARAVAN_ESCORT_CONFIG.bonusCaps);
    expect(st.lunchboxes).toBe(1);
    expect(st.forecourt?.discountPct).toBe(20);
    const afterCost = getCaravanOfferList(st.forecourt)[0].cost;
    expect(afterCost).toBeLessThan(beforeCost);

    const lose = resolveCaravanEscortOutcome(st, false);
    expect(lose.capsDelta).toBe(0);
    expect(st.forecourt?.caravanStaySec).toBeLessThan(45);
    expect(st.forecourt?.caravanStaySec).toBeGreaterThanOrEqual(8);
  });

  it('PRD8-11: strata microclimate models loam night cooling & basalt heat islands', () => {
    const st = makeBaseState({ tempC: 22 });
    const night = computeStrataTemps(st, 'night');
    expect(night.heatIslands).toBe(1);
    expect(night.loam).toBeLessThan(night.shale);
    expect(night.basalt).toBeGreaterThan(night.shale);
    expect(night.summaryText).toContain('浅土');
    expect(night.summaryText).toContain('页岩');
    expect(night.summaryText).toContain('玄武岩');
  });

  it('Migration defaults new PRD v8 fields and keeps no .force-landscape CSS regressions', () => {
    const raw = makeBaseState();
    delete raw.strataMilestones;
    delete raw.waterSavingMode;
    const migrated = migrateSaveState(raw, 4);
    expect(migrated.strataMilestones).toEqual([]);
    expect(migrated.waterSavingMode).toBe(false);
    expect(migrated.forecourt?.discountPct).toBe(0);
    expect(migrated.forecourt?.discountTimerSec).toBe(0);

    const mainCss = readFileSync(resolve(process.cwd(), 'css/main.css'), 'utf-8');
    const modalsCss = readFileSync(resolve(process.cwd(), 'css/modals.css'), 'utf-8');
    expect(mainCss).not.toContain('.force-landscape');
    expect(modalsCss).not.toContain('.force-landscape');
  });
});
