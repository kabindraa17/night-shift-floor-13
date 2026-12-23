import {
  segmentClearance,
  type ArenaBlueprint,
  type BotWaypoint,
  type Vec2,
  type WallSegment
} from '@ns13/shared';

const MIN_CLEARANCE = 21;

function findBestWaypoint(
  waypoints: readonly BotWaypoint[],
  walls: readonly WallSegment[],
  pt: Vec2
): BotWaypoint | null {
  if (waypoints.length === 0) return null;

  let bestClear: BotWaypoint | null = null;
  let bestClearDist = Infinity;
  let bestAny: BotWaypoint = waypoints[0];
  let bestAnyDist = Infinity;

  for (const wp of waypoints) {
    const d = Math.hypot(wp.x - pt.x, wp.y - pt.y);
    if (d < bestAnyDist) {
      bestAnyDist = d;
      bestAny = wp;
    }
    if (d < bestClearDist && segmentClearance(pt.x, pt.y, wp.x, wp.y, walls) >= MIN_CLEARANCE) {
      bestClearDist = d;
      bestClear = wp;
    }
  }

  return bestClear ?? bestAny;
}

/**
 * Computes a collision-free waypoint path from `from` to `to` using Dijkstra over `arena.botWaypoints`.
 */
export function findRoute(
  arena: ArenaBlueprint,
  walls: readonly WallSegment[],
  from: Vec2,
  to: Vec2
): Vec2[] {
  if (segmentClearance(from.x, from.y, to.x, to.y, walls) >= MIN_CLEARANCE) {
    return [{ x: to.x, y: to.y }];
  }

  const waypoints = arena.botWaypoints;
  if (waypoints.length === 0) {
    return [{ x: to.x, y: to.y }];
  }

  const startWp = findBestWaypoint(waypoints, walls, from);
  const goalWp = findBestWaypoint(waypoints, walls, to);
  if (!startWp || !goalWp) {
    return [{ x: to.x, y: to.y }];
  }

  if (startWp.id === goalWp.id) {
    return [
      { x: startWp.x, y: startWp.y },
      { x: to.x, y: to.y }
    ];
  }

  const byId = new Map<string, BotWaypoint>();
  for (const wp of waypoints) byId.set(wp.id, wp);

  const runDijkstra = (enforceClearance: boolean): BotWaypoint[] | null => {
    const dist = new Map<string, number>();
    const prev = new Map<string, string>();
    const unvisited = new Set<string>();

    for (const wp of waypoints) {
      dist.set(wp.id, Infinity);
      unvisited.add(wp.id);
    }
    dist.set(startWp.id, 0);

    while (unvisited.size > 0) {
      let currentId: string | null = null;
      let currentDist = Infinity;
      for (const id of unvisited) {
        const d = dist.get(id) ?? Infinity;
        if (d < currentDist) {
          currentDist = d;
          currentId = id;
        }
      }

      if (currentId === null || currentDist === Infinity) break;
      if (currentId === goalWp.id) break;
      unvisited.delete(currentId);

      const curWp = byId.get(currentId);
      if (!curWp) continue;

      for (const nId of curWp.neighbors) {
        if (!unvisited.has(nId)) continue;
        const nWp = byId.get(nId);
        if (!nWp) continue;
        if (
          enforceClearance &&
          segmentClearance(curWp.x, curWp.y, nWp.x, nWp.y, walls) < MIN_CLEARANCE
        ) {
          continue;
        }
        const alt = currentDist + Math.hypot(nWp.x - curWp.x, nWp.y - curWp.y);
        if (alt < (dist.get(nId) ?? Infinity)) {
          dist.set(nId, alt);
          prev.set(nId, currentId);
        }
      }
    }

    if ((dist.get(goalWp.id) ?? Infinity) === Infinity) return null;

    const path: BotWaypoint[] = [];
    let walk: string | undefined = goalWp.id;
    while (walk) {
      const node = byId.get(walk);
      if (node) path.push(node);
      if (walk === startWp.id) break;
      walk = prev.get(walk);
    }
    path.reverse();
    return path;
  };

  const wpPath = runDijkstra(true) ?? runDijkstra(false);
  if (!wpPath || wpPath.length === 0) {
    return [{ x: to.x, y: to.y }];
  }

  const out: Vec2[] = wpPath.map(w => ({ x: w.x, y: w.y }));
  out.push({ x: to.x, y: to.y });
  return out;
}
