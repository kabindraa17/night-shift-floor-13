import {
  PLAYER_RADIUS,
  segmentClearance,
  type ArenaBlueprint,
  type BotWaypoint,
  type Vec2,
  type WallSegment
} from '@ns13/shared';

const MIN_CLEARANCE = 21;
const CELL = 12;
/** Slightly over the body radius so grid paths never scrape. */
const GRID_RADIUS = PLAYER_RADIUS + 0.5;

interface NavGrid {
  cols: number;
  rows: number;
  blocked: Uint8Array;
}

interface ArenaNav {
  propEdges: WallSegment[];
  grid: NavGrid;
  /** Cells a player can walk to from the hub. Some spots inside a room's rectangle are walled off. */
  reachable: Uint8Array;
}

const navCache = new WeakMap<ArenaBlueprint, ArenaNav>();

function markWall(grid: NavGrid, w: WallSegment): void {
  const c1 = Math.max(0, Math.floor((Math.min(w.x1, w.x2) - GRID_RADIUS) / CELL));
  const c2 = Math.min(grid.cols - 1, Math.ceil((Math.max(w.x1, w.x2) + GRID_RADIUS) / CELL));
  const r1 = Math.max(0, Math.floor((Math.min(w.y1, w.y2) - GRID_RADIUS) / CELL));
  const r2 = Math.min(grid.rows - 1, Math.ceil((Math.max(w.y1, w.y2) + GRID_RADIUS) / CELL));
  const one = [w];
  for (let r = r1; r <= r2; r++) {
    for (let c = c1; c <= c2; c++) {
      if (segmentClearance(c * CELL, r * CELL, c * CELL, r * CELL, one) < GRID_RADIUS) {
        grid.blocked[r * grid.cols + c] = 1;
      }
    }
  }
}

function floodFromHub(grid: NavGrid, origin: Vec2 | undefined): Uint8Array {
  const { cols, rows, blocked } = grid;
  const seen = new Uint8Array(cols * rows);
  const start = origin ? nearestFreeCell(grid, blocked, origin, 4) : -1;
  if (start < 0) return seen;
  seen[start] = 1;
  const stack = [start];
  while (stack.length > 0) {
    const cur = stack.pop() as number;
    const c = cur % cols;
    for (const n of [c > 0 ? cur - 1 : -1, c < cols - 1 ? cur + 1 : -1, cur - cols, cur + cols]) {
      if (n < 0 || n >= seen.length || seen[n] || blocked[n]) continue;
      seen[n] = 1;
      stack.push(n);
    }
  }
  return seen;
}

function getNav(arena: ArenaBlueprint): ArenaNav {
  const cached = navCache.get(arena);
  if (cached) return cached;

  const cols = Math.floor(arena.width / CELL) + 1;
  const rows = Math.floor(arena.height / CELL) + 1;
  const grid: NavGrid = { cols, rows, blocked: new Uint8Array(cols * rows) };
  const propEdges: WallSegment[] = [];

  for (const p of arena.props) {
    if (!p.solid) continue;
    const x2 = p.x + p.width;
    const y2 = p.y + p.height;
    propEdges.push(
      { id: p.id, x1: p.x, y1: p.y, x2, y2: p.y, kind: 'SOLID' },
      { id: p.id, x1: x2, y1: p.y, x2, y2, kind: 'SOLID' },
      { id: p.id, x1: x2, y1: y2, x2: p.x, y2, kind: 'SOLID' },
      { id: p.id, x1: p.x, y1: y2, x2: p.x, y2: p.y, kind: 'SOLID' }
    );
    for (let r = Math.ceil(p.y / CELL); r * CELL <= y2 && r < rows; r++) {
      for (let c = Math.ceil(p.x / CELL); c * CELL <= x2 && c < cols; c++) {
        grid.blocked[r * cols + c] = 1;
      }
    }
  }
  for (const w of [...arena.walls, ...propEdges]) markWall(grid, w);

  const nav = { propEdges, grid, reachable: floodFromHub(grid, arena.spawnPoints[0]) };
  navCache.set(arena, nav);
  return nav;
}

/** Nearest spot to `p` that a player can walk to from the hub, or `p` itself when it already is one. */
export function toReachable(arena: ArenaBlueprint, p: Vec2): Vec2 {
  const { grid, reachable } = getNav(arena);
  let best: Vec2 = p;
  let bestDist = Infinity;
  for (let i = 0; i < reachable.length; i++) {
    if (!reachable[i]) continue;
    const c = i % grid.cols;
    const x = c * CELL;
    const y = ((i - c) / grid.cols) * CELL;
    const d = Math.hypot(x - p.x, y - p.y);
    if (d < bestDist) {
      bestDist = d;
      best = { x, y };
    }
  }
  return bestDist <= CELL * 1.5 ? p : best;
}

