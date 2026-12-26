import { hasLineOfSight } from './collision.js';
import type { VisionStyleOption, WallSegment } from './types.js';

export interface VisionParams {
  originX: number;
  originY: number;
  aimAngle: number;
  walls: readonly WallSegment[];
  visionStyle: VisionStyleOption;
  powerOutage: boolean;
  nightVision: boolean;
  /** The player switched their flashlight off: only what is right around them stays visible. */
  lightOff?: boolean;
  /** Shrinks normal vision for dark rooms and low battery (1 = full). */
  visionScale?: number;
  cctvRadius?: number;
  blackoutStatic?: boolean;
}

export const CONE_HALF_ARC = (35 * Math.PI) / 180;

/** Radius seen in every direction, plus the longer flashlight cone when there is one. */
export function visionShape(
  p: Pick<VisionParams, 'visionStyle' | 'powerOutage' | 'nightVision' | 'lightOff' | 'visionScale' | 'cctvRadius'>
): { ring: number; cone: number } {
  if (p.cctvRadius !== undefined) return { ring: p.cctvRadius, cone: 0 };
  if (p.lightOff) return { ring: p.powerOutage ? 60 : 95, cone: 0 };
  if (p.nightVision) return { ring: 340, cone: 0 };
  const scale = p.visionScale ?? 1;
  if (p.visionStyle === 'classic_360') return { ring: (p.powerOutage ? 120 : 320) * scale, cone: 0 };
  return { ring: p.powerOutage ? 75 : 130, cone: (p.powerOutage ? 180 : 420) * scale };
}

/** Whether a world point is inside the area the darkness mask leaves visible. */
export function isInVision(p: VisionParams, x: number, y: number): boolean {
  if (p.blackoutStatic) return false;
  const dx = x - p.originX;
  const dy = y - p.originY;
  const dist = Math.hypot(dx, dy);
  const { ring, cone } = visionShape(p);
  if (dist > ring) {
    const off = Math.atan2(dy, dx) - p.aimAngle;
    if (dist > cone || Math.cos(off) < Math.cos(CONE_HALF_ARC)) return false;
  }
  return hasLineOfSight(p.originX, p.originY, x, y, p.walls);
}
