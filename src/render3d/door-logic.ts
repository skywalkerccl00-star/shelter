// Pure door authorization, proximity, pathfinding, and FPS cross-room traversal logic

export const DOOR_CENTER_Z_GAME = -0.35; // ROOM_SPEC.doorCenterZ (2.45) - 2.80
export const DOOR_OPEN_HALF_Z = 0.44;    // Safe pass-through half-width inside 1.10m doorway
export const DOOR_TRIGGER_DIST_X = 1.35; // Proximity distance in meters along X to trigger auto-open
export const DOOR_TRIGGER_DIST_Z = 1.05; // Proximity tolerance in meters around doorway Z center
export const DOOR_PASS_THRESHOLD = 0.42; // Minimum door open progress [0..1] to walk through
export const WALL_HALF_THICK = 0.125;    // 0.25m shared wall / 2
export const PLAYER_RADIUS = 0.18;

/** Rooms whose residents are considered non-task / free-roaming by default */
export const NON_TASK_ROOM_TYPES = new Set<string>(['quarters', 'diner', 'storage']);

export interface MinimalRoom {
  id: number;
  type: string;
  col: number;
  row: number;
  width: number;
}

export interface MinimalDweller {
  id?: number;
  roomId?: number | null;
  status?: string;
  downed?: boolean;
  travelState?: {
    targetRoomId: number;
    phase: string;
  } | null;
}

export function doorKeyFor(row: number, colBoundary: number): string {
  return `door:${row}:${colBoundary}`;
}

export function isNonTaskRoomType(roomType: string | null | undefined): boolean {
  if (!roomType) return true;
  return NON_TASK_ROOM_TYPES.has(roomType);
}

/**
 * Determines whether a dweller is allowed to trigger automatic doors:
 * - Downed dwellers: NO
 * - Reassigned / traveling dwellers (travelState active): YES (must reach target room / elevator)
 * - Unassigned or non-task room residents (quarters, diner, storage): YES (free roam across rooms)
 * - Working residents inside production/task rooms (power, water, medbay, science, radio, door, gym): NO
 */
export function canDwellerOpenDoors(
  dweller: MinimalDweller | null | undefined,
  currentRoomType: string | null | undefined,
): boolean {
  if (!dweller || dweller.downed) return false;
  if (dweller.status && dweller.status !== 'vault') return false;
  if (dweller.travelState) return true;
  return isNonTaskRoomType(currentRoomType);
}

export function isNearDoorway(
  actorX: number,
  actorZ: number,
  doorX: number,
  doorZ: number = DOOR_CENTER_Z_GAME,
  distX: number = DOOR_TRIGGER_DIST_X,
  distZ: number = DOOR_TRIGGER_DIST_Z,
): boolean {
  return Math.abs(actorX - doorX) <= distX && Math.abs(actorZ - doorZ) <= distZ;
}

export function isAlignedWithDoorOpening(
  actorZ: number,
  doorZ: number = DOOR_CENTER_Z_GAME,
  halfZ: number = DOOR_OPEN_HALF_Z,
): boolean {
  return Math.abs(actorZ - doorZ) <= halfZ;
}

export function findRoomAtCell(
  rooms: readonly MinimalRoom[],
  row: number,
  col: number,
): MinimalRoom | null {
  for (const r of rooms) {
    if (r.row === row && col >= r.col && col < r.col + (r.width || 1)) {
      return r;
    }
  }
  return null;
}

/**
 * Returns the contiguous chain of connected rooms on the same floor containing startCol.
 */
export function findSameRowWalkableSpan(
  rooms: readonly MinimalRoom[],
  row: number,
  startCol: number,
): { minCol: number; maxCol: number; rooms: MinimalRoom[] } {
  const rowRooms = rooms
    .filter((r) => r.row === row)
    .slice()
    .sort((a, b) => a.col - b.col);

  const startRoom = rowRooms.find((r) => startCol >= r.col && startCol < r.col + (r.width || 1));
  if (!startRoom) {
    return { minCol: startCol, maxCol: startCol + 1, rooms: [] };
  }

  let minCol = startRoom.col;
  let maxCol = startRoom.col + (startRoom.width || 1);
  const included = new Set<number>([startRoom.id]);
  let expanded = true;
  while (expanded) {
    expanded = false;
    for (const r of rowRooms) {
      if (included.has(r.id)) continue;
      const rEnd = r.col + (r.width || 1);
      if (rEnd === minCol || r.col === maxCol) {
        minCol = Math.min(minCol, r.col);
        maxCol = Math.max(maxCol, rEnd);
        included.add(r.id);
        expanded = true;
      }
    }
  }
  return {
    minCol,
    maxCol,
    rooms: rowRooms.filter((r) => included.has(r.id)),
  };
}

