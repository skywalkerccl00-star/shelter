export const SPECIAL_KEYS = ['S', 'P', 'E', 'C', 'I', 'A', 'L'] as const;
export type SpecialKey = typeof SPECIAL_KEYS[number];

export const SPECIAL_LABELS: Record<SpecialKey, string> = {
  S: '力量',
  P: '感知',
  E: '耐力',
  C: '魅力',
  I: '智力',
  A: '敏捷',
  L: '幸运',
};

export const SPECIAL_DESC: Record<SpecialKey, string> = {
  S: '发电效率与近战攻击力',
  P: '净水效率与废土探索',
  E: '生命上限、抗辐射与耐力',
  C: '无线电吸引与社交效率',
  I: '医疗/科学研发与算力',
  A: '餐厅效率与攻击速度',
  L: '暴击率、加速成功率与掉落',
};

export interface RadarPoint {
  key: SpecialKey;
  label: string;
  base: number;
  eff: number;
  boosted: boolean;
  x: number;
  y: number;
  baseX: number;
  baseY: number;
  labelX: number;
  labelY: number;
  textAnchor: 'start' | 'middle' | 'end';
}

export interface SpecialRadarModel {
  cx: number;
  cy: number;
  radius: number;
  maxStat: number;
  rings: string[];
  spokes: Array<{ x1: number; y1: number; x2: number; y2: number }>;
  points: RadarPoint[];
  effPolygon: string;
  basePolygon: string;
  totalBase: number;
  totalEff: number;
  totalBonus: number;
  hasBoost: boolean;
}

function clampStat(v: number, maxStat: number): number {
  if (!Number.isFinite(v)) return 1;
  return Math.max(0, Math.min(maxStat, v));
}

function fmtCoord(n: number): string {
  return (Math.round(n * 10) / 10).toString();
}

export function buildSpecialRadarModel(
  baseStats: Partial<Record<SpecialKey, number>>,
  effStats: Partial<Record<SpecialKey, number>>,
  opts?: { cx?: number; cy?: number; radius?: number; labelOffset?: number; maxStat?: number },
): SpecialRadarModel {
  const cx = opts?.cx ?? 124;
  const cy = opts?.cy ?? 108;
  const radius = opts?.radius ?? 68;
  const labelOffset = opts?.labelOffset ?? 28;
  const maxStat = opts?.maxStat ?? 10;
  const count = SPECIAL_KEYS.length;

  const angleFor = (idx: number) => -Math.PI / 2 + (idx * 2 * Math.PI) / count;
  const coordAt = (idx: number, r: number) => {
    const a = angleFor(idx);
    return { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r };
  };

  const ringLevels = [0.25, 0.5, 0.75, 1.0];
  const rings = ringLevels.map((lvl) =>
    SPECIAL_KEYS.map((_, i) => {
      const p = coordAt(i, radius * lvl);
      return `${fmtCoord(p.x)},${fmtCoord(p.y)}`;
    }).join(' '),
  );

  const spokes = SPECIAL_KEYS.map((_, i) => {
    const p = coordAt(i, radius);
    return { x1: cx, y1: cy, x2: Math.round(p.x * 10) / 10, y2: Math.round(p.y * 10) / 10 };
  });

  let totalBase = 0;
  let totalEff = 0;
  let hasBoost = false;

  const points: RadarPoint[] = SPECIAL_KEYS.map((key, i) => {
    const rawBase = Number(baseStats[key] ?? 1);
    const rawEff = Number(effStats[key] ?? rawBase);
    const base = clampStat(rawBase, maxStat);
    const eff = clampStat(rawEff, maxStat);
    const boosted = eff > base;
    if (boosted) hasBoost = true;
    totalBase += Math.round(base);
    totalEff += Math.round(eff);

    const pEff = coordAt(i, radius * (eff / maxStat));
    const pBase = coordAt(i, radius * (base / maxStat));
    const a = angleFor(i);
    const cosA = Math.cos(a);
    const extraX = Math.abs(cosA) > 0.35 ? 4 * Math.sign(cosA) : 0;
    const pLbl = coordAt(i, radius + labelOffset);
    const textAnchor: 'start' | 'middle' | 'end' =
      Math.abs(cosA) < 0.2 ? 'middle' : cosA > 0 ? 'start' : 'end';

    return {
      key,
      label: SPECIAL_LABELS[key],
      base: Math.round(base),
      eff: Math.round(eff),
      boosted,
      x: Math.round(pEff.x * 10) / 10,
      y: Math.round(pEff.y * 10) / 10,
      baseX: Math.round(pBase.x * 10) / 10,
      baseY: Math.round(pBase.y * 10) / 10,
      labelX: Math.round((pLbl.x + extraX) * 10) / 10,
      labelY: Math.round(pLbl.y * 10) / 10,
      textAnchor,
    };
  });

  const effPolygon = points.map((p) => `${p.x},${p.y}`).join(' ');
  const basePolygon = points.map((p) => `${p.baseX},${p.baseY}`).join(' ');

  return {
    cx,
    cy,
    radius,
    maxStat,
    rings,
    spokes,
    points,
    effPolygon,
    basePolygon,
    totalBase,
    totalEff,
    totalBonus: totalEff - totalBase,
    hasBoost,
  };
}
