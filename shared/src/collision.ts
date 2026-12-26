import type { MapProp, Vec2, WallSegment } from './types.js';

export const PLAYER_RADIUS = 19;
export const PLAYER_SPEED = 245; // Logical pixels per second
export const SERVER_TICK_HZ = 20;
export const SERVER_TICK_MS = 1000 / SERVER_TICK_HZ; // 50ms

/**
 * Closest point on segment AB to point P, plus squared distance.
 */
export function closestPointOnSegment(px: number, py: number, seg: WallSegment): Vec2 {
  const dx = seg.x2 - seg.x1;
  const dy = seg.y2 - seg.y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= 1e-8) {
    return { x: seg.x1, y: seg.y1 };
  }
  const t = Math.max(0, Math.min(1, ((px - seg.x1) * dx + (py - seg.y1) * dy) / lenSq));
  return {
    x: seg.x1 + t * dx,
    y: seg.y1 + t * dy
  };
}

/**
 * Resolves circle overlap against a set of wall segments (both SOLID and GLASS block movement).
 * Runs multiple depenetration passes so corners and narrow doorways slide cleanly without jitter.
 */
export function resolveCircleWallCollisions(
  x: number,
  y: number,
  radius: number,
  walls: readonly WallSegment[],
  boundsWidth: number,
  boundsHeight: number
): Vec2 {
  let cx = Math.max(radius, Math.min(boundsWidth - radius, x));
  let cy = Math.max(radius, Math.min(boundsHeight - radius, y));
  const minDistSq = radius * radius;

  for (let pass = 0; pass < 4; pass++) {
    let pushed = false;
    for (let i = 0; i < walls.length; i++) {
      const seg = walls[i];
      const closest = closestPointOnSegment(cx, cy, seg);
      const dx = cx - closest.x;
      const dy = cy - closest.y;
      const distSq = dx * dx + dy * dy;

      if (distSq < minDistSq) {
        const dist = Math.sqrt(distSq);
        if (dist > 1e-5) {
          const overlap = radius - dist;
          cx += (dx / dist) * overlap;
          cy += (dy / dist) * overlap;
        } else {
          // Exact center-on-segment fallback: push along segment normal
          const sx = seg.x2 - seg.x1;
          const sy = seg.y2 - seg.y1;
          const sLen = Math.hypot(sx, sy) || 1;
          cx += (-sy / sLen) * radius;
          cy += (sx / sLen) * radius;
        }
        pushed = true;
      }
    }
    cx = Math.max(radius, Math.min(boundsWidth - radius, cx));
    cy = Math.max(radius, Math.min(boundsHeight - radius, cy));
    if (!pushed) break;
  }

  return { x: cx, y: cy };
}

/**
 * Resolves circle overlap against solid MapProp AABBs (furniture like tables, server racks, crates).
 */
export function resolveCirclePropCollisions(
  x: number,
  y: number,
  radius: number,
  props: readonly MapProp[]
): Vec2 {
  let cx = x;
  let cy = y;
  const rSq = radius * radius;

  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < props.length; i++) {
      const p = props[i];
      if (!p.solid) continue;

      const x1 = p.x;
      const y1 = p.y;
      const x2 = p.x + p.width;
      const y2 = p.y + p.height;

      const closestX = Math.max(x1, Math.min(cx, x2));
      const closestY = Math.max(y1, Math.min(cy, y2));
      const dx = cx - closestX;
      const dy = cy - closestY;
      const distSq = dx * dx + dy * dy;

      if (distSq < rSq) {
        if (distSq > 1e-6) {
          const dist = Math.sqrt(distSq);
          const push = radius - dist;
          cx += (dx / dist) * push;
          cy += (dy / dist) * push;
        } else {
          const dLeft = Math.abs(cx - x1);
          const dRight = Math.abs(x2 - cx);
          const dTop = Math.abs(cy - y1);
          const dBottom = Math.abs(y2 - cy);
          const m = Math.min(dLeft, dRight, dTop, dBottom);
          if (m === dLeft) cx = x1 - radius;
          else if (m === dRight) cx = x2 + radius;
          else if (m === dTop) cy = y1 - radius;
          else cy = y2 + radius;
        }
      }
    }
  }

  return { x: cx, y: cy };
}

/** How far a circle reaches into the solid furniture it overlaps most. */
export function propOverlap(x: number, y: number, radius: number, props: readonly MapProp[]): number {
  let worst = 0;
  for (const p of props) {
    if (!p.solid) continue;
    const dx = x - Math.max(p.x, Math.min(x, p.x + p.width));
    const dy = y - Math.max(p.y, Math.min(y, p.y + p.height));
    if (Math.abs(dx) >= radius || Math.abs(dy) >= radius) continue;
    worst = Math.max(worst, radius - Math.hypot(dx, dy));
  }
  return worst;
}

/** Rounding and corners leave tiny overlaps that nobody can see. */
const MAX_PROP_OVERLAP = 0.5;

/**
 * Integrates one movement step with sub-stepping when displacement exceeds half radius,
 * ensuring players cannot tunnel through thin SOLID/GLASS walls or solid furniture even on frame spikes.
 */
