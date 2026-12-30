import { describe, expect, it } from 'vitest';
import {
  applyControlPanelSimulation,
  classifyWasteLogEntry,
  computeControlPanelKpis,
  computeExpeditionProgress,
  computeFormationBonus,
  computeSquadStats,
  evaluateMaterialStatus,
  evaluateSquadZoneReadiness,
  filterAndSortDwellers,
  formatClockDuration,
  getWastelandZone,
  groupExpeditionSquads,
  pickSmartAssignDwellers,
  recommendSquadIds,
  resolveWastelandChoice,
  rollWastelandChoice,
  WASTELAND_CHOICES,
  WASTELAND_ZONES,
} from '../ui/modals-logic';

describe('modals-logic', () => {
  it('flags depleted and low-threshold materials accurately', () => {
    expect(evaluateMaterialStatus({ key: 'ammo556', cur: 0, max: 120 }).level).toBe('empty');
    expect(evaluateMaterialStatus({ key: 'ammo556', cur: 8, max: 120 }).level).toBe('low');
    expect(evaluateMaterialStatus({ key: 'ammo556', cur: 80, max: 120 }).level).toBe('ok');
    expect(evaluateMaterialStatus({ key: 'wasteScrap', cur: 90, max: 100 }).badge).toBe('即将满仓');
  });

  it('simulates +1 power plant and BTC mining shutdown in 24h profile', () => {
    const base = Array.from({ length: 24 }, (_, hour) => ({
      hour,
      powerProd: 20,
      powerDrain: 24,
      powerNet: -4,
      foodProd: 10,
      foodDrain: 6,
      foodNet: 4,
      waterProd: 8,
      waterDrain: 6,
      waterNet: 2,
      computeProd: 1,
      computeDrain: 0.6,
      computeNet: 0.4,
      btcRatePerH: 0.0005,
    }));

    const sim = applyControlPanelSimulation(base, {
      addPowerPlant: true,
      simPowerPlantOutput: 18,
      shutDownMining: true,
      miningRoomCount: 1,
      miningPowerPerHour: 10,
      miningComputePerHour: 0.6,
    });
    expect(sim[0].powerProd).toBe(38);
    expect(sim[0].powerDrain).toBe(14);
    expect(sim[0].powerNet).toBe(24);
    expect(sim[0].btcRatePerH).toBe(0);
    expect(sim[0].computeNet).toBeCloseTo(1, 5);

    const kpi = computeControlPanelKpis(sim, 'power', {
      miningRoomCount: 1,
      shutDownMining: true,
      realMiningActive: true,
    });
    expect(kpi.netDay).toBe(576);
    expect(kpi.miningLabel).toBe('模拟关停');
    expect(kpi.btcDayTotal).toBe(0);
  });

  it('computes squad stats, recommends top 3 eligible dwellers, and groups squads', () => {
    const pool = [
      { id: 1, name: '艾莲', level: 2, hp: 100, maxHp: 100, endurance: 7, atk: 34, pdef: 15, mdef: 12, rangeType: '近战' as const, legend: true },
      { id: 2, name: '优香', level: 2, hp: 100, maxHp: 100, endurance: 6, atk: 30, pdef: 12, mdef: 14, rangeType: '远程' as const, legend: true },
      { id: 3, name: '林默', level: 1, hp: 80, maxHp: 100, endurance: 4, atk: 18, pdef: 10, mdef: 8, rangeType: '远程' as const },
      { id: 4, name: '伤员', level: 5, hp: 0, maxHp: 120, endurance: 9, atk: 45, pdef: 20, mdef: 20, rangeType: '近战' as const, downed: true },
      { id: 5, name: '赵凯', level: 1, hp: 90, maxHp: 90, endurance: 5, atk: 22, pdef: 11, mdef: 9, rangeType: '近战' as const },
    ];
    const rec = recommendSquadIds(pool, 3);
    expect(rec).toEqual([1, 2, 5]);

    const stats = computeSquadStats(pool.filter((p) => rec.includes(p.id)));
    expect(stats.count).toBe(3);
    expect(stats.isReady).toBe(true);
    expect(stats.meleeCount).toBe(2);
    expect(stats.rangedCount).toBe(1);
    expect(stats.totalAtk).toBe(86);

    const grouped = groupExpeditionSquads([
      {
        id: 1,
        name: '艾莲',
        hp: 90,
        maxHp: 100,
        waste: {
          squadId: 'sq_1',
          squadName: '先锋 1 队',
          isSquadLeader: true,
          dist: 1.8,
          time: 30,
          caps: 40,
          stim: 1,
          scrapMetal: 2,
          carryStim: 2,
          carryRad: 1,
          lootItems: [{ kind: 'weapon', id: 'laser', name: '激光步枪', rarity: 'rare', count: 1 }],
          timeline: [
            { t: 25, dist: 1.5, actor: '艾莲', kind: 'combat', text: '击退野生发光尸鬼' },
            { t: 0, dist: 0, actor: '艾莲', kind: 'start', text: '开赴避难所外围' },
          ],
          logs: ['发现瓶盖'],
        },
      },
      {
        id: 2,
        name: '优香',
        hp: 95,
        maxHp: 100,
        waste: {
          squadId: 'sq_1',
          squadName: '先锋 1 队',
          dist: 1.7,
          time: 28,
          caps: 25,
          radaway: 1,
          recycledPlastic: 1,
          carryStim: 0,
          carryRad: 0,
          lootItems: [
            { kind: 'weapon', id: 'laser', name: '激光步枪', rarity: 'rare', count: 1 },
            { kind: 'pet', id: 'dog', name: '废土牧羊犬', rarity: 'common', count: 1 },
          ],
          timeline: [{ t: 12, dist: 0.7, actor: '优香', kind: 'loot', text: '搜刮旧加油站' }],
          logs: ['侦查顺利'],
        },
      },
      { id: 9, name: '旧档独行者', hp: 70, maxHp: 100, waste: { dist: 0.9, caps: 10, carryStim: 1, carryRad: 0, gear: ['10mm手枪'], logs: ['行进中'] } },
    ]);
    expect(grouped).toHaveLength(2);
    expect(grouped[0].caps).toBe(65);
    expect(grouped[0].stim).toBe(1);
    expect(grouped[0].radaway).toBe(1);
    expect(grouped[0].scrapMetal).toBe(2);
    expect(grouped[0].recycledPlastic).toBe(1);
    expect(grouped[0].members).toHaveLength(2);
    expect(grouped[0].lootItems).toHaveLength(2);
    expect(grouped[0].lootItems.find((i) => i.id === 'laser')?.count).toBe(2);
    expect(grouped[0].timeline.map((t) => t.t)).toEqual([0, 12, 25]);
    expect(grouped[1].name).toContain('旧档独行者');
    expect(grouped[1].lootItems[0].name).toBe('10mm手枪');
  });

  it('computes expedition progress, ETA, and log classification accurately', () => {
    expect(formatClockDuration(65)).toBe('01:05');
    expect(formatClockDuration(3661)).toBe('1:01:01');

    const activeProg = computeExpeditionProgress({
      dist: 3.0,
      time: 50,
      returning: false,
      returnTime: 0,
      avgAgility: 5,
      eventTimer: 7.2,
    });
    expect(activeProg.progressPct).toBe(50);
    expect(activeProg.phaseLabel).toBe('探索中');
    expect(activeProg.remainingSec).toBe(50);
    expect(activeProg.remainingLabel).toBe('预计剩余 00:50');
    expect(activeProg.nextEventSec).toBe(8);

    const returningProg = computeExpeditionProgress({
      dist: 4.2,
      time: 70,
      returning: true,
      returnTime: 8.3,
      avgAgility: 5,
    });
    expect(returningProg.phaseLabel).toBe('返程中');
    expect(returningProg.remainingLabel).toBe('返程剩余 00:09');

    expect(classifyWasteLogEntry('[1.2km] 击退野生发光尸鬼 (+40瓶盖)').kind).toBe('combat');
    expect(classifyWasteLogEntry('[抉择] 遭遇【掠夺者哨卡】，等待指令…').kind).toBe('choice');
    expect(classifyWasteLogEntry('[现场补给] 为 艾莲 注射治疗针').kind).toBe('supply');
    expect(classifyWasteLogEntry('[0.8km] 误入辐射风暴').kind).toBe('hazard');
  });

  it('evaluates wasteland zone readiness accurately and filters/sorts dwellers', () => {
    expect(WASTELAND_ZONES).toHaveLength(3);
    expect(getWastelandZone('unknown').id).toBe('outskirts');
    const ruins = getWastelandZone('ruins');
    expect(evaluateSquadZoneReadiness({ count: 3, totalAtk: 40, avgEndurance: 3 }, ruins).tone).toBe('risky');
    expect(evaluateSquadZoneReadiness({ count: 3, totalAtk: 130, avgEndurance: 6 }, ruins).tone).toBe('safe');

    const dwellers = [
      { id: 1, status: 'vault', level: 1, hp: 100, maxHp: 100, power: 10 },
      { id: 2, status: 'vault', level: 3, hp: 60, maxHp: 100, power: 35, rad: 10 },
      { id: 3, status: 'door', level: 2, hp: 100, maxHp: 100, power: 20 },
      { id: 4, status: 'wasteland', level: 4, hp: 80, maxHp: 100, power: 40 },
    ];
    expect(filterAndSortDwellers(dwellers, 'injured', 'default').map((d) => d.id)).toEqual([2]);
    expect(filterAndSortDwellers(dwellers, 'door', 'default').map((d) => d.id)).toEqual([3]);
    expect(filterAndSortDwellers(dwellers, 'all', 'power').map((d) => d.id)).toEqual([4, 2, 3, 1]);
    expect(filterAndSortDwellers(dwellers, 'vault', 'hp').map((d) => d.id)).toEqual([2, 1]);
  });

  it('computes tactical squad formation bonuses and caps correctly', () => {
    expect(computeFormationBonus(0, 0).tone).toBe('muted');
    const meleeOnly = computeFormationBonus(3, 0);
    expect(meleeOnly.dmgReducePct).toBe(24);
    expect(meleeOnly.radReducePct).toBe(0);
    const rangedOnly = computeFormationBonus(0, 3);
    expect(rangedOnly.capsBonusPct).toBe(27);
    expect(rangedOnly.dmgReducePct).toBe(0);
    const balanced = computeFormationBonus(2, 1);
    expect(balanced.label).toBe('攻守协同阵');
    expect(balanced.dmgReducePct).toBe(16);
    expect(balanced.capsBonusPct).toBe(9);
    expect(balanced.radReducePct).toBe(15);
    const capped = computeFormationBonus(5, 5);
    expect(capped.dmgReducePct).toBe(28);
    expect(capped.capsBonusPct).toBe(32);
  });

  it('smart-assigns best matched dwellers and resolves wasteland choices', () => {
    const candidates = [
      { id: 1, name: '现岗', status: 'vault', roomId: 10, hp: 100, maxHp: 100, statValue: 9 },
      { id: 2, name: '强壮闲人', status: 'vault', roomId: null, hp: 100, maxHp: 100, statValue: 6 },
      { id: 3, name: '独苗电工', status: 'vault', roomId: 2, roomType: 'power', roomPriority: 0, isSoleWorkerInRoom: true, hp: 100, maxHp: 100, statValue: 7 },
      { id: 4, name: '宿舍帮手', status: 'vault', roomId: 3, roomType: 'quarters', hp: 100, maxHp: 100, statValue: 5 },
      { id: 5, name: '倒地', status: 'vault', roomId: null, hp: 0, maxHp: 100, downed: true, statValue: 10 },
    ];
    const res = pickSmartAssignDwellers(candidates, 10, 1, 3, 'S');
    expect(res.needed).toBe(2);
    expect(res.picked.map((p) => p.id)).toEqual([2, 4]);
    expect(res.summary).toContain('强壮闲人(S6)');

    expect(WASTELAND_CHOICES.length).toBeGreaterThanOrEqual(3);
    const ch = rollWastelandChoice(() => 0.1);
    const form = computeFormationBonus(2, 1);
    const zone = getWastelandZone('industrial');
    const outA = resolveWastelandChoice(ch, 'a', { zone, formation: form, squadAtk: 90, avgEndurance: 5, rng: () => 0.2 });
    const outB = resolveWastelandChoice(ch, 'b', { zone, formation: form, squadAtk: 90, avgEndurance: 5, rng: () => 0.2 });
    expect(outA.caps).toBeGreaterThan(outB.caps);
    expect(outB.dmg).toBeLessThanOrEqual(outA.dmg);
  });
});

