import type { Skull } from './hair';
import { HEAD_R, shade, type Rig } from './rig';
import type { HeadwearKind } from './types';

type Layer = 'behind' | 'front';

/** Rounded top of a hat. `base` is how far above the middle of the head it starts. */
function dome(skull: Skull, hex: string, base: number, wide: number, tall: number): void {
  const { cx, cy, rig } = skull;
  const { ctx } = rig;
  const y = cy - base;
  ctx.beginPath();
  ctx.moveTo(cx - wide, y);
  ctx.bezierCurveTo(cx - wide, y - tall * 1.3, cx + wide, y - tall * 1.3, cx + wide, y);
  ctx.quadraticCurveTo(cx, y + 2.2, cx - wide, y);
  ctx.closePath();
  rig.inked(hex, 1.4);
}

/** Flat ring around a hat, seen from above. */
function brim(skull: Skull, hex: string, base: number, side: number, depth: number, forward = 0): void {
  const { rig } = skull;
  const [x, y] = skull.at(0, forward, base);
  rig.blob(x, y, rig.span(side, depth), 3 + Math.abs(rig.fy) * 1.2);
  rig.inked(hex, 1.4);
}

/** Peak of a cap: only on the side they face. */
function peak(skull: Skull, hex: string, base: number, layer: Layer): void {
  const { rig } = skull;
  if ((rig.fy < -0.35) !== (layer === 'behind')) return;
  const [x, y] = skull.at(0, HEAD_R - 0.4, base);
  rig.blob(x, y, rig.span(6, 3.8), 1.9);
  rig.inked(hex, 1.2);
}

function hatBand(skull: Skull, hex: string, base: number, wide: number, width: number): void {
  const { cx, cy, rig } = skull;
  rig.ctx.beginPath();
  rig.ctx.moveTo(cx - wide, cy - base);
  rig.ctx.quadraticCurveTo(cx, cy - base + 2.2, cx + wide, cy - base);
  rig.line(hex, width);
}

function badge(skull: Skull, hex: string, base: number, r: number): void {
  const { rig } = skull;
  if (rig.fy < -0.1) return;
  const [x, y] = skull.at(0, HEAD_R, base);
  rig.dot(x, y - rig.fy * 1.2, r, hex);
}

function earCups(skull: Skull, hex: string, size: number, layer: Layer, only?: 1 | -1): void {
  const { rig } = skull;
  for (const side of [-1, 1] as const) {
    if (only && side !== only) continue;
    const near = rig.near(side * HEAD_R, 0);
    if (near < -2 !== (layer === 'behind')) continue;
    const [x, y] = skull.at(side * (HEAD_R + 0.4), 0, 0.2);
    rig.blob(x, y, rig.span(size * 0.62, size), size * 1.12);
    rig.inked(hex, 1.3);
  }
}

function headband(skull: Skull, hex: string, width: number): void {
  const { cx, cy, rig } = skull;
  rig.ctx.beginPath();
  rig.ctx.ellipse(cx, cy, Math.max(1.6, Math.abs(rig.fy) * (HEAD_R + 0.8)), HEAD_R + 1, 0, Math.PI, Math.PI * 2);
  rig.limb(hex, width, 1.2);
}

type Draw = (skull: Skull, rig: Rig, layer: Layer) => void;

