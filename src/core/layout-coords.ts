import { COLS } from './config';

export interface LayoutMetrics2D {
  x0: number;
  y0: number;
  cellW: number;
  cellH: number;
  groundY: number;
}

export interface RoomRectLike {
  id: number;
  type: string;
  row: number;
  col: number;
  width: number;
}

/**
 * 3D World spatial boundaries (meters, centered at vault X = 0 for COLS = 10, UNIT_W = 4.5, UNIT_D = 2.4).
 * Rooms occupy Z in [-2.80, +1.20].
 * Highway is shifted inward along -Z (Z in [-11.40, -5.40]) so it never cuts across the Vault Door zone.
 * An open concrete forecourt plaza (大门前空地) occupies Z in [-5.40, +1.18] across the surface approach,
 * with dedicated bays on the open right forecourt (cols 4..9, X in [-4.50, +22.50]).
 */
export const SURFACE_LAYOUT = {
  unitW: 4.5,
  unitD: 2.4,
  zFront: 1.20,
  roomBackZ: -2.80,
  // Shifted highway (completely inward / behind the Vault Door & forecourt Z band)
  highwayCenterZ: -8.40,
  highwayDepth: 6.00,
  highwayMinZ: -11.40,
  highwayMaxZ: -5.40,
  // Open concrete forecourt plaza in front of & beside the Vault Door
  plazaMinZ: -5.40,
  plazaMaxZ: 1.18,
  plazaRightMinX: -4.50,
  plazaRightMaxX: 23.40,
  plazaRearMinX: -24.50,
  plazaRearMaxX: -4.50,
  plazaRearMaxZ: -2.84,
  plazaLeftMinX: -26.50,
  plazaLeftMaxX: -22.50,
  // Reserved functional zones on the open forecourt
  defenseZone: { xMin: -4.10, xMax: 2.30, zMin: -4.20, zMax: 0.70, centerX: -0.90, centerZ: -1.75 },
  loadingZone: { xMin: 2.70, xMax: 10.60, zMin: -4.20, zMax: 0.70, centerX: 6.65, centerZ: -1.75 },
  vehicleZone: { xMin: 11.00, xMax: 21.80, zMin: -4.80, zMax: 0.70, centerX: 16.40, centerZ: -2.05 },
  // Surface props pushed behind the shifted highway
  poleZ: -10.80,
  lampBulbZ: -9.95,
  lampPoolZ: -9.75,
  fenceZ: -11.55,
  billboardX: (5.8 - COLS * 0.5) * 4.5,
  billboardZ: -12.40,
  // Foreground bollards kept cleanly clear of col 0 elevator, cols 1..3 Vault Door, and cols 4..9 plaza
  bollardXPositions: [-29.0, -24.4, 23.4, 28.0] as readonly number[],
} as const;

export function getDoorRoom<T extends RoomRectLike>(rooms: T[] | null | undefined): T | null {
  if (!Array.isArray(rooms)) return null;
  return rooms.find(r => r.type === 'door') || null;
}

export function getDoorWorldSpan2D(rooms: RoomRectLike[] | null | undefined, layout: LayoutMetrics2D) {
  const door = getDoorRoom(rooms);
  const col = door ? door.col : 1;
  const width = door ? Math.max(1, door.width || 1) : 3;
  const xMin = layout.x0 + col * layout.cellW;
  const xMax = layout.x0 + (col + width) * layout.cellW;
  return {
    col,
    width,
    xMin,
    xMax,
    xCenter: (xMin + xMax) * 0.5,
  };
}

/**
 * Checks whether a 2D world point falls inside the surface Vault Door room box.
 * Leaves row-0 elevator (e.g. col 0) unobstructed so clicking col 0 selects the elevator.
 */
export function isPointInDoorZone2D(
  wx: number,
  wy: number,
  layout: LayoutMetrics2D,
  rooms: RoomRectLike[] | null | undefined
): boolean {
  const door = getDoorRoom(rooms);
  if (!door) return false;
  const topY = layout.groundY - layout.cellH * 0.92;
  if (wy >= layout.groundY || wy < topY) return false;
  const span = getDoorWorldSpan2D(rooms, layout);
  return wx >= span.xMin && wx <= span.xMax;
}

/**
 * Computes where new arrivals waiting at the Vault Door stand on the surface.
 * When the elevator sits at col 0 and door starts at col >= 1, visitors wait on the
 * open forecourt plaza immediately outside the right edge of the Vault Door, facing left.
 * Legacy col === 0 saves keep their left-side wait position.
 */
export function getDoorVisitorSlot2D(
  rooms: RoomRectLike[] | null | undefined,
  layout: LayoutMetrics2D,
  slotIdx: number
): { x: number; y: number; dir: 1 | -1 } {
  const door = getDoorRoom(rooms);
  const span = getDoorWorldSpan2D(rooms, layout);
  if (!door || door.col >= 1) {
    return {
      x: span.xMax + 26 + slotIdx * 24,
      y: layout.groundY - 4,
      dir: -1,
    };
  }
  return {
    x: Math.max(18, layout.x0 - 24 - slotIdx * 24),
    y: layout.groundY - 4,
    dir: 1,
  };
}

