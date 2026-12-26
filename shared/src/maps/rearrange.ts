import { segmentClearance } from '../collision.js';
import type { ArenaBlueprint, BotWaypoint, MapId, RoomZone, Vec2, WallSegment } from '../types.js';
import { FLOOR_VARIANT_SPECS } from './rearrangeSpecs.js';

/** An axis-aligned doorway: x1, y1, x2, y2, with the smaller coordinate first. */
export type DoorLine = readonly [number, number, number, number];

/** One alternative arrangement, written against the original map. */
export interface FloorVariantSpec {
  id: string;
  close: readonly DoorLine[];
  open: readonly DoorLine[];
  /** Loose furniture carried out because it stood where a new doorway goes. */
  clear?: readonly string[];
}

/** Clearance bot paths keep from walls. Matches `validateArena`. */
const NAV_CLEARANCE = 21;
/** How far from the wall line the waypoints on each side of a new doorway stand. */
const DOOR_WAYPOINT_OFFSET = 50;
const LINKS_PER_SIDE = 3;

const isHorizontal = (d: DoorLine): boolean => d[1] === d[3];
const inRoom = (r: RoomZone, x: number, y: number): boolean =>
  x >= r.x && x <= r.x + r.width && y >= r.y && y <= r.y + r.height;

/** The rooms just before (above or left of) and after a doorway line. */
export function roomsBesideDoor(arena: ArenaBlueprint, d: DoorLine): RoomZone[] {
  const mx = (d[0] + d[2]) / 2;
  const my = (d[1] + d[3]) / 2;
  const h = isHorizontal(d);
  return [-2, 2].flatMap(o => arena.rooms.find(r => inRoom(r, h ? mx : mx + o, h ? my + o : my)) ?? []);
}

/** Splits the wall that holds `d`. Returns null when no single wall covers the whole opening. */
function cutDoorway(walls: readonly WallSegment[], d: DoorLine): WallSegment[] | null {
  const h = isHorizontal(d);
  const [from, to] = h ? [d[0], d[2]] : [d[1], d[3]];
  const i = walls.findIndex(w =>
    h
      ? w.y1 === d[1] && w.y2 === d[1] && Math.min(w.x1, w.x2) <= from && Math.max(w.x1, w.x2) >= to
      : w.x1 === d[0] && w.x2 === d[0] && Math.min(w.y1, w.y2) <= from && Math.max(w.y1, w.y2) >= to
  );
  if (i < 0) return null;
  const w = walls[i];
  const start = h ? Math.min(w.x1, w.x2) : Math.min(w.y1, w.y2);
  const end = h ? Math.max(w.x1, w.x2) : Math.max(w.y1, w.y2);
  const piece = (suffix: string, a: number, b: number): WallSegment =>
    h ? { ...w, id: `${w.id}${suffix}`, x1: a, x2: b } : { ...w, id: `${w.id}${suffix}`, y1: a, y2: b };
  return [
    ...walls.slice(0, i),
    ...(from > start ? [piece('_a', start, from)] : []),
    ...(end > to ? [piece('_b', to, end)] : []),
    ...walls.slice(i + 1)
  ];
}

/** Walls off a doorway in the style of the wall it interrupts. Returns null when no wall ends there. */
function fillDoorway(walls: readonly WallSegment[], d: DoorLine, id: string): WallSegment | null {
  const h = isHorizontal(d);
  const beside = walls.find(w =>
    h
      ? w.y1 === d[1] && w.y2 === d[1] && [w.x1, w.x2].some(x => x === d[0] || x === d[2])
      : w.x1 === d[0] && w.x2 === d[0] && [w.y1, w.y2].some(y => y === d[1] || y === d[3])
  );
  return beside ? { id, x1: d[0], y1: d[1], x2: d[2], y2: d[3], kind: beside.kind } : null;
}

function propEdges(arena: ArenaBlueprint): WallSegment[] {
  return arena.props
    .filter(p => p.solid)
    .flatMap(p => {
      const x2 = p.x + p.width;
      const y2 = p.y + p.height;
      const edge = (ax: number, ay: number, bx: number, by: number): WallSegment => ({
        id: p.id, x1: ax, y1: ay, x2: bx, y2: by, kind: 'SOLID'
      });
      return [edge(p.x, p.y, x2, p.y), edge(x2, p.y, x2, y2), edge(x2, y2, p.x, y2), edge(p.x, y2, p.x, p.y)];
    });
}