const DRAW: Record<HeadwearKind, Draw> = {
  none: () => undefined,
  headphones(skull, rig, layer) {
    const hex = rig.look.headwearColor;
    if (layer === 'front') headband(skull, hex, 2.3);
    earCups(skull, rig.look.under, 3.7, layer);
  },
  headset(skull, rig, layer) {
    const hex = rig.look.headwearColor;
    if (layer === 'front') headband(skull, hex, 1.3);
    earCups(skull, '#334155', 2.7, layer, 1);
    if (layer === 'front' && rig.fy > -0.2) {
      const { ctx } = rig;
      const from = skull.at(HEAD_R, 0, -1);
      const to = skull.at(3, HEAD_R, -3.4);
      ctx.beginPath();
      ctx.moveTo(...from);
      ctx.quadraticCurveTo(from[0], to[1] + 1.4, ...to);
      rig.line('#334155', 1);
      rig.dot(...to, 1.1, '#334155');
    }
  },
  hard_hat(skull, rig, layer) {
    if (layer === 'behind') return;
    const hex = rig.look.headwearColor;
    brim(skull, shade(hex), 4.4, HEAD_R + 2.2, HEAD_R + 2.4, 0.6);
    dome(skull, hex, 4.6, HEAD_R + 0.4, 7);
    const { cx, cy, ctx } = { cx: skull.cx, cy: skull.cy, ctx: rig.ctx };
    ctx.beginPath();
    ctx.moveTo(cx - rig.fx * 2, cy - 11);
    ctx.lineTo(cx + rig.fx * 5, cy - 5 + rig.fy * 0.8);
    rig.line(rig.main, 2.4);
  },
  peaked_cap(skull, rig, layer) {
    const hex = rig.look.headwearColor;
    if (layer === 'front') {
      // Crown wider than the band
      const { cx, cy } = skull;
      rig.blob(cx, cy - 9.2, HEAD_R + 2.4, 3.9);
      rig.inked(hex, 1.4);
      dome(skull, hex, 5, HEAD_R, 4.6);
      rig.blob(cx, cy - 9.8, HEAD_R + 1.3, 2.7);
      rig.fill(rig.main);
      hatBand(skull, '#0F172A', 5.4, HEAD_R, 2.2);
    }
    peak(skull, '#0F172A', 5, layer);
    if (layer === 'front') badge(skull, rig.look.accent, 9.6, 1.6);
  },
  bucket_hat(skull, rig, layer) {
    if (layer === 'behind') return;
    const hex = rig.look.headwearColor;
    brim(skull, hex, 4.4, HEAD_R + 4.6, HEAD_R + 4.6);
    dome(skull, hex, 5, HEAD_R - 0.2, 7.2);
    hatBand(skull, rig.main, 5.6, HEAD_R, 2.2);
  },
  pillbox(skull, rig, layer) {
    if (layer === 'behind') return;
    const { cx, cy } = skull;
    const { ctx } = rig;
    const hex = rig.look.headwearColor;
    ctx.beginPath();
    ctx.moveTo(cx - 5.8, cy - 5.6);
    ctx.lineTo(cx - 5.4, cy - 11);
    ctx.lineTo(cx + 5.4, cy - 11);
    ctx.lineTo(cx + 5.8, cy - 5.6);
    ctx.quadraticCurveTo(cx, cy - 3, cx - 5.8, cy - 5.6);
    ctx.closePath();
    rig.inked(hex, 1.4);
    rig.blob(cx, cy - 11, 5.4, 1.9);
    rig.inked(hex, 0.8);
    rig.dot(cx, cy - 11.6, 1.1, rig.look.accent);
    ctx.beginPath();
    ctx.moveTo(cx - 5.7, cy - 6.6);
    ctx.quadraticCurveTo(cx, cy - 4, cx + 5.7, cy - 6.6);
    rig.line(rig.look.accent, 1.5);
  },
  bike_helmet(skull, rig, layer) {
    if (layer === 'behind') return;
    const hex = rig.look.headwearColor;
    dome(skull, hex, 4, HEAD_R + 1.4, 8.4);
    const { cx, cy } = skull;
    const { ctx } = rig;
    // Vents run from front to back
    for (const s of [-4.2, 0, 4.2]) {
      ctx.beginPath();
      ctx.moveTo(cx + rig.x(s, -3), cy - 10.2 + Math.abs(s) * 0.25);
      ctx.lineTo(cx + rig.x(s * 1.25, 5), cy - 5.8);
      rig.line(rig.main, 1.9);
    }
  },
  toque(skull, rig, layer) {
    if (layer === 'behind') return;
    const { cx, cy } = skull;
    const { ctx } = rig;
    const hex = rig.look.headwearColor;
    ctx.beginPath();
    ctx.moveTo(cx - 6.6, cy - 6);
    ctx.bezierCurveTo(cx - 13, cy - 11, cx - 9, cy - 17, cx - 4.4, cy - 14.8);
    ctx.bezierCurveTo(cx - 3, cy - 18, cx + 3, cy - 18, cx + 4.4, cy - 14.8);
    ctx.bezierCurveTo(cx + 9, cy - 17, cx + 13, cy - 11, cx + 6.6, cy - 6);
    ctx.closePath();
    rig.inked(hex, 1.4);
    ctx.beginPath();
    for (const x of [-3, 0.4, 3.6]) {
      ctx.moveTo(cx + x, cy - 7);
      ctx.lineTo(cx + x * 1.3, cy - 11.4);
    }
    rig.line('#CBD5E1', 1);
    ctx.beginPath();
    ctx.moveTo(cx - 7.2, cy - 4.4);
    ctx.lineTo(cx - 6.8, cy - 8);
    ctx.lineTo(cx + 6.8, cy - 8);
    ctx.lineTo(cx + 7.2, cy - 4.4);
    ctx.quadraticCurveTo(cx, cy - 2.2, cx - 7.2, cy - 4.4);
    ctx.closePath();
    rig.inked(hex, 1.2);
  },
  fire_helmet(skull, rig, layer) {
    if (layer === 'behind') return;
    const hex = rig.look.headwearColor;
    // The long back edge keeps water off the neck
    brim(skull, shade(hex), 4.2, HEAD_R + 3, HEAD_R + 4.2, -1.8);
    dome(skull, hex, 4.6, HEAD_R + 0.5, 7.8);
    hatBand(skull, rig.look.accent, 5.4, HEAD_R + 0.3, 1.8);
    badge(skull, rig.look.accent, 8.2, 2.4);
  },
  headscarf(skull, rig, layer) {
    const hex = rig.look.headwearColor;
    const [kx, ky] = skull.at(0, -HEAD_R - 0.6, 2);
    if (rig.fy > 0.1 === (layer === 'behind')) {
      // Two loose ends hanging from one knot
      const { ctx } = rig;
      ctx.beginPath();
      ctx.moveTo(kx, ky);
      ctx.lineTo(kx - 3.4, ky + 6.4);
      ctx.lineTo(kx - 0.4, ky + 5.4);
      ctx.lineTo(kx + 2.4, ky + 7.4);
      ctx.closePath();
      rig.inked(hex, 1.2);
      rig.blob(kx, ky + 0.6, 2, 1.7);
      rig.inked(rig.main, 1);
    }
    if (layer === 'behind') return;
    dome(skull, hex, 3.8, HEAD_R + 0.4, 6.8);
    hatBand(skull, rig.main, 4.5, HEAD_R + 0.1, 1.8);
  },
  hood(skull, rig, layer) {
    // The face opening is cut by drawFace, which paints on top of this
    if (layer !== 'behind') return;
    const { cx, cy } = skull;
    const { ctx } = rig;
    const back = -rig.fx * 2.6;
    ctx.beginPath();
    ctx.moveTo(cx - 9.6 + back, cy + 8.6);
    ctx.bezierCurveTo(cx - 12.6 + back, cy - 5, cx - 7 + back, cy - 12.4, cx + back * 0.6, cy - 12);
    ctx.bezierCurveTo(cx + 7 + back, cy - 12.4, cx + 12.6 + back, cy - 5, cx + 9.6 + back, cy + 8.6);
    ctx.closePath();
    rig.inked(shade(rig.main), 1.5);
  },
  beanie(skull, rig, layer) {
    if (layer === 'behind') return;
    const hex = rig.look.headwearColor;
    dome(skull, hex, 4.4, HEAD_R + 0.5, 8.6);
    hatBand(skull, shade(hex), 5, HEAD_R + 0.3, 3);
  }
};

export function drawHeadwear(skull: Skull, layer: Layer): void {
  DRAW[skull.rig.look.headwear](skull, skull.rig, layer);
}
