import { describe, expect, it } from 'vitest';
import {
  createDefaultForecourtState,
  ensureForecourtState,
  getCaravanOfferList,
  getForecourtDefenseBonus,
  getForecourtUpgradeCost,
  getForecourtVehicleBonus,
  purchaseCaravanOffer,
  stepForecourtCaravan,
} from '../core/rules';
import {
  createInitialRooms,
  getForecourtZoneRects2D,
  hitTestForecourtZone2D,
} from '../core/layout-coords';
import { FORECOURT_CONFIG } from '../core/config';
import type { GameState } from '../types/game';

function makeMinimalState(overrides: Partial<GameState> = {}): GameState {
  const { rooms } = createInitialRooms(1);
  return {
    power: 100,
    food: 100,
    water: 100,
    caps: 500,
    stim: 2,
    radaway: 2,
    day: 1,
    rooms: rooms as unknown as GameState['rooms'],
    dwellers: [],
    invWeapons: ['pistol'],
    invOutfits: ['vault'],
    invPets: [],
    invOthers: [],
    materials: {
      rawFood: 10,
      ammo9mm: 20,
      ammo556: 8,
      computeUnit: 2,
      scrapMetal: 4,
      recycledPlastic: 4,
      wasteScrap: 0,
    },
    unlockedOutposts: [],
    ...overrides,
  };
}

const MAX_RES = { food: 200, water: 200 };
const MAX_MAT = {
  rawFood: 40,
  ammo9mm: 60,
  ammo556: 40,
  computeUnit: 20,
  scrapMetal: 30,
  recycledPlastic: 30,
  wasteScrap: 30,
};

describe('Forecourt 3-Zone & Automated Caravan Supply', () => {
  it('initializes default forecourt state with automation enabled on legacy saves', () => {
    const s = makeMinimalState();
    delete s.forecourt;
    const fc = ensureForecourtState(s);
    expect(fc.defenseLevel).toBe(1);
    expect(fc.loadingLevel).toBe(1);
    expect(fc.vehicleLevel).toBe(1);
    expect(fc.caravanDocked).toBe(true);
    expect(fc.caravanAutoSupply).toBe(true);
    expect(fc.caravanAutoItems).toContain('food');
    expect(fc.caravanAutoItems).toContain('water');
  });

  it('cycles caravan stay -> depart -> transit -> auto-dock with automatic shortage supply', () => {
    const s = makeMinimalState({
      food: 30, // 15% of 200 (below 45%)
      water: 180, // 90% of 200 (above 45%)
      caps: 200,
      forecourt: {
        ...createDefaultForecourtState(),
        caravanDocked: true,
        caravanStaySec: 5,
        caravanEtaSec: 0,
        caravanThresholdPct: 45,
        caravanAutoSupply: true,
        caravanAutoItems: ['food', 'water'],
      },
    });

    // Stay expires -> caravan departs
    const d1 = stepForecourtCaravan(s, 6, MAX_RES, MAX_MAT);
    expect(d1.departed).toBe(true);
    expect(s.forecourt?.caravanDocked).toBe(false);
    expect(s.forecourt?.caravanEtaSec).toBe(FORECOURT_CONFIG.loading.etaSecByLevel[1]);

    // Transit completes -> arrives and auto-buys only food (water is already above threshold)
    const d2 = stepForecourtCaravan(s, FORECOURT_CONFIG.loading.etaSecByLevel[1] + 1, MAX_RES, MAX_MAT);
    expect(d2.arrived).toBe(true);
    expect(s.forecourt?.caravanDocked).toBe(true);
    expect(d2.autoPurchased.length).toBe(1);
    expect(d2.autoPurchased[0].id).toBe('food');
    expect(s.food).toBe(60);
    expect(s.water).toBe(180);
    expect(s.caps).toBe(200 - d2.autoPurchased[0].cost);
    expect(s.forecourt?.lastAutoSupplyText).toContain('压缩口粮箱');
  });

  it('scales loading bay discounts, amounts, defense mitigation, and vehicle expedition bonuses by level', () => {
    const lv1Offers = getCaravanOfferList({ ...createDefaultForecourtState(), loadingLevel: 1 });
    const lv3Offers = getCaravanOfferList({ ...createDefaultForecourtState(), loadingLevel: 3 });
    const f1 = lv1Offers.find(o => o.id === 'food')!;
    const f3 = lv3Offers.find(o => o.id === 'food')!;
    expect(f3.amount).toBeGreaterThan(f1.amount);
    expect(f3.cost).toBeLessThan(f1.cost);

    expect(getForecourtUpgradeCost('loading', 1)).toBe(260);
    expect(getForecourtUpgradeCost('loading', 3)).toBeNull();

    const def1 = getForecourtDefenseBonus({ ...createDefaultForecourtState(), defenseLevel: 1 });
    const def3 = getForecourtDefenseBonus({ ...createDefaultForecourtState(), defenseLevel: 3 });
    expect(def3.raiderDmgReduction).toBeGreaterThan(def1.raiderDmgReduction);
    expect(def3.autoInterceptDps).toBeGreaterThan(def1.autoInterceptDps);

    const veh1 = getForecourtVehicleBonus({ ...createDefaultForecourtState(), vehicleLevel: 1 });
    const veh3 = getForecourtVehicleBonus({ ...createDefaultForecourtState(), vehicleLevel: 3 });
    expect(veh3.speedMult).toBeGreaterThan(veh1.speedMult);
    expect(veh3.capsBonusMult).toBeGreaterThan(veh1.capsBonusMult);
  });

  it('rejects manual purchases when caravan is in transit or caps insufficient', () => {
    const s = makeMinimalState({
      food: 50,
      caps: 500,
      forecourt: { ...createDefaultForecourtState(), caravanDocked: false, caravanEtaSec: 40 },
    });
    expect(purchaseCaravanOffer(s, 'food', MAX_RES, MAX_MAT).ok).toBe(false);

    s.forecourt!.caravanDocked = true;
    s.caps = 10;
    expect(purchaseCaravanOffer(s, 'food', MAX_RES, MAX_MAT).ok).toBe(false);
  });

  it('computes non-overlapping 2D forecourt hitboxes right of the 3-cell Vault Door', () => {
    const { rooms } = createInitialRooms(1);
    const layout = { x0: 100, y0: 200, cellW: 90, cellH: 70, groundY: 200 };
    const rects = getForecourtZoneRects2D(rooms, layout);
    expect(rects.map(r => r.id)).toEqual(['defense', 'loading', 'vehicle']);
    // Must sit cleanly to the right of the 3-cell door (col 1..3 => xMax = 100 + 4*90 = 460)
    expect(rects[0].x).toBeGreaterThanOrEqual(460);
    expect(rects[0].x + rects[0].w).toBeLessThan(rects[1].x);
    expect(rects[1].x + rects[1].w).toBeLessThan(rects[2].x);

    for (const r of rects) {
      expect(hitTestForecourtZone2D(r.x + r.w * 0.5, r.y + r.h * 0.5, rooms, layout)).toBe(r.id);
    }
    // Inside Vault Door should NOT hit forecourt
    expect(hitTestForecourtZone2D(250, 180, rooms, layout)).toBeNull();
  });
});
