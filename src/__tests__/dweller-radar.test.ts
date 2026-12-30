import { describe, expect, it } from 'vitest';
import { buildSpecialRadarModel, SPECIAL_KEYS } from '../ui/dweller-radar';

describe('buildSpecialRadarModel', () => {
  it('computes 7 heptagon vertices and totals accurately', () => {
    const base = { S: 5, P: 4, E: 6, C: 7, I: 9, A: 6, L: 5 };
    const eff = { S: 5, P: 4, E: 7, C: 7, I: 10, A: 8, L: 5 };
    const model = buildSpecialRadarModel(base, eff);

    expect(model.points).toHaveLength(SPECIAL_KEYS.length);
    expect(model.rings).toHaveLength(4);
    expect(model.spokes).toHaveLength(7);
    expect(model.totalBase).toBe(42);
    expect(model.totalEff).toBe(46);
    expect(model.totalBonus).toBe(4);
    expect(model.hasBoost).toBe(true);
    expect(model.points.find((p) => p.key === 'I')?.boosted).toBe(true);
    expect(model.points.find((p) => p.key === 'S')?.boosted).toBe(false);
  });

  it('clamps out-of-range stat values within 0..maxStat', () => {
    const model = buildSpecialRadarModel({ S: 12, P: -2 }, { S: 15, P: 0 });
    const sPt = model.points.find((p) => p.key === 'S')!;
    const pPt = model.points.find((p) => p.key === 'P')!;
    expect(sPt.eff).toBe(10);
    expect(sPt.base).toBe(10);
    expect(pPt.eff).toBe(0);
    expect(pPt.base).toBe(0);
    expect(model.hasBoost).toBe(false);
  });

  it('places the first vertex (S) straight up from the center', () => {
    const model = buildSpecialRadarModel({ S: 10 }, { S: 10 }, { cx: 100, cy: 100, radius: 50 });
    expect(model.points[0].x).toBe(100);
    expect(model.points[0].y).toBe(50);
    expect(model.points[0].textAnchor).toBe('middle');
  });
});