export function getDoorAcceptSpawnX2D(
  rooms: RoomRectLike[] | null | undefined,
  layout: LayoutMetrics2D
): number {
  const span = getDoorWorldSpan2D(rooms, layout);
  return span.xCenter;
}

export function getWastelandWalkPath2D(
  rooms: RoomRectLike[] | null | undefined,
  layout: LayoutMetrics2D
): { startX: number; endX: number; departDir: 1 | -1; returnDir: 1 | -1 } {
  const door = getDoorRoom(rooms);
  const span = getDoorWorldSpan2D(rooms, layout);
  if (!door || door.col >= 1) {
    const startX = span.xMax - layout.cellW * 0.32;
    const endX = startX + layout.cellW * 2.45;
    return { startX, endX, departDir: 1, returnDir: -1 };
  }
  const startX = layout.x0 + layout.cellW * 0.28;
  const endX = Math.min(-24, layout.x0 - layout.cellW * 1.65);
  return { startX, endX, departDir: -1, returnDir: 1 };
}

export interface ForecourtZoneRect2D {
  id: 'defense' | 'loading' | 'vehicle';
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Returns the 2D screen-space world rects for the three surface forecourt zones
 * right outside the 3-cell Vault Door (cols 4..9), aligned with the 3D bays.
 */
export function getForecourtZoneRects2D(
  rooms: RoomRectLike[] | null | undefined,
  layout: LayoutMetrics2D
): ForecourtZoneRect2D[] {
  const span = getDoorWorldSpan2D(rooms, layout);
  const plazaStartX = Math.max(layout.x0, span.xMax);
  const plazaW = Math.max(layout.cellW * 5.2, layout.x0 + COLS * layout.cellW - plazaStartX);
  const bayH = Math.max(48, layout.cellH * 0.72);
  const bayY = layout.groundY - bayH;
  const gap = Math.max(4, layout.cellW * 0.08);
  const defW = plazaW * 0.24 - gap * 0.5;
  const loadW = plazaW * 0.40 - gap;
  const vehW = plazaW - defW - loadW - gap * 2;
  return [
    { id: 'defense', label: '防御区', x: plazaStartX + gap * 0.5, y: bayY, w: defW, h: bayH },
    { id: 'loading', label: '物资装卸区', x: plazaStartX + gap * 0.5 + defW + gap, y: bayY, w: loadW, h: bayH },
    { id: 'vehicle', label: '车辆停靠区', x: plazaStartX + gap * 0.5 + defW + gap + loadW + gap, y: bayY, w: Math.max(60, vehW), h: bayH },
  ];
}

export function hitTestForecourtZone2D(
  wx: number,
  wy: number,
  rooms: RoomRectLike[] | null | undefined,
  layout: LayoutMetrics2D
): 'defense' | 'loading' | 'vehicle' | null {
  const rects = getForecourtZoneRects2D(rooms, layout);
  for (const r of rects) {
    if (wx >= r.x && wx <= r.x + r.w && wy >= r.y - 16 && wy <= layout.groundY + 4) {
      return r.id;
    }
  }
  return null;
}

export interface InitialRoomRecord {
  id: number;
  type: string;
  row: number;
  col: number;
  width: number;
  level: number;
  progress: number;
  ready: boolean;
  incident: null;
  rushRisk: number;
  rushCool: number;
  mode?: string;
  wilted?: boolean;
  droughtSec?: number;
  armoryFocus?: string;
  craftRecipeId?: string;
  hygiene?: number;
  doorWeapons?: string[];
}

/**
 * Creates the canonical initial Vault 42 room layout:
 * - Elevator shifted left to col 0 (rows 0..4: G + B1..B4)
 * - Expanded 3-cell Vault Door (row 0, col 1..3), leaving cols 4..9 open for the surface forecourt
 * - Preserves B1-B4 multi-floor cadence while providing at least 1 cell of every ROOM_TYPES entry
 */
export function createInitialRooms(startId = 1): { rooms: InitialRoomRecord[]; nextId: number } {
  let id = startId;
  const rooms: InitialRoomRecord[] = [
    // Surface (G / row 0)
    { id: id++, type: 'elevator',   row: 0, col: 0, width: 1, level: 1, progress: 0, ready: false, incident: null, rushRisk: 0, rushCool: 0 },
    { id: id++, type: 'door',       row: 0, col: 1, width: 3, level: 1, progress: 0, ready: false, incident: null, rushRisk: 16, rushCool: 0 },

    // B1 (row 1): power, water, diner, farm + storage
    { id: id++, type: 'elevator',   row: 1, col: 0, width: 1, level: 1, progress: 0, ready: false, incident: null, rushRisk: 0, rushCool: 0 },
    { id: id++, type: 'power',      row: 1, col: 1, width: 2, level: 1, progress: 5, ready: false, incident: null, rushRisk: 18, rushCool: 0 },
    { id: id++, type: 'water',      row: 1, col: 3, width: 1, level: 1, progress: 4, ready: false, incident: null, rushRisk: 20, rushCool: 0 },
    { id: id++, type: 'diner',      row: 1, col: 4, width: 1, level: 1, progress: 6, ready: false, incident: null, rushRisk: 20, rushCool: 0 },
    { id: id++, type: 'farm',       row: 1, col: 5, width: 1, level: 1, progress: 4, ready: false, incident: null, rushRisk: 0, rushCool: 0, mode: 'growing', wilted: false, droughtSec: 0 },
    { id: id++, type: 'storage',    row: 1, col: 6, width: 1, level: 1, progress: 0, ready: false, incident: null, rushRisk: 0, rushCool: 0 },

    // B2 (row 2): quarters, medbay, radio + science, gym, emergency
    { id: id++, type: 'elevator',   row: 2, col: 0, width: 1, level: 1, progress: 0, ready: false, incident: null, rushRisk: 0, rushCool: 0 },
    { id: id++, type: 'quarters',   row: 2, col: 1, width: 2, level: 1, progress: 0, ready: false, incident: null, rushRisk: 0, rushCool: 0 },
    { id: id++, type: 'medbay',     row: 2, col: 3, width: 1, level: 1, progress: 7, ready: false, incident: null, rushRisk: 22, rushCool: 0 },
    { id: id++, type: 'radio',      row: 2, col: 4, width: 1, level: 1, progress: 0, ready: false, incident: null, rushRisk: 0, rushCool: 0 },
    { id: id++, type: 'science',    row: 2, col: 5, width: 1, level: 1, progress: 6, ready: false, incident: null, rushRisk: 22, rushCool: 0 },
    { id: id++, type: 'gym',        row: 2, col: 6, width: 1, level: 1, progress: 0, ready: false, incident: null, rushRisk: 0, rushCool: 0 },
    { id: id++, type: 'emergency',  row: 2, col: 7, width: 1, level: 1, progress: 0, ready: false, incident: null, rushRisk: 0, rushCool: 0, mode: 'patrol' },

    // B3 (row 3): armory, workshop, recycling, bathhouse, prison, repair
    { id: id++, type: 'elevator',   row: 3, col: 0, width: 1, level: 1, progress: 0, ready: false, incident: null, rushRisk: 0, rushCool: 0 },
    { id: id++, type: 'armory',     row: 3, col: 1, width: 1, level: 1, progress: 0, ready: false, incident: null, rushRisk: 0, rushCool: 0, mode: 'training', armoryFocus: 'balanced' },
    { id: id++, type: 'workshop',   row: 3, col: 2, width: 1, level: 1, progress: 0, ready: false, incident: null, rushRisk: 0, rushCool: 0, mode: 'normal', craftRecipeId: 'ammo9mm' },
    { id: id++, type: 'recycling',  row: 3, col: 3, width: 1, level: 1, progress: 0, ready: false, incident: null, rushRisk: 0, rushCool: 0, mode: 'auto' },
    { id: id++, type: 'bathhouse',  row: 3, col: 4, width: 1, level: 1, progress: 0, ready: false, incident: null, rushRisk: 0, rushCool: 0, mode: 'open', hygiene: 100 },
    { id: id++, type: 'prison',     row: 3, col: 5, width: 1, level: 1, progress: 0, ready: false, incident: null, rushRisk: 0, rushCool: 0, mode: 'guard' },
    { id: id++, type: 'repair',     row: 3, col: 6, width: 1, level: 1, progress: 0, ready: false, incident: null, rushRisk: 0, rushCool: 0, mode: 'routine' },

    // B4 (row 4): deep shale datacenter + mining + hvac
    { id: id++, type: 'elevator',   row: 4, col: 0, width: 1, level: 1, progress: 0, ready: false, incident: null, rushRisk: 0, rushCool: 0 },
    { id: id++, type: 'datacenter', row: 4, col: 1, width: 1, level: 1, progress: 0, ready: false, incident: null, rushRisk: 0, rushCool: 0, mode: 'normal' },
    { id: id++, type: 'mining',     row: 4, col: 2, width: 1, level: 1, progress: 0, ready: false, incident: null, rushRisk: 0, rushCool: 0, mode: 'full' },
    { id: id++, type: 'hvac',       row: 4, col: 3, width: 1, level: 1, progress: 0, ready: false, incident: null, rushRisk: 0, rushCool: 0, mode: 'standby' },
  ];
  return { rooms, nextId: id };
}

