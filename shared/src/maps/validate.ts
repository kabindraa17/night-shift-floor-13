import { segmentClearance } from '../collision.js';
import { computeAllDoorways, computeRoomDoorways } from '../doors.js';
import { CORE_TASK_TYPES, TASK_DEFS } from '../tasks.js';
import type { ArenaBlueprint, MapProp, Vec2, WallSegment } from '../types.js';

const PLAYER_R = 19;
/** Same clearance the server's bot navigation insists on. */
const NAV_CLEARANCE = 21;
const MIN_DOOR = 110;
const CELL = 10;
/** A console must be usable from a standing spot this close. The interact radius is 70. */
const REACH = 45;
const MIN_NODE_GAP = 80;

function inRect(p: Vec2, r: { x: number; y: number; width: number; height: number }): boolean {
  return p.x >= r.x && p.x <= r.x + r.width && p.y >= r.y && p.y <= r.y + r.height;
}

function propEdges(p: MapProp): WallSegment[] {
  const x2 = p.x + p.width;
  const y2 = p.y + p.height;
  return [
    { id: p.id, x1: p.x, y1: p.y, x2, y2: p.y, kind: 'SOLID' },
    { id: p.id, x1: x2, y1: p.y, x2, y2, kind: 'SOLID' },
    { id: p.id, x1: x2, y1: y2, x2: p.x, y2, kind: 'SOLID' },
    { id: p.id, x1: p.x, y1: y2, x2: p.x, y2: p.y, kind: 'SOLID' }
  ];
}

/** Flood-fills every spot a player can stand on from `from`, treating walls and solid props as blockers. */
function floodFill(arena: ArenaBlueprint, extraWalls: readonly WallSegment[], from: Vec2) {
  const walls = [...arena.walls, ...extraWalls];
  const solids = arena.props.filter(p => p.solid);
  const cols = Math.ceil(arena.width / CELL);
  const rows = Math.ceil(arena.height / CELL);
  const blocked = new Uint8Array(cols * rows);
  const mark = (x1: number, y1: number, x2: number, y2: number, hits: (x: number, y: number) => boolean) => {
    const c1 = Math.max(0, Math.floor((x1 - PLAYER_R) / CELL));
    const c2 = Math.min(cols - 1, Math.ceil((x2 + PLAYER_R) / CELL));
    const r1 = Math.max(0, Math.floor((y1 - PLAYER_R) / CELL));
    const r2 = Math.min(rows - 1, Math.ceil((y2 + PLAYER_R) / CELL));
    for (let r = r1; r <= r2; r++) {
      for (let c = c1; c <= c2; c++) {
        if (hits(c * CELL, r * CELL)) blocked[r * cols + c] = 1;
      }
    }
  };
  for (const w of walls) {
    mark(Math.min(w.x1, w.x2), Math.min(w.y1, w.y2), Math.max(w.x1, w.x2), Math.max(w.y1, w.y2), (x, y) =>
      segmentClearance(x, y, x, y, [w]) < PLAYER_R
    );
  }
  for (const p of solids) {
    mark(p.x, p.y, p.x + p.width, p.y + p.height, (x, y) => {
      const dx = x - Math.max(p.x, Math.min(x, p.x + p.width));
      const dy = y - Math.max(p.y, Math.min(y, p.y + p.height));
      return dx * dx + dy * dy < PLAYER_R * PLAYER_R;
    });
  }

  const seen = new Uint8Array(cols * rows);
  const start = Math.round(from.y / CELL) * cols + Math.round(from.x / CELL);
  const stack = blocked[start] ? [] : [start];
  if (stack.length) seen[start] = 1;
  while (stack.length > 0) {
    const cur = stack.pop() as number;
    const c = cur % cols;
    const r = (cur - c) / cols;
    const next = [c > 0 ? cur - 1 : -1, c < cols - 1 ? cur + 1 : -1, r > 0 ? cur - cols : -1, r < rows - 1 ? cur + cols : -1];
    for (const n of next) {
      if (n < 0 || seen[n] || blocked[n]) continue;
      seen[n] = 1;
      stack.push(n);
    }
  }

  const reaches = (p: Vec2, radius: number): boolean => {
    const span = Math.ceil(radius / CELL);
    const pc = Math.round(p.x / CELL);
    const pr = Math.round(p.y / CELL);
    for (let r = Math.max(0, pr - span); r <= Math.min(rows - 1, pr + span); r++) {
      for (let c = Math.max(0, pc - span); c <= Math.min(cols - 1, pc + span); c++) {
        if (seen[r * cols + c] && Math.hypot(c * CELL - p.x, r * CELL - p.y) <= radius) return true;
      }
    }
    return false;
  };
  const touches = (room: { x: number; y: number; width: number; height: number }): boolean => {
    for (let y = room.y + PLAYER_R; y < room.y + room.height - PLAYER_R; y += CELL) {
      for (let x = room.x + PLAYER_R; x < room.x + room.width - PLAYER_R; x += CELL) {
        if (seen[Math.round(y / CELL) * cols + Math.round(x / CELL)]) return true;
      }
    }
    return false;
  };
  return { reaches, touches };
}