/** True when a player standing at `p` can walk to the hub. */
export function isReachable(arena: ArenaBlueprint, p: Vec2): boolean {
  const { grid, reachable } = getNav(arena);
  const c0 = Math.floor(p.x / CELL);
  const r0 = Math.floor(p.y / CELL);
  for (let r = Math.max(0, r0); r <= Math.min(grid.rows - 1, r0 + 1); r++) {
    for (let c = Math.max(0, c0); c <= Math.min(grid.cols - 1, c0 + 1); c++) {
      if (reachable[r * grid.cols + c]) return true;
    }
  }
  return false;
}

function isClear(a: Vec2, b: Vec2, blockers: readonly WallSegment[], clearance = MIN_CLEARANCE): boolean {
  const minX = Math.min(a.x, b.x) - clearance;
  const maxX = Math.max(a.x, b.x) + clearance;
  const minY = Math.min(a.y, b.y) - clearance;
  const maxY = Math.max(a.y, b.y) + clearance;
  const one: WallSegment[] = [];
  for (const w of blockers) {
    // Most blockers are nowhere near the path, so rule those out before the exact check.
    if (w.x1 > maxX && w.x2 > maxX) continue;
    if (w.x1 < minX && w.x2 < minX) continue;
    if (w.y1 > maxY && w.y2 > maxY) continue;
    if (w.y1 < minY && w.y2 < minY) continue;
    one[0] = w;
    if (segmentClearance(a.x, a.y, b.x, b.y, one) < clearance) return false;
  }
  return true;
}

function nearestClearWaypoint(
  waypoints: readonly BotWaypoint[],
  blockers: readonly WallSegment[],
  pt: Vec2
): BotWaypoint | null {
  let best: BotWaypoint | null = null;
  let bestDist = Infinity;
  for (const wp of waypoints) {
    const d = Math.hypot(wp.x - pt.x, wp.y - pt.y);
    if (d < bestDist && isClear(pt, wp, blockers)) {
      bestDist = d;
      best = wp;
    }
  }
  return best;
}

/** Dijkstra over the authored waypoint graph, using only links that are open right now. */
function waypointRoute(
  waypoints: readonly BotWaypoint[],
  blockers: readonly WallSegment[],
  from: Vec2,
  to: Vec2
): Vec2[] | null {
  const startWp = nearestClearWaypoint(waypoints, blockers, from);
  const goalWp = startWp ? nearestClearWaypoint(waypoints, blockers, to) : null;
  if (!startWp || !goalWp) return null;

  const byId = new Map(waypoints.map(wp => [wp.id, wp]));
  const dist = new Map<string, number>([[startWp.id, 0]]);
  const prev = new Map<string, string>();
  const done = new Set<string>();

  for (;;) {
    let currentId: string | null = null;
    let currentDist = Infinity;
    for (const [id, d] of dist) {
      if (!done.has(id) && d < currentDist) {
        currentDist = d;
        currentId = id;
      }
    }
    if (currentId === null) return null;
    if (currentId === goalWp.id) break;
    done.add(currentId);

    const cur = byId.get(currentId);
    if (!cur) continue;
    for (const nId of cur.neighbors) {
      const next = byId.get(nId);
      if (!next || done.has(nId) || !isClear(cur, next, blockers)) continue;
      const alt = currentDist + Math.hypot(next.x - cur.x, next.y - cur.y);
      if (alt < (dist.get(nId) ?? Infinity)) {
        dist.set(nId, alt);
        prev.set(nId, currentId);
      }
    }
  }

  const path: Vec2[] = [{ x: to.x, y: to.y }];
  for (let id: string | undefined = goalWp.id; id; id = prev.get(id)) {
    const wp = byId.get(id);
    if (wp) path.push({ x: wp.x, y: wp.y });
  }
  return path.reverse();
}

function nearestFreeCell(grid: NavGrid, blocked: Uint8Array, p: Vec2, maxCells: number): number {
  const pc = Math.round(p.x / CELL);
  const pr = Math.round(p.y / CELL);
  let best = -1;
  let bestDist = Infinity;
  for (let r = Math.max(0, pr - maxCells); r <= Math.min(grid.rows - 1, pr + maxCells); r++) {
    for (let c = Math.max(0, pc - maxCells); c <= Math.min(grid.cols - 1, pc + maxCells); c++) {
      const i = r * grid.cols + c;
      const d = Math.hypot(c * CELL - p.x, r * CELL - p.y);
      if (!blocked[i] && d < bestDist) {
        bestDist = d;
        best = i;
      }
    }
  }
  return best;
}

/** Binary min-heap of cell indexes ordered by an external score array. */
class CellHeap {
  private readonly items: number[] = [];
  private readonly keys: number[] = [];

  get size(): number {
    return this.items.length;
  }

