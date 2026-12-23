import type { Vec2, WallSegment } from './types.js';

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
 * Integrates one movement step with sub-stepping when displacement exceeds half radius,
 * ensuring players cannot tunnel through thin SOLID or GLASS walls even on frame spikes.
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
  radius: number = PLAYER_RADIUS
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
  let curX = x;
  let curY = y;

  for (let s = 0; s < steps; s++) {
    const resolved = resolveCircleWallCollisions(
      curX + dx / steps,
      curY + dy / steps,
      radius,
      walls,
      boundsWidth,
      boundsHeight
    );
    curX = resolved.x;
    curY = resolved.y;
  }

  return { x: curX, y: curY, vx, vy };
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
