import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { HELICOPTER_CONFIG, TEMP_OVERLAY_CONFIG } from '../core/config';
import {
  classifyPowerOverlayRoom,
  computeRoomMicroTemp,
  getTempOverlayStyle,
  getTempParticleMode,
  isDwellerInRoomFloorBounds,
} from '../core/rules';

describe('PRD v9: Lighting Fix, Title Layout, Portrait View, Helicopter, Heatmaps & Temp FX', () => {
  it('PRD9-01: detects dwellers using foot-Y floor coordinates and ±6px horizontal margin', () => {
    const layout = { x0: 100, groundY: 200, cellW: 80, cellH: 70 };
    const room = { id: 5, row: 2, col: 1, width: 2 }; // x: 180..340, floorY: 340
    const footY = layout.groundY + room.row * layout.cellH - 6; // 334

    // Walking inside room on foot-Y (even with different roomId while passing through)
    expect(isDwellerInRoomFloorBounds({ status: 'vault', roomId: 99, x: 220, y: footY }, room, layout)).toBe(true);
    // Just entering doorway within -6px margin
    expect(isDwellerInRoomFloorBounds({ status: 'vault', roomId: 99, x: 175, y: footY }, room, layout)).toBe(true);
    // One floor above or below -> false
    expect(isDwellerInRoomFloorBounds({ status: 'vault', roomId: 99, x: 220, y: footY - layout.cellH }, room, layout)).toBe(false);
    expect(isDwellerInRoomFloorBounds({ status: 'vault', roomId: 99, x: 220, y: footY + layout.cellH }, room, layout)).toBe(false);
    // Downed dweller -> false
    expect(isDwellerInRoomFloorBounds({ status: 'vault', downed: true, roomId: 5, x: 220, y: footY }, room, layout)).toBe(false);
    // Explicit roomId match -> true even without coords
    expect(isDwellerInRoomFloorBounds({ status: 'vault', roomId: 5 }, room, layout)).toBe(true);
  });

  it('PRD9-02: places short-height landscape @media AFTER default .title-box rule', () => {
    const css = readFileSync(resolve('css/main.css'), 'utf8');
    const baseIdx = css.indexOf('.title-box {');
    const mediaIdx = css.indexOf('@media (max-height: 560px)');
    expect(baseIdx).toBeGreaterThan(-1);
    expect(mediaIdx).toBeGreaterThan(baseIdx);
    expect(css).toContain('grid-template-columns: minmax(150px, auto) 1fr');
  });

  it('PRD9-03 & guardrails: includes native portrait view UI without .force-landscape', () => {
    const html = readFileSync(resolve('index.html'), 'utf8');
    const css = readFileSync(resolve('css/main.css'), 'utf8');
    expect(html).toContain('id="btnEnterPortraitView"');
    expect(html).toContain('id="portraitDock"');
    expect(html).toContain('id="tempParticleCanvas"');
    expect(html).toContain('id="overlayLegend"');
    expect(html).toContain('id="heliBanner"');
    expect(css).not.toContain('.force-landscape');
    expect(html).not.toMatch(/\bP[0-3]\b/);
  });

  it('PRD9-04: uses 20s helicopter cooldown', () => {
    expect(HELICOPTER_CONFIG.cooldownSec).toBe(20);
    const engine = readFileSync(resolve('src/render3d/engine.js'), 'utf8');
    expect(engine).toContain('< 20');
  });

  it('PRD9-05: computes room microclimate temps, color ramp, and power overlay classes', () => {
    // Deep basalt mining room warmer than shallow loam water room
    const mineT = computeRoomMicroTemp(22, { type: 'mining', row: 9, manualOff: false }, true);
    const waterT = computeRoomMicroTemp(22, { type: 'water', row: 1, manualOff: false }, true);
    expect(mineT).toBeGreaterThan(waterT + 8);

    // HVAC pulls room closer to 22°C
    const hvacCold = computeRoomMicroTemp(10, { type: 'hvac', row: 2, manualOff: false }, true);
    expect(hvacCold).toBeGreaterThan(15);

    expect(getTempOverlayStyle(9.3).icon).toBe('❄');
    expect(getTempOverlayStyle(22.0).icon).toBe('');
    expect(getTempOverlayStyle(33.5).icon).toBe('🔥');

    expect(classifyPowerOverlayRoom({ type: 'power', manualOff: false }, 'on')).toBe('generator');
    expect(classifyPowerOverlayRoom({ type: 'mining', manualOff: false }, 'on')).toBe('highLoad');
    expect(classifyPowerOverlayRoom({ type: 'diner', manualOff: false }, 'on')).toBe('normal');
    expect(classifyPowerOverlayRoom({ type: 'quarters', manualOff: false }, 'autoOff')).toBe('standby');
    expect(classifyPowerOverlayRoom({ type: 'diner', manualOff: false }, 'shed')).toBe('off');
    expect(classifyPowerOverlayRoom({ type: 'power', manualOff: true }, 'manualOff')).toBe('off');
  });

  it('PRD9-06: activates snow below 14°C, ember above 29°C, and sleeps in 14–29°C comfort band', () => {
    expect(TEMP_OVERLAY_CONFIG.maxParticles).toBeLessThanOrEqual(28);
    expect(getTempParticleMode(9.3)).toBe('snow');
    expect(getTempParticleMode(13.9)).toBe('snow');
    expect(getTempParticleMode(14.0)).toBe('none');
    expect(getTempParticleMode(22.0)).toBe('none');
    expect(getTempParticleMode(29.0)).toBe('none');
    expect(getTempParticleMode(29.1)).toBe('ember');
    expect(getTempParticleMode(34.0)).toBe('ember');
  });
});
