import type { ArenaBlueprint } from '@ns13/shared';
import { THEME_PALETTES, hash, rgba } from './palette';

type Ctx = CanvasRenderingContext2D;

function drawBedrock(ctx: Ctx, w: number, h: number): void {
  // Layered stone, then boulders
  for (let i = 0; i < 9; i++) {
    const y = (h * i) / 8;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(68, 58, 46, 0.22)' : 'rgba(40, 34, 28, 0.35)';
    ctx.beginPath();
    ctx.moveTo(0, y);
    for (let x = 0; x <= w; x += 90) ctx.lineTo(x, y + (hash(i * 91 + x) - 0.5) * 46);
    ctx.lineTo(w, y + h / 14);
    ctx.lineTo(0, y + h / 14);
    ctx.fill();
  }
  const stones = Math.round((w * h) / 9000);
  for (let i = 0; i < stones; i++) {
    const r = 5 + hash(i * 17) * 17;
    ctx.save();
    ctx.translate(hash(i * 7 + 1) * w, hash(i * 11 + 5) * h);
    ctx.rotate(hash(i * 23) * Math.PI);
    ctx.fillStyle = hash(i * 31) > 0.5 ? 'rgba(92, 80, 64, 0.3)' : 'rgba(10, 8, 6, 0.5)';
    ctx.beginPath();
    ctx.ellipse(0, 0, r, r * 0.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawPipe(ctx: Ctx, x1: number, y1: number, x2: number, y2: number, color: string, width: number): void {
  const len = Math.hypot(x2 - x1, y2 - y1);
  ctx.save();
  ctx.translate(x1, y1);
  ctx.rotate(Math.atan2(y2 - y1, x2 - x1));
  ctx.fillStyle = '#050403';
  ctx.fillRect(0, -width / 2 - 3, len, width + 6);
  ctx.fillStyle = color;
  ctx.fillRect(0, -width / 2, len, width);
  ctx.fillStyle = 'rgba(255, 240, 214, 0.22)';
  ctx.fillRect(0, -width * 0.34, len, width * 0.24);
  for (let t = 70; t < len; t += 190) {
    ctx.fillStyle = '#0A0807';
    ctx.fillRect(t, -width / 2 - 5, 14, width + 10);
    ctx.fillStyle = '#6A5B49';
    ctx.fillRect(t + 2, -width / 2 - 3, 10, width + 6);
  }
  ctx.restore();
}

/** Streets and rooftops seen from high above, hazy enough to stay behind the floorplan. */
function drawCityBelow(ctx: Ctx, w: number, h: number, warm: string, cool: string): void {
  const block = 118;
  const street = 26;
  for (let gx = -1; gx * block < w; gx++) {
    for (let gy = -1; gy * block < h; gy++) {
      const seed = gx * 7919 + gy * 104729;
      const x = gx * block + street / 2;
      const y = gy * block + street / 2;
      const size = block - street;
      const parts =
        hash(seed) > 0.45
          ? [
              { x, y, w: size * 0.55, h: size },
              { x: x + size * 0.6, y: y + size * 0.1, w: size * 0.4, h: size * 0.8 }
            ]
          : [{ x, y, w: size, h: size }];
      parts.forEach((p, i) => {
        const s = seed + i * 13;
        ctx.fillStyle = hash(s + 1) > 0.5 ? 'rgba(28, 44, 70, 0.75)' : 'rgba(18, 30, 52, 0.8)';
        ctx.fillRect(p.x, p.y, p.w, p.h);
        ctx.strokeStyle = 'rgba(90, 130, 180, 0.16)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(p.x + 3, p.y + 3, p.w - 6, p.h - 6);
        for (let k = 0; k < 9; k++) {
          if (hash(s * 3 + k) < 0.45) continue;
          ctx.fillStyle = rgba(hash(s * 5 + k) > 0.35 ? warm : cool, 0.2 + hash(s * 9 + k) * 0.35);
          ctx.fillRect(p.x + 6 + hash(s * 11 + k) * (p.w - 14), p.y + 6 + hash(s * 13 + k) * (p.h - 14), 3, 3);
        }
        if (hash(s + 77) > 0.9) {
          // Aircraft warning beacon
          ctx.fillStyle = 'rgba(248, 90, 90, 0.75)';
          ctx.beginPath();
          ctx.arc(p.x + p.w / 2, p.y + p.h / 2, 2.6, 0, Math.PI * 2);
          ctx.fill();
        }
      });
    }
  }
  // Traffic: headlights one way, tail lights the other
  for (let i = 0; i < (w * h) / 5200; i++) {
    const vertical = hash(i * 3) > 0.5;
    const lane = hash(i * 5 + 1) > 0.5 ? 5 : -5;
    const along = hash(i * 7 + 2) * (vertical ? h : w);
    const across = Math.floor(hash(i * 11 + 3) * ((vertical ? w : h) / block + 1)) * block + lane;
    ctx.fillStyle = lane > 0 ? 'rgba(254, 240, 180, 0.5)' : 'rgba(248, 80, 80, 0.45)';
    if (vertical) ctx.fillRect(across - 1, along, 2, 6);
    else ctx.fillRect(along, across - 1, 6, 2);
  }
  // Haze
  for (let i = 0; i < 14; i++) {
    const x = hash(i * 41) * w;
    const y = hash(i * 43) * h;
    const r = 180 + hash(i * 47) * 240;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(120, 160, 205, 0.1)');
    g.addColorStop(1, 'rgba(120, 160, 205, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
}

/** Steel deck ribs, girders and riveted columns of the tower's core. */
function drawTowerCore(ctx: Ctx, w: number, h: number): void {
  ctx.fillStyle = 'rgba(130, 124, 170, 0.09)';
  for (let y = 0; y < h; y += 16) ctx.fillRect(0, y, w, 2);
  const bay = 220;
  for (let x = 40; x < w; x += bay) {
    ctx.fillStyle = 'rgba(58, 54, 84, 0.55)';
    ctx.fillRect(x - 9, 0, 18, h);
    ctx.fillStyle = 'rgba(150, 144, 190, 0.16)';
    ctx.fillRect(x - 9, 0, 3, h);
  }
  for (let y = 40; y < h; y += bay) {
    ctx.fillStyle = 'rgba(66, 61, 94, 0.6)';
    ctx.fillRect(0, y - 9, w, 18);
    ctx.fillStyle = 'rgba(160, 154, 200, 0.18)';
    ctx.fillRect(0, y - 9, w, 3);
    for (let x = 40; x < w; x += bay) {
      ctx.fillStyle = '#100F1A';
      ctx.fillRect(x - 19, y - 19, 38, 38);
      ctx.fillStyle = '#4B4668';
      ctx.fillRect(x - 15, y - 15, 30, 30);
      ctx.fillStyle = '#8A84AB';
      for (const [dx, dy] of [[-10, -10], [10, -10], [-10, 10], [10, 10]]) {
        ctx.fillRect(x + dx - 2, y + dy - 2, 4, 4);
      }
    }
  }
}

/** The building the rooms sit in, so separate wings read as one structure. */
function drawSlab(ctx: Ctx, arena: ArenaBlueprint): void {
  const pal = THEME_PALETTES[arena.theme];
  const grow = (m: number, dy: number, color: string) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (const r of arena.rooms) ctx.roundRect(r.x - m, r.y - m + dy, r.width + m * 2, r.height + m * 2, 14);
    ctx.fill();
  };
  if (arena.theme === 'skybridge' || arena.theme === 'rooftop') {
    grow(34, 30, 'rgba(1, 4, 12, 0.35)');
    grow(28, 16, 'rgba(1, 4, 12, 0.6)');
  } else {
    grow(34, 8, 'rgba(0, 0, 0, 0.45)');
  }
  grow(26, 0, '#04060B');
  grow(23, 0, pal.slabRim);
  grow(19, 0, pal.slab);
}

export function drawExterior(ctx: Ctx, arena: ArenaBlueprint): void {
  const { width: w, height: h, theme } = arena;
  ctx.fillStyle = THEME_PALETTES[theme].void;
  ctx.fillRect(0, 0, w, h);

  switch (theme) {
    case 'archive':
      drawBedrock(ctx, w, h);
      for (let i = 1; i < 4; i++) drawPipe(ctx, (w * i) / 4 + 37, 0, (w * i) / 4 + 37, h, '#3F4A46', 18);
      drawPipe(ctx, 0, 22, w, 22, '#7A4A2B', 14);
      drawPipe(ctx, 0, h - 20, w, h - 20, '#4E5A4B', 16);
      drawPipe(ctx, 24, 0, 24, h, '#5B4A3A', 12);
      drawPipe(ctx, w - 22, 0, w - 22, h, '#7A4A2B', 12);
      break;
    case 'skybridge':
      drawCityBelow(ctx, w, h, '#FDE68A', '#BAE6FD');
      break;
    case 'rooftop':
      drawCityBelow(ctx, w, h, '#FDBA74', '#99F6E4');
      break;
    case 'corporate':
    case 'lobby':
      drawTowerCore(ctx, w, h);
      break;
  }
  drawSlab(ctx, arena);
}