export function stepCircleMovement(
  x: number,
  y: number,
  moveX: number,
  moveY: number,
  dtSec: number,
  walls: readonly WallSegment[],
  boundsWidth: number,
  boundsHeight: number,
  speed: number = PLAYER_SPEED,
  radius: number = PLAYER_RADIUS,
  props?: readonly MapProp[]
): { x: number; y: number; vx: number; vy: number } {
  const mag = Math.hypot(moveX, moveY);
  const nx = mag > 1e-4 ? moveX / Math.max(1, mag) : 0;
  const ny = mag > 1e-4 ? moveY / Math.max(1, mag) : 0;

  const vx = nx * speed;
  const vy = ny * speed;
  const dx = vx * dtSec;
  const dy = vy * dtSec;
  const totalMove = Math.hypot(dx, dy);

  const steps = Math.max(1, Math.ceil(totalMove / (radius * 0.45)));
  const solid = props ?? [];
  const settle = (px: number, py: number): Vec2 => {
    const wall = resolveCircleWallCollisions(px, py, radius, walls, boundsWidth, boundsHeight);
    if (solid.length === 0) return wall;
    const off = resolveCirclePropCollisions(wall.x, wall.y, radius, solid);
    return resolveCircleWallCollisions(off.x, off.y, radius, walls, boundsWidth, boundsHeight);
  };

  let cur: Vec2 = { x, y };
  let depth = propOverlap(x, y, radius, solid);
  const sx = dx / steps;
  const sy = dy / steps;
  for (let s = 0; s < steps; s++) {
    // Between a wall and furniture closer together than a player is wide, each pushes the player into the other.
    // Such a step is refused, sliding along one axis if that is clear. Anyone already stuck may always back out.
    for (const [mx, my] of [[sx, sy], [sx, 0], [0, sy]]) {
      const next = settle(cur.x + mx, cur.y + my);
      const nextDepth = propOverlap(next.x, next.y, radius, solid);
      if (nextDepth > Math.max(MAX_PROP_OVERLAP, depth)) continue;
      cur = next;
      depth = nextDepth;
      break;
    }
  }

  return { x: cur.x, y: cur.y, vx, vy };
}

/**
 * Ray-vs-segment intersection for 2D raycast vision.
 * Only SOLID walls block light; GLASS walls are transparent to light rays.
 */
export function raySegmentDistance(
  ox: number,
  oy: number,
  dirX: number,
  dirY: number,
  seg: WallSegment,
  maxDist: number
): number {
  const sx = seg.x2 - seg.x1;
  const sy = seg.y2 - seg.y1;
  const denom = dirX * sy - dirY * sx;
  if (Math.abs(denom) < 1e-8) return maxDist;

  const qpx = seg.x1 - ox;
  const qpy = seg.y1 - oy;
  const t = (qpx * sy - qpy * sx) / denom;
  const u = (qpx * dirY - qpy * dirX) / denom;

  if (t >= 0 && t < maxDist && u >= 0 && u <= 1) {
    return t;
  }
  return maxDist;
}

/**
 * Casts a single visibility ray against SOLID walls only (ignoring GLASS walls).
 */
export function castLightRay(
  ox: number,
  oy: number,
  angle: number,
  maxDist: number,
  walls: readonly WallSegment[]
): Vec2 {
  const dirX = Math.cos(angle);
  const dirY = Math.sin(angle);
  let best = maxDist;

  for (let i = 0; i < walls.length; i++) {
    const wall = walls[i];
    if (wall.kind !== 'SOLID') continue;
    const hit = raySegmentDistance(ox, oy, dirX, dirY, wall, best);
    if (hit < best) best = hit;
  }

  return {
    x: ox + dirX * best,
    y: oy + dirY * best
  };
}

function segmentsIntersect(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  dx: number,
  dy: number
): boolean {
  const denom = (bx - ax) * (dy - cy) - (by - ay) * (dx - cx);
  if (Math.abs(denom) < 1e-9) return false;
  const t = ((cx - ax) * (dy - cy) - (cy - ay) * (dx - cx)) / denom;
  const u = ((cx - ax) * (by - ay) - (cy - ay) * (bx - ax)) / denom;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1;
}

function pointToSegmentDist(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): number {
  const vx = x2 - x1;
  const vy = y2 - y1;
  const lenSq = vx * vx + vy * vy;
  const t = lenSq > 1e-8 ? Math.max(0, Math.min(1, ((px - x1) * vx + (py - y1) * vy) / lenSq)) : 0;
  return Math.hypot(px - (x1 + t * vx), py - (y1 + t * vy));
}

/**
 * Returns minimum distance between segment AB and any wall segment (0 if intersecting).
 */
export function segmentClearance(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  walls: readonly WallSegment[]
): number {
  let minDist = Infinity;
  for (let i = 0; i < walls.length; i++) {
    const w = walls[i];
    if (segmentsIntersect(ax, ay, bx, by, w.x1, w.y1, w.x2, w.y2)) {
      return 0;
    }
    const d1 = pointToSegmentDist(ax, ay, w.x1, w.y1, w.x2, w.y2);
    const d2 = pointToSegmentDist(bx, by, w.x1, w.y1, w.x2, w.y2);
    const d3 = pointToSegmentDist(w.x1, w.y1, ax, ay, bx, by);
    const d4 = pointToSegmentDist(w.x2, w.y2, ax, ay, bx, by);
    const d = Math.min(d1, d2, d3, d4);
    if (d < minDist) minDist = d;
  }
  return minDist;
}

/**
 * Checks line-of-sight from A to B against SOLID walls only (GLASS is transparent).
 */
export function hasLineOfSight(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  walls: readonly WallSegment[]
): boolean {
  const dist = Math.hypot(bx - ax, by - ay);
  if (dist < 1e-4) return true;
  const angle = Math.atan2(by - ay, bx - ax);
  const hit = castLightRay(ax, ay, angle, dist, walls);
  const hitDist = Math.hypot(hit.x - ax, hit.y - ay);
  return hitDist >= dist - 1;
}