/** Drops bot links and doorway waypoints that a new wall cuts, then ties every new doorway into the graph. */
function rewireWaypoints(
  arena: ArenaBlueprint,
  added: readonly WallSegment[],
  spec: FloorVariantSpec
): BotWaypoint[] {
  const cut = (a: Vec2, b: Vec2): boolean => segmentClearance(a.x, a.y, b.x, b.y, added) < NAV_CLEARANCE;
  const blockers = [...arena.walls, ...propEdges(arena)];
  const base = new Map(arena.botWaypoints.map(w => [w.id, w]));
  const out: BotWaypoint[] = arena.botWaypoints
    .filter(w => !cut(w, w))
    .map(w => ({
      ...w,
      neighbors: w.neighbors.filter(id => {
        const n = base.get(id);
        return n !== undefined && !cut(w, n);
      })
    }));

  // Waypoints that used to meet in a closed doorway are linked directly where the way is clear.
  const kept = new Map(out.map(w => [w.id, w]));
  for (const gone of arena.botWaypoints) {
    if (kept.has(gone.id)) continue;
    const around = gone.neighbors.flatMap(id => kept.get(id) ?? []);
    around.forEach((a, i) => {
      for (const b of around.slice(i + 1)) {
        if (a.neighbors.includes(b.id) || segmentClearance(a.x, a.y, b.x, b.y, blockers) < NAV_CLEARANCE) continue;
        a.neighbors.push(b.id);
        b.neighbors.push(a.id);
      }
    });
  }

  spec.open.forEach((d, i) => {
    const h = isHorizontal(d);
    const mx = (d[0] + d[2]) / 2;
    const my = (d[1] + d[3]) / 2;
    const pair = roomsBesideDoor(arena, d).map((room, side): BotWaypoint => {
      const off = side === 0 ? -DOOR_WAYPOINT_OFFSET : DOOR_WAYPOINT_OFFSET;
      const p = { x: h ? mx : mx + off, y: h ? my + off : my };
      const near = out
        .filter(w => w.roomId === room.id && segmentClearance(p.x, p.y, w.x, w.y, blockers) >= NAV_CLEARANCE)
        .sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))
        .slice(0, LINKS_PER_SIDE);
      const id = `moved_door_${i}_${side}`;
      for (const w of near) w.neighbors.push(id);
      return { id, roomId: room.id, ...p, neighbors: near.map(w => w.id) };
    });
    if (pair.length === 2) {
      pair[0].neighbors.push(pair[1].id);
      pair[1].neighbors.push(pair[0].id);
    }
    out.push(...pair);
  });
  return out;
}

/** Builds a new arena and leaves `base` untouched. Returns null when the spec does not fit the map. */
export function buildFloorVariant(base: ArenaBlueprint, spec: FloorVariantSpec): ArenaBlueprint | null {
  const cleared = new Set(spec.clear ?? []);
  const props = base.props.filter(p => !cleared.has(p.id));
  if (props.length !== base.props.length - cleared.size) return null;
  const added: WallSegment[] = [];
  for (const [i, d] of spec.close.entries()) {
    const wall = fillDoorway(base.walls, d, `moved_wall_${i}`);
    if (!wall) return null;
    added.push(wall);
  }
  let walls: WallSegment[] = [...base.walls];
  for (const d of spec.open) {
    const next = cutDoorway(walls, d);
    if (!next) return null;
    walls = next;
  }
  walls = [...walls, ...added];
  const furnished = { ...base, variantId: spec.id, walls, props };
  return { ...furnished, botWaypoints: rewireWaypoints(furnished, added, spec) };
}

export function getFloorVariantSpecs(mapId: MapId): readonly FloorVariantSpec[] {
  return FLOOR_VARIANT_SPECS[mapId];
}

/** Identifies the floor layout, so caches survive a resend of the same arena but not a rearrangement. */
export function arenaLayoutKey(arena: ArenaBlueprint): string {
  return `${arena.id}:${arena.variantId ?? 'original'}`;
}