/**
 * Finds the best elevator shaft column connecting fromRow and toRow.
 * Prefers a shaft column reachable directly on fromRow that also reaches toRow.
 */
export function findElevatorForFloorChange(
  rooms: readonly MinimalRoom[],
  fromRow: number,
  toRow: number,
  fromCol: number,
): { col: number; minRow: number; maxRow: number } | null {
  const shafts = new Map<number, { minRow: number; maxRow: number; rows: Set<number> }>();
  for (const r of rooms) {
    if (r.type !== 'elevator') continue;
    let info = shafts.get(r.col);
    if (!info) {
      info = { minRow: r.row, maxRow: r.row, rows: new Set() };
      shafts.set(r.col, info);
    }
    info.minRow = Math.min(info.minRow, r.row);
    info.maxRow = Math.max(info.maxRow, r.row);
    info.rows.add(r.row);
  }

  const fromSpan = findSameRowWalkableSpan(rooms, fromRow, fromCol);
  const toRowElevCols: number[] = [];
  let best: { col: number; minRow: number; maxRow: number; score: number } | null = null;

  for (const [col, info] of shafts.entries()) {
    const coversFrom = col >= fromSpan.minCol && col < fromSpan.maxCol && info.rows.has(fromRow);
    const coversTo = info.rows.has(toRow);
    if (coversTo) toRowElevCols.push(col);
    if (coversFrom && coversTo) {
      const score = Math.abs(col - fromCol);
      if (!best || score < best.score) {
        best = { col, minRow: info.minRow, maxRow: info.maxRow, score };
      }
    }
  }
  if (best) return { col: best.col, minRow: best.minRow, maxRow: best.maxRow };

  // Fallback: any shaft covering both rows even if disconnected
  for (const [col, info] of shafts.entries()) {
    if (info.rows.has(fromRow) && info.rows.has(toRow)) {
      const score = Math.abs(col - fromCol);
      if (!best || score < best.score) {
        best = { col, minRow: info.minRow, maxRow: info.maxRow, score };
      }
    }
  }
  if (best) return { col: best.col, minRow: best.minRow, maxRow: best.maxRow };

  // Last resort: first shaft covering fromRow
  if (toRowElevCols.length > 0) {
    const col = toRowElevCols[0];
    const info = shafts.get(col)!;
    return { col, minRow: info.minRow, maxRow: info.maxRow };
  }
  return null;
}

export interface RoomRoutePlan {
  kind: 'same-floor' | 'elevator' | 'teleport';
  elevatorCol?: number;
}

/**
 * Computes whether a dweller travels directly on the same floor, via elevator, or teleports (no connecting shaft).
 */
export function planRouteBetweenRooms(
  rooms: readonly MinimalRoom[],
  fromRoom: MinimalRoom | null,
  toRoom: MinimalRoom | null,
): RoomRoutePlan {
  if (!fromRoom || !toRoom) return { kind: 'teleport' };
  if (fromRoom.row === toRoom.row) {
    const span = findSameRowWalkableSpan(rooms, fromRoom.row, fromRoom.col);
    if (toRoom.col >= span.minCol && toRoom.col < span.maxCol) {
      return { kind: 'same-floor' };
    }
    return { kind: 'teleport' };
  }
  const elev = findElevatorForFloorChange(rooms, fromRoom.row, toRoom.row, fromRoom.col);
  if (elev) {
    const fromSpan = findSameRowWalkableSpan(rooms, fromRoom.row, fromRoom.col);
    const toSpan = findSameRowWalkableSpan(rooms, toRoom.row, toRoom.col);
    const fromReach = elev.col >= fromSpan.minCol && elev.col < fromSpan.maxCol;
    const toReach = elev.col >= toSpan.minCol && elev.col < toSpan.maxCol;
    if (fromReach && toReach) {
      return { kind: 'elevator', elevatorCol: elev.col };
    }
  }
  return { kind: 'teleport' };
}