/**
 * Checks that a playable map is sealed, connected, free of dead ends, walkable for bots,
 * and has every console the rules need. Returns one message per problem; empty means playable.
 */
export function validateArena(arena: ArenaBlueprint): string[] {
  const out: string[] = [];
  const roomsById = new Map(arena.rooms.map(r => [r.id, r]));
  const solids = arena.props.filter(p => p.solid);
  const solidEdges = solids.flatMap(propEdges);

  // Unique ids
  const groups: Array<[string, readonly { id: string }[]]> = [
    ['room', arena.rooms],
    ['wall', arena.walls],
    ['prop', arena.props],
    ['decal', arena.decals ?? []],
    ['task node', arena.taskNodes],
    ['sabotage node', arena.sabotageNodes],
    ['waypoint', arena.botWaypoints],
    ['shaft', arena.shafts],
    ['camera', arena.cctvCameras]
  ];
  for (const [label, items] of groups) {
    const seen = new Set<string>();
    for (const it of items) {
      if (seen.has(it.id)) out.push(`Duplicate ${label} id "${it.id}"`);
      seen.add(it.id);
    }
  }

  // Rooms: in bounds, no overlap, sealed against the void
  arena.rooms.forEach((a, i) => {
    if (a.x < 0 || a.y < 0 || a.x + a.width > arena.width || a.y + a.height > arena.height) {
      out.push(`Room "${a.id}" is outside the map`);
    }
    for (const b of arena.rooms.slice(i + 1)) {
      if (a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height) {
        out.push(`Rooms "${a.id}" and "${b.id}" overlap`);
      }
    }
    const edges: Array<{ from: Vec2; to: Vec2; ox: number; oy: number; side: string }> = [
      { from: { x: a.x, y: a.y }, to: { x: a.x + a.width, y: a.y }, ox: 0, oy: -2, side: 'top' },
      { from: { x: a.x, y: a.y + a.height }, to: { x: a.x + a.width, y: a.y + a.height }, ox: 0, oy: 2, side: 'bottom' },
      { from: { x: a.x, y: a.y }, to: { x: a.x, y: a.y + a.height }, ox: -2, oy: 0, side: 'left' },
      { from: { x: a.x + a.width, y: a.y }, to: { x: a.x + a.width, y: a.y + a.height }, ox: 2, oy: 0, side: 'right' }
    ];
    for (const e of edges) {
      const len = Math.hypot(e.to.x - e.from.x, e.to.y - e.from.y);
      for (let t = 3; t < len; t += 5) {
        const p = { x: e.from.x + ((e.to.x - e.from.x) * t) / len, y: e.from.y + ((e.to.y - e.from.y) * t) / len };
        const outside = { x: p.x + e.ox, y: p.y + e.oy };
        if (arena.rooms.some(r => r !== a && inRect(outside, r))) continue;
        if (segmentClearance(p.x, p.y, p.x, p.y, arena.walls) <= 1.5) continue;
        out.push(`Room "${a.id}" leaks into the void on its ${e.side} edge near (${Math.round(p.x)}, ${Math.round(p.y)})`);
        break;
      }
    }
  });

  // Doorways
  const doors = computeAllDoorways(arena);
  for (const d of doors) {
    const w = Math.hypot(d.x2 - d.x1, d.y2 - d.y1);
    if (w < MIN_DOOR) {
      out.push(`Doorway at (${d.x1}, ${d.y1})-(${d.x2}, ${d.y2}) is ${Math.round(w)}px wide; minimum is ${MIN_DOOR}`);
    }
  }
  for (const r of arena.rooms) {
    if (computeRoomDoorways(arena, r.id).length < 2) out.push(`Room "${r.id}" is a dead end (fewer than 2 doorways)`);
  }

  // Reachability from spawn
  const origin = arena.spawnPoints[0];
  if (arena.spawnPoints.length < 12 || !origin) {
    out.push(`Needs 12 spawn points, has ${arena.spawnPoints.length}`);
    return out;
  }
  const flood = floodFill(arena, [], origin);
  for (const r of arena.rooms) {
    if (!flood.touches(r)) out.push(`Room "${r.id}" cannot be reached from spawn`);
  }
  for (const d of doors) {
    const cut = floodFill(arena, [d], origin);
    const lost = arena.rooms.find(r => flood.touches(r) && !cut.touches(r));
    if (lost) out.push(`Blocking the doorway at (${d.x1}, ${d.y1}) cuts off "${lost.id}"; every route needs an alternative`);
  }
  for (const [i, s] of arena.spawnPoints.entries()) {
    if (segmentClearance(s.x, s.y, s.x, s.y, [...arena.walls, ...solidEdges]) < PLAYER_R || solids.some(p => inRect(s, p))) {
      out.push(`Spawn point ${i} (${s.x}, ${s.y}) is inside a wall or solid prop`);
    }
  }

  // Everything placed in a room is really in it and usable
  const placed: Array<{ what: string; id: string; roomId: string; x: number; y: number }> = [
    ...arena.taskNodes.map(n => ({ what: 'Task node', ...n })),
    ...arena.sabotageNodes.map(n => ({ what: 'Sabotage node', ...n })),
    ...arena.shafts.map(n => ({ what: 'Shaft', ...n })),
    ...arena.botWaypoints.map(n => ({ what: 'Waypoint', ...n }))
  ];
  for (const n of placed) {
    const room = roomsById.get(n.roomId);
    if (!room) out.push(`${n.what} "${n.id}" names unknown room "${n.roomId}"`);
    else if (!inRect(n, room)) out.push(`${n.what} "${n.id}" is not inside "${n.roomId}"`);
    if (!flood.reaches(n, n.what === 'Waypoint' ? CELL : REACH)) out.push(`${n.what} "${n.id}" cannot be reached`);
  }
  const interactables: Array<{ id: string; x: number; y: number }> = [...arena.taskNodes, ...arena.sabotageNodes];
  if (arena.cctvDeskPos) interactables.push({ id: 'cctvDeskPos', ...arena.cctvDeskPos });
  interactables.forEach((a, i) => {
    for (const b of interactables.slice(i + 1)) {
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (d < MIN_NODE_GAP) out.push(`"${a.id}" and "${b.id}" are only ${Math.round(d)}px apart; minimum is ${MIN_NODE_GAP}`);
    }
  });
  if (!arena.bellPos || !flood.reaches(arena.bellPos, 80)) out.push('Emergency bell is missing or unreachable');
  if (!arena.cctvDeskPos || !flood.reaches(arena.cctvDeskPos, 80)) out.push('CCTV desk is missing or unreachable');
  if (arena.cctvCameras.length < 3) out.push(`Needs at least 3 cameras, has ${arena.cctvCameras.length}`);
  for (const c of arena.cctvCameras) {
    if (!roomsById.has(c.roomId)) out.push(`Camera "${c.id}" names unknown room "${c.roomId}"`);
  }
  for (const p of arena.props) {
    if (!arena.rooms.some(r => inRect(p, r) && inRect({ x: p.x + p.width, y: p.y + p.height }, r))) {
      out.push(`Prop "${p.id}" is not fully inside one room`);
    }
  }

  // Tasks and sabotages
  for (const type of CORE_TASK_TYPES) {
    const nodes = arena.taskNodes.filter(n => n.taskType === type);
    const steps = TASK_DEFS[type].steps;
    for (let s = 0; s < steps; s++) {
      if (!nodes.some(n => (n.step ?? 0) === s)) out.push(`Task "${type}" has no node for step ${s}`);
    }
  }
  for (const kind of ['power', 'meltdown_a', 'meltdown_b'] as const) {
    if (arena.sabotageNodes.filter(n => n.kind === kind).length !== 1) out.push(`Needs exactly one "${kind}" node`);
  }
  const ma = arena.sabotageNodes.find(n => n.kind === 'meltdown_a');
  const mb = arena.sabotageNodes.find(n => n.kind === 'meltdown_b');
  if (ma && mb && Math.hypot(ma.x - mb.x, ma.y - mb.y) < 600) out.push('Meltdown scanners must be at least 600px apart');

  // Shafts
  for (const s of arena.shafts) {
    if (s.linksTo.length === 0) out.push(`Shaft "${s.id}" goes nowhere`);
    for (const id of s.linksTo) {
      const other = arena.shafts.find(o => o.id === id);
      if (!other) out.push(`Shaft "${s.id}" links to unknown "${id}"`);
      else if (!other.linksTo.includes(s.id)) out.push(`Shaft link "${s.id}" -> "${id}" is one-way`);
    }
  }

  // Bot navigation graph
  const wps = new Map(arena.botWaypoints.map(w => [w.id, w]));
  const navBlockers = [...arena.walls, ...solidEdges];
  for (const w of arena.botWaypoints) {
    for (const id of w.neighbors) {
      const n = wps.get(id);
      if (!n) {
        out.push(`Waypoint "${w.id}" links to unknown "${id}"`);
        continue;
      }
      if (!n.neighbors.includes(w.id)) out.push(`Waypoint link "${w.id}" -> "${id}" is one-way`);
      if (w.id < id) {
        const clear = segmentClearance(w.x, w.y, n.x, n.y, navBlockers);
        if (clear < NAV_CLEARANCE) {
          out.push(`Waypoint path "${w.id}" - "${id}" has ${Math.round(clear)}px clearance; needs ${NAV_CLEARANCE}`);
        }
      }
    }
  }
  for (const r of arena.rooms) {
    if (!arena.botWaypoints.some(w => w.roomId === r.id)) out.push(`Room "${r.id}" has no waypoint`);
  }
  const visited = new Set<string>();
  const queue = arena.botWaypoints.slice(0, 1).map(w => w.id);
  while (queue.length > 0) {
    const id = queue.pop() as string;
    if (visited.has(id)) continue;
    visited.add(id);
    queue.push(...(wps.get(id)?.neighbors ?? []));
  }
  if (visited.size !== arena.botWaypoints.length) out.push('Waypoint graph is not connected');
  // Bots walk straight from a waypoint to the console, so one needs a clear line.
  for (const n of [...arena.taskNodes, ...arena.sabotageNodes]) {
    const ok = arena.botWaypoints.some(w => segmentClearance(w.x, w.y, n.x, n.y, arena.walls) >= NAV_CLEARANCE);
    if (!ok) out.push(`"${n.id}" has no waypoint with a clear path to it`);
  }

  return out;
}
