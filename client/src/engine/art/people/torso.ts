import { FLOOR_Y, shade, type Rig } from './rig';
import type { OutfitKind } from './types';

export interface Cut {
  /** Height of the lower edge, as a share of the hip height. 1 stops at the hip. */
  hem: number;
  /** Extra half width at the lower edge. */
  flare: number;
  sleeves: 'long' | 'short';
  /** Sleeve color, when it is not the main color. */
  sleeve?: 'under';
  /** Added all round for thick clothes. */
  padding: number;
}

const base: Cut = { hem: 0.82, flare: 0, sleeves: 'long', padding: 0 };

export const CUTS: Record<OutfitKind, Cut> = {
  scrubs: { ...base, hem: 0.72, flare: 0.7, sleeves: 'short' },
  hoodie: { ...base, padding: 0.6 },
  work_jacket: { ...base, hem: 0.78, flare: 0.4, padding: 0.5 },
  uniform: { ...base, hem: 0.92 },
  blazer: { ...base, hem: 0.62, flare: 1 },
  overalls: { ...base, hem: 0.8, sleeves: 'short', sleeve: 'under' },
  dress: { ...base, hem: 0.38, flare: 4.6, sleeves: 'short' },
  coveralls: { ...base, hem: 0.7, padding: 0.4 },
  bellhop: { ...base, hem: 0.95 },
  puffer: { ...base, hem: 0.86, flare: 0.6, padding: 1.5 },
  chef_jacket: { ...base, hem: 0.66, flare: 0.6, padding: 0.3 },
  fire_coat: { ...base, hem: 0.36, flare: 2.2, padding: 0.7 },
  tabard: { ...base, hem: 0.55, flare: 1 },
  raincoat: { ...base, hem: 0.24, flare: 3.8, padding: 0.8 },
  cardigan: { ...base, hem: 0.42, flare: 1.4, padding: 0.3 },
  apron_dress: { ...base, hem: 0.4, flare: 3, sleeves: 'short' }
};

/** The outline of someone's upper body from the current direction, and points on its surface. */
export class Torso {
  readonly top: number;
  readonly waist: number;
  readonly hem: number;
  private readonly side: { top: number; waist: number; hem: number };
  private readonly deep: { top: number; waist: number; hem: number };
  private readonly lean: number;

  constructor(readonly rig: Rig, readonly cut: Cut, sway: number) {
    const { look } = rig;
    const pad = cut.padding;
    this.top = rig.shoulderH;
    this.waist = rig.hipH + 3.5;
    this.hem = rig.hipH * cut.hem;
    this.side = {
      top: look.shoulders + pad,
      waist: look.shoulders * 0.78 + look.belly + pad,
      hem: look.shoulders * 0.82 + look.belly * 0.8 + pad + cut.flare
    };
    this.deep = {
      top: rig.depth + pad * 0.6,
      waist: rig.depth * 0.9 + look.belly + pad * 0.7,
      hem: rig.depth * 0.95 + look.belly * 0.7 + pad * 0.6 + cut.flare * 0.8
    };
    this.lean = rig.fx * look.belly * 0.5 + sway;
  }

  private at(profile: { top: number; waist: number; hem: number }, h: number): number {
    if (h >= this.waist) {
      return profile.waist + ((profile.top - profile.waist) * (h - this.waist)) / (this.top - this.waist);
    }
    return profile.hem + ((profile.waist - profile.hem) * (h - this.hem)) / Math.max(1, this.waist - this.hem);
  }

  half(h: number): number {
    return this.rig.span(this.at(this.side, h), this.at(this.deep, h));
  }

  center(h: number): number {
    return h >= this.waist ? (this.lean * (this.top - h)) / (this.top - this.waist) : this.lean;
  }

  /** A point on the chest (`front` 1) or the back (`front` -1), `s` from the middle line. */
  on(s: number, h: number, front: 1 | -1 = 1): [x: number, y: number] {
    const { rig } = this;
    const side = this.at(this.side, h);
    const k = Math.min(1, Math.abs(s) / side);
    const f = front * this.at(this.deep, h) * Math.sqrt(1 - k * k);
    return [this.center(h) + rig.x(s, f), FLOOR_Y - h + rig.near(s, f) * 0.22];
  }

  path(): void {
    const { ctx } = this.rig;
    const y = (h: number) => FLOOR_Y - h;
    const wt = this.half(this.top);
    const ww = this.half(this.waist);
    const wh = this.half(this.hem);
    const cw = this.center(this.waist);
    const ch = this.center(this.hem);
    const neck = Math.min(3.6, wt * 0.5);
    ctx.beginPath();
    ctx.moveTo(-neck, y(this.top + 0.6));
    ctx.lineTo(neck, y(this.top + 0.6));
    ctx.quadraticCurveTo(wt, y(this.top - 0.2), wt, y(this.top - 4.6));
    ctx.quadraticCurveTo(cw + ww, y(this.waist + 3), cw + ww, y(this.waist));
    ctx.lineTo(ch + wh, y(this.hem));
    ctx.quadraticCurveTo(ch, y(this.hem) + 3, ch - wh, y(this.hem));
    ctx.lineTo(cw - ww, y(this.waist));
    ctx.quadraticCurveTo(cw - ww, y(this.waist + 3), -wt, y(this.top - 4.6));
    ctx.quadraticCurveTo(-wt, y(this.top - 0.2), -neck, y(this.top + 0.6));
    ctx.closePath();
  }

  /** A stripe all the way round. The near side hangs lower because we look down on it. */
  band(h: number, hex: string, width: number): void {
    const { ctx } = this.rig;
    const w = this.half(h) + 2;
    const cx = this.center(h);
    ctx.beginPath();
    ctx.moveTo(cx - w, FLOOR_Y - h - 0.6);
    ctx.quadraticCurveTo(cx, FLOOR_Y - h + 2.6, cx + w, FLOOR_Y - h - 0.6);
    this.rig.line(hex, width);
  }

  /** A line across the chest or back through points given as side and height. */
  seam(points: ReadonlyArray<readonly [s: number, h: number]>, hex: string, width: number, front: 1 | -1 = 1): void {
    const { ctx } = this.rig;
    ctx.beginPath();
    for (const [s, h] of points) ctx.lineTo(...this.on(s, h, front));
    this.rig.line(hex, width);
  }

  patch(points: ReadonlyArray<readonly [s: number, h: number]>, hex: string, front: 1 | -1 = 1): void {
    const { ctx } = this.rig;
    ctx.beginPath();
    for (const [s, h] of points) ctx.lineTo(...this.on(s, h, front));
    ctx.closePath();
    this.rig.fill(hex);
  }

  button(s: number, h: number, r: number, hex: string): void {
    this.rig.dot(...this.on(s, h), r, hex);
  }

  /** Soft shadow under the chin and down the side away from the light. */
  shading(): void {
    const { ctx, main } = this.rig;
    const w = this.half(this.waist);
    const c = this.center(this.waist);
    ctx.beginPath();
    ctx.moveTo(c + w * 0.42, FLOOR_Y - this.top - 2);
    ctx.quadraticCurveTo(c + w * 0.7, FLOOR_Y - this.waist, c + w * 0.45, FLOOR_Y - this.hem + 6);
    ctx.lineTo(c + w + 9, FLOOR_Y - this.hem + 6);
    ctx.lineTo(c + w + 9, FLOOR_Y - this.top - 2);
    ctx.closePath();
    this.rig.fill(shade(main));
  }
}
