import { SHIFT_BOT_MAP, type ShiftBotId } from '@ns13/shared';
import { INK } from '../palette';
import { LOOKS } from './looks';
import type { PersonLook, TintKind } from './types';

/** Feet stand this far below the player position, which is the middle of the collision circle. */
export const FLOOR_Y = 16;
/** How much of the floor's depth is left when seen from above at an angle. */
const TILT = 0.4;
export const HEAD_R = 7.9;

export type Ctx = CanvasRenderingContext2D;

function channels(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
}

/** Colors are few and reused every frame, so each mix is worked out once. */
const mixes = new Map<string, string>();

export function mix(a: string, b: string, t: number): string {
  const key = `${a}${b}${t}`;
  const known = mixes.get(key);
  if (known) return known;
  const [ar, ag, ab] = channels(a);
  const [br, bg, bb] = channels(b);
  const to = (x: number, y: number) =>
    Math.round(x + (y - x) * t)
      .toString(16)
      .padStart(2, '0');
  const out = `#${to(ar, br)}${to(ag, bg)}${to(ab, bb)}`;
  mixes.set(key, out);
  return out;
}

const TINTS: Record<Exclude<TintKind, 'none'>, readonly [toward: string, amount: number]> = {
  ghost: ['#8BE9FD', 0.62],
  flash: ['#FFFFFF', 1],
  shadow: ['#05070E', 0.86],
  chalk: ['#D5DCE6', 1],
  gap: ['#111827', 1]
};

/** The same color in shadow. */
export function shade(hex: string): string {
  return mix(hex, '#0B1020', 0.27);
}

/**
 * Turns points on a body into points on the canvas for one facing direction. Every part of a
 * person goes through this, so front, back and side views all come from the same drawing code.
 */
export class Rig {
  readonly look: PersonLook;
  readonly main: string;
  /** Facing on the floor. `fy` above 0 is towards the viewer. */
  readonly fx: number;
  readonly fy: number;
  readonly hipH: number;
  readonly shoulderH: number;
  readonly headH: number;
  /** Half the depth of the chest. */
  readonly depth = 5.4;

  constructor(
    readonly ctx: Ctx,
    botId: ShiftBotId,
    angle: number,
    breath: number,
    readonly tint: TintKind = 'none',
    /** Extra outline, used to trace a figure in chalk. */
    readonly trace = 0
  ) {
    this.look = LOOKS[botId];
    this.main = SHIFT_BOT_MAP[botId].chassisColor;
    this.fx = Math.cos(angle);
    this.fy = Math.sin(angle);
    this.hipH = 12.5 * this.look.height;
    this.shoulderH = 25.5 * this.look.height + breath * 0.45;
    this.headH = this.shoulderH + 8 + breath * 0.2;
  }

  /** How far a point is towards the viewer. Below 0 it is on the far side of the body. */
  near(s: number, f: number): number {
    return this.fy * f + this.fx * s;
  }

  x(s: number, f: number): number {
    return this.fx * f - this.fy * s;
  }

  y(s: number, f: number, h: number): number {
    return FLOOR_Y + this.near(s, f) * TILT - h;
  }

  /** Half the outline width of a body slice `side` wide and `depth` deep, from this direction. */
  span(side: number, depth: number): number {
    return Math.hypot(side * this.fy, depth * this.fx);
  }

  color(hex: string): string {
    return this.tint === 'none' ? hex : mix(hex, ...TINTS[this.tint]);
  }

  fill(hex: string): void {
    this.ctx.fillStyle = this.color(hex);
    this.ctx.fill();
  }

  /** Fills the current path and gives it the dark outline that keeps people readable at a distance. */
  inked(hex: string, width = 1.5): void {
    const { ctx } = this;
    this.outline(width);
    ctx.fillStyle = this.color(hex);
    ctx.fill();
  }

  outline(width = 1.5): void {
    const { ctx } = this;
    ctx.strokeStyle = this.color(INK);
    ctx.lineWidth = width * 2 + this.trace;
    ctx.stroke();
  }

  line(hex: string, width: number): void {
    this.ctx.strokeStyle = this.color(hex);
    this.ctx.lineWidth = width;
    this.ctx.stroke();
  }

  /** Strokes the current path as a rounded limb with an outline. */
  limb(hex: string, width: number, ink = 1.4): void {
    this.line(INK, width + ink * 2 + this.trace);
    this.line(hex, width);
  }

  dot(x: number, y: number, r: number, hex: string): void {
    this.ctx.beginPath();
    this.ctx.arc(x, y, r, 0, Math.PI * 2);
    this.fill(hex);
  }

  blob(x: number, y: number, rx: number, ry: number, rotation = 0): void {
    this.ctx.beginPath();
    this.ctx.ellipse(x, y, rx, ry, rotation, 0, Math.PI * 2);
  }
}
