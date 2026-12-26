import { computeAllDoorways } from './doors.js';
import type { ArenaBlueprint, MapProp, Vec2 } from './types.js';

export const GHOST_CONSTANTS = {
  /** Slow trickle, so a ghost with no tasks left can still act now and then. */
  ENERGY_PER_SEC: 0.2,
  /** Wait between any two haunts by the same ghost. */
  ACT_GAP_SEC: 4,
  /** Across all ghosts: at most this many haunts in the window. */
  ROOM_BURST: 3,
  ROOM_BURST_WINDOW_SEC: 9,
  /** How far a ghost may be from the doorway it knocks on. */
  KNOCK_REACH: 260,
  /** Living players this close to the doorway hear the knock. */
  KNOCK_HEAR_RADIUS: 420,
  /** Measured to the edge of the whiteboard. */
  WRITE_REACH: 90,
  /** A word fades after this much playing time, or when the next meeting ends. */
  WORD_LIFETIME_SEC: 180
} as const;

/** Keyed by the arena object, because a rearranged floor is a new arena with other doorways. */
const doorwayCache = new WeakMap<ArenaBlueprint, Vec2[]>();

function doorwayCentres(arena: ArenaBlueprint): Vec2[] {
  let centres = doorwayCache.get(arena);
  if (!centres) {
    centres = computeAllDoorways(arena).map(d => ({ x: (d.x1 + d.x2) / 2, y: (d.y1 + d.y2) / 2 }));
    doorwayCache.set(arena, centres);
  }
  return centres;
}

/** The doorway a ghost at this spot would knock on, or null when none is in reach. */
export function doorwayToKnock(arena: ArenaBlueprint, from: Vec2): Vec2 | null {
  let best: Vec2 | null = null;
  let bestDist: number = GHOST_CONSTANTS.KNOCK_REACH;
  for (const d of doorwayCentres(arena)) {
    const dist = Math.hypot(d.x - from.x, d.y - from.y);
    if (dist <= bestDist) {
      best = d;
      bestDist = dist;
    }
  }
  return best;
}

export function distanceToProp(p: MapProp, from: Vec2): number {
  const dx = from.x - Math.max(p.x, Math.min(from.x, p.x + p.width));
  const dy = from.y - Math.max(p.y, Math.min(from.y, p.y + p.height));
  return Math.hypot(dx, dy);
}

export function nearestWhiteboard(arena: ArenaBlueprint, from: Vec2): { prop: MapProp; dist: number } | null {
  let best: { prop: MapProp; dist: number } | null = null;
  for (const prop of arena.props) {
    if (prop.kind !== 'whiteboard') continue;
    const dist = distanceToProp(prop, from);
    if (!best || dist < best.dist) best = { prop, dist };
  }
  return best;
}