  push(item: number, key: number): void {
    let i = this.items.length;
    this.items.push(item);
    this.keys.push(key);
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this.keys[parent] <= key) break;
      this.items[i] = this.items[parent];
      this.keys[i] = this.keys[parent];
      i = parent;
    }
    this.items[i] = item;
    this.keys[i] = key;
  }

  pop(): number {
    const top = this.items[0];
    const item = this.items.pop() as number;
    const key = this.keys.pop() as number;
    const n = this.items.length;
    if (n > 0) {
      let i = 0;
      for (;;) {
        let child = i * 2 + 1;
        if (child >= n) break;
        if (child + 1 < n && this.keys[child + 1] < this.keys[child]) child++;
        if (this.keys[child] >= key) break;
        this.items[i] = this.items[child];
        this.keys[i] = this.keys[child];
        i = child;
      }
      this.items[i] = item;
      this.keys[i] = key;
    }
    return top;
  }
}

/**
 * A* over a fine grid. When the goal is sealed off it leads to the closest spot that can be reached,
 * so a bot waits at a locked door instead of pushing into a wall.
 */
function gridRoute(
  arena: ArenaBlueprint,
  extraWalls: readonly WallSegment[],
  blockers: readonly WallSegment[],
  from: Vec2,
  to: Vec2
): Vec2[] {
  const { grid } = getNav(arena);
  const { cols, rows } = grid;
  let blocked = grid.blocked;
  if (extraWalls.length > 0) {
    blocked = grid.blocked.slice();
    for (const w of extraWalls) markWall({ cols, rows, blocked }, w);
  }

  const start = nearestFreeCell(grid, blocked, from, 4);
  if (start < 0) return [{ x: to.x, y: to.y }];

  const h = (i: number) => {
    const c = i % cols;
    return Math.hypot(c * CELL - to.x, ((i - c) / cols) * CELL - to.y);
  };
  const cost = new Float32Array(cols * rows).fill(Infinity);
  const prev = new Int32Array(cols * rows).fill(-1);
  const closed = new Uint8Array(cols * rows);
  const heap = new CellHeap();
  cost[start] = 0;
  heap.push(start, h(start));
  let best = start;
  let bestH = h(start);

  while (heap.size > 0) {
    const cur = heap.pop();
    if (closed[cur]) continue;
    closed[cur] = 1;
    const curH = h(cur);
    if (curH < bestH) {
      bestH = curH;
      best = cur;
    }
    if (curH <= CELL) break;
    const c = cur % cols;
    const r = (cur - c) / cols;
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        const nc = c + dc;
        const nr = r + dr;
        if (nc < 0 || nr < 0 || nc >= cols || nr >= rows) continue;
        const n = nr * cols + nc;
        if (blocked[n] || closed[n]) continue;
        if (dr !== 0 && dc !== 0 && (blocked[r * cols + nc] || blocked[nr * cols + c])) continue;
        const g = cost[cur] + (dr !== 0 && dc !== 0 ? CELL * Math.SQRT2 : CELL);
        if (g < cost[n]) {
          cost[n] = g;
          prev[n] = cur;
          heap.push(n, g + h(n));
        }
      }
    }
  }

  const cells: Vec2[] = [];
  for (let i = best; i >= 0; i = prev[i]) {
    const c = i % cols;
    cells.push({ x: c * CELL, y: ((i - c) / cols) * CELL });
  }
  cells.reverse();

  // Pull the staircase of cells tight into a few straight legs.
  const out: Vec2[] = [cells[0]];
  let anchor = 0;
  for (let i = 1; i < cells.length; i++) {
    if (i + 1 < cells.length && isClear(cells[anchor], cells[i + 1], blockers, PLAYER_RADIUS)) continue;
    out.push(cells[i]);
    anchor = i;
  }
  if (bestH <= CELL * 2 && isClear(out[out.length - 1], to, blockers, PLAYER_RADIUS)) out.push({ x: to.x, y: to.y });
  return out;
}

/**
 * Computes a walkable path from `from` to `to` around walls, solid furniture and any lockdown doors
 * in `walls`. Prefers the authored waypoints; `fineGrid` skips them, for a bot that got stuck.
 */
export function findRoute(
  arena: ArenaBlueprint,
  walls: readonly WallSegment[],
  from: Vec2,
  to: Vec2,
  fineGrid = false
): Vec2[] {
  const { propEdges } = getNav(arena);
  const blockers = [...walls, ...propEdges];
  if (!fineGrid) {
    if (isClear(from, to, blockers)) return [{ x: to.x, y: to.y }];
    const viaWaypoints = waypointRoute(arena.botWaypoints, blockers, from, to);
    if (viaWaypoints) {
      // Do not walk back to a waypoint when a later one is already in the open.
      while (viaWaypoints.length > 1 && isClear(from, viaWaypoints[1], blockers)) viaWaypoints.shift();
      return viaWaypoints;
    }
  }
  const known = new Set(arena.walls);
  return gridRoute(arena, walls.filter(w => !known.has(w)), blockers, from, to);
}
