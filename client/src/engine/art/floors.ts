import type { ArenaBlueprint, FloorStyle, RoomZone } from '@ns13/shared';
import { THEME_PALETTES, hash, hashString, mix, rgba } from './palette';

type Ctx = CanvasRenderingContext2D;

/** Material tint blended into each room's own floorColor. */
const MATERIAL: Record<FloorStyle, { tint: string; amount: number }> = {
  concrete: { tint: '#56585C', amount: 0.55 },
  steel_grate: { tint: '#3F4B5A', amount: 0.55 },
  lab_tile: { tint: '#5C8593', amount: 0.55 },
  wood_plank: { tint: '#7A5233', amount: 0.65 },
  carpet: { tint: '#5A5F86', amount: 0.35 },
  marble: { tint: '#7E8498', amount: 0.55 },
  terrazzo: { tint: '#646A74', amount: 0.5 },
  checker: { tint: '#6B7280', amount: 0.45 },
  grass: { tint: '#3E7A3F', amount: 0.7 },
  roof_gravel: { tint: '#5E6166', amount: 0.6 }
};

/** Fallback for zones that do not name a floor material. */
function guessFloor(room: RoomZone): FloorStyle {
  const id = room.id.toLowerCase();
  if (/hub|boardroom|atrium|lobby|foyer|elevator_bay/.test(id)) return 'marble';
  if (/server|boiler|generator|battery|hvac|pump|robotics|drone|cargo|freight|helipad/.test(id)) return 'steel_grate';
  if (/clinic|biomed|cryo|cold/.test(id)) return 'lab_tile';
  if (/greenhouse/.test(id)) return 'grass';
  if (/espresso|breakroom|lounge|exec/.test(id)) return 'wood_plank';
  return 'terrazzo';
}

function grid(ctx: Ctx, r: RoomZone, tile: number, color: string, lw = 1): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = lw;
  ctx.beginPath();
  for (let x = r.x + tile; x < r.x + r.width; x += tile) {
    ctx.moveTo(x, r.y);
    ctx.lineTo(x, r.y + r.height);
  }
  for (let y = r.y + tile; y < r.y + r.height; y += tile) {
    ctx.moveTo(r.x, y);
    ctx.lineTo(r.x + r.width, y);
  }
  ctx.stroke();
}

function scatter(
  r: RoomZone,
  seed: number,
  areaPer: number,
  draw: (x: number, y: number, h: number, i: number) => void
): void {
  const n = Math.round((r.width * r.height) / areaPer);
  for (let i = 0; i < n; i++) {
    draw(r.x + hash(seed + i * 3) * r.width, r.y + hash(seed + i * 5 + 1) * r.height, hash(seed + i * 7 + 2), i);
  }
}

function tiles(r: RoomZone, size: number, draw: (x: number, y: number, i: number, j: number) => void): void {
  for (let x = r.x, i = 0; x < r.x + r.width; x += size, i++) {
    for (let y = r.y, j = 0; y < r.y + r.height; y += size, j++) draw(x, y, i, j);
  }
}

function drawPlanks(ctx: Ctx, r: RoomZone, seed: number): void {
  const ph = 24;
  for (let y = r.y, row = 0; y < r.y + r.height; y += ph, row++) {
    let x = r.x - hash(seed + row) * 130;
    for (let k = 0; x < r.x + r.width; k++) {
      const len = 110 + hash(seed + row * 31 + k) * 90;
      const h = hash(seed + row * 53 + k * 7);
      ctx.fillStyle =
        h > 0.5
          ? `rgba(255, 214, 160, ${((h - 0.5) * 0.16).toFixed(3)})`
          : `rgba(20, 8, 0, ${((0.5 - h) * 0.4).toFixed(3)})`;
      ctx.fillRect(x, y, len, ph);
      ctx.fillStyle = 'rgba(18, 8, 2, 0.5)';
      ctx.fillRect(x, y, 1.6, ph);
      ctx.strokeStyle = 'rgba(30, 14, 4, 0.2)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x + 10, y + ph * 0.35);
      ctx.quadraticCurveTo(x + len / 2, y + ph * (0.2 + h * 0.6), x + len - 10, y + ph * 0.55);
      ctx.stroke();
      x += len;
    }
    ctx.fillStyle = 'rgba(18, 8, 2, 0.5)';
    ctx.fillRect(r.x, y, r.width, 1.6);
  }
}

function drawMaterial(ctx: Ctx, r: RoomZone, floor: FloorStyle, seed: number, accent: string): void {
  switch (floor) {
    case 'concrete':
      scatter(r, seed, 5200, (x, y, h) => {
        ctx.fillStyle = h > 0.5 ? 'rgba(255, 255, 255, 0.022)' : 'rgba(0, 0, 0, 0.06)';
        ctx.beginPath();
        ctx.ellipse(x, y, 26 + h * 50, 14 + h * 26, h * 3, 0, Math.PI * 2);
        ctx.fill();
      });
      grid(ctx, r, 160, 'rgba(0, 0, 0, 0.28)', 3);
      grid(ctx, r, 160, 'rgba(255, 255, 255, 0.05)');
      scatter(r, seed + 9, 900, (x, y, h) => {
        ctx.fillStyle = h > 0.5 ? 'rgba(255, 255, 255, 0.05)' : 'rgba(0, 0, 0, 0.16)';
        ctx.fillRect(x, y, 2, 2);
      });
      break;
    case 'steel_grate':
      grid(ctx, r, 72, 'rgba(0, 0, 0, 0.42)', 3);
      grid(ctx, r, 72, 'rgba(200, 215, 235, 0.09)');
      // Diamond-plate tread, alternating direction
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      for (const dir of [0, 1]) {
        const s = dir ? 4 : -4;
        ctx.strokeStyle = dir ? 'rgba(210, 225, 245, 0.11)' : 'rgba(0, 0, 0, 0.24)';
        ctx.beginPath();
        tiles(r, 18, (x, y, i, j) => {
          if ((i + j) % 2 !== dir) return;
          ctx.moveTo(x + 5, y + 9 - s);
          ctx.lineTo(x + 13, y + 9 + s);
        });
        ctx.stroke();
      }
      break;
    case 'lab_tile':
      tiles(r, 48, (x, y, i, j) => {
        const h = hash(seed + i * 37 + j * 101);
        ctx.fillStyle = h > 0.86 ? rgba(accent, 0.13) : `rgba(255, 255, 255, ${(h * 0.045).toFixed(3)})`;
        ctx.fillRect(x, y, 48, 48);
      });
      grid(ctx, r, 48, 'rgba(8, 26, 34, 0.45)', 2);
      if (r.kind !== 'corridor') {
        ctx.strokeStyle = rgba(accent, 0.32);
        ctx.lineWidth = 3;
        ctx.strokeRect(r.x + 26, r.y + 34, r.width - 52, r.height - 60);
      }
      break;
    case 'wood_plank':
      drawPlanks(ctx, r, seed);
      break;
    case 'carpet':
      tiles(r, 64, (x, y, i, j) => {
        ctx.fillStyle = (i + j) % 2 ? 'rgba(255, 255, 255, 0.028)' : 'rgba(0, 0, 0, 0.07)';
        ctx.fillRect(x, y, 64, 64);
        if (hash(seed + i * 17 + j * 29) > 0.72) {
          ctx.fillStyle = rgba(accent, 0.1);
          ctx.fillRect(x + 8, y + 26, 48, 5);
          ctx.fillRect(x + 8, y + 36, 30, 5);
        }
      });
      if (r.kind !== 'corridor') {
        ctx.strokeStyle = rgba(accent, 0.24);
        ctx.lineWidth = 5;
        ctx.strokeRect(r.x + 24, r.y + 32, r.width - 48, r.height - 56);
      }
      break;
    case 'marble':
      tiles(r, 96, (x, y, i, j) => {
        ctx.fillStyle = `rgba(255, 255, 255, ${(hash(seed + i * 19 + j * 71) * 0.06).toFixed(3)})`;
        ctx.fillRect(x, y, 96, 96);
      });
      scatter(r, seed + 3, 15000, (x, y, h) => {
        ctx.strokeStyle = 'rgba(235, 240, 255, 0.11)';
        ctx.lineWidth = 1 + h * 1.6;
        ctx.beginPath();
        ctx.moveTo(x - 60, y - 34 * h);
        ctx.bezierCurveTo(x - 20, y + 30, x + 14, y - 40 * h, x + 66, y + 28);
        ctx.stroke();
      });
      grid(ctx, r, 96, 'rgba(10, 12, 24, 0.4)', 2);
      grid(ctx, r, 96, 'rgba(255, 255, 255, 0.06)', 0.8);
      break;
    case 'terrazzo': {
      const chips = ['#CBD5E1', '#F1C9A5', '#7DA7B8', '#1B2230', accent];
      scatter(r, seed, 330, (x, y, h, i) => {
        ctx.fillStyle = rgba(chips[i % chips.length], 0.13 + h * 0.12);
        ctx.beginPath();
        ctx.ellipse(x, y, 1.5 + h * 3, 1.2 + h * 1.6, h * 6, 0, Math.PI * 2);
        ctx.fill();
      });
      grid(ctx, r, 128, 'rgba(6, 10, 18, 0.34)', 2);
      break;
    }
    case 'checker':
      tiles(r, 40, (x, y, i, j) => {
        ctx.fillStyle = (i + j) % 2 ? 'rgba(236, 240, 250, 0.13)' : 'rgba(4, 6, 14, 0.24)';
        ctx.fillRect(x, y, 40, 40);
      });
      break;
    case 'grass':
      scatter(r, seed, 5200, (x, y, h) => {
        ctx.fillStyle = h > 0.5 ? 'rgba(140, 220, 120, 0.06)' : 'rgba(0, 24, 8, 0.14)';
        ctx.beginPath();
        ctx.ellipse(x, y, 30 + h * 40, 20 + h * 18, h * 3, 0, Math.PI * 2);
        ctx.fill();
      });
      scatter(r, seed + 5, 190, (x, y, h) => {
        ctx.strokeStyle = h > 0.55 ? 'rgba(150, 226, 128, 0.3)' : 'rgba(10, 46, 20, 0.45)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(x - 2, y - 5 - h * 3);
        ctx.lineTo(x, y);
        ctx.lineTo(x + 3, y - 5);
        ctx.stroke();
      });
      scatter(r, seed + 8, 9000, (x, y, h) => {
        ctx.fillStyle = h > 0.5 ? 'rgba(253, 224, 71, 0.7)' : 'rgba(244, 200, 235, 0.7)';
        ctx.beginPath();
        ctx.arc(x, y, 2, 0, Math.PI * 2);
        ctx.fill();
      });
      break;
    case 'roof_gravel':
      scatter(r, seed, 130, (x, y, h) => {
        ctx.fillStyle = h > 0.5 ? `rgba(226, 232, 240, ${(h * 0.16).toFixed(3)})` : 'rgba(0, 0, 0, 0.2)';
        ctx.fillRect(x, y, 1.6 + h * 1.6, 1.4 + h);
      });
      // Seams between roofing sheets
      ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
      for (let y = r.y + 150; y < r.y + r.height - 20; y += 150) ctx.fillRect(r.x, y, r.width, 5);
      break;
  }
}

/** Clock-face inlay under the emergency bell. */
function drawHubMedallion(ctx: Ctx, x: number, y: number, accent: string): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = rgba(accent, 0.09);
  ctx.strokeStyle = rgba(accent, 0.45);
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, 158, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(0, 0, 146, 0, Math.PI * 2);
  ctx.stroke();
  for (let i = 0; i < 12; i++) {
    ctx.save();
    ctx.rotate((i / 12) * Math.PI * 2);
    ctx.fillStyle = i === 0 ? 'rgba(244, 63, 94, 0.7)' : rgba(accent, 0.4);
    ctx.fillRect(-3, -138, 6, i % 3 === 0 ? 22 : 12);
    ctx.restore();
  }
  ctx.strokeStyle = 'rgba(245, 158, 11, 0.38)';
  ctx.lineWidth = 2;
  ctx.setLineDash([10, 8]);
  ctx.beginPath();
  ctx.arc(0, 0, 100, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

/** Dark gradient over a rect, strongest at (x1, y1) and gone at (x2, y2). */
function shade(ctx: Ctx, rect: [number, number, number, number], x1: number, y1: number, x2: number, y2: number, a: number): void {
  const g = ctx.createLinearGradient(x1, y1, x2, y2);
  g.addColorStop(0, `rgba(2, 4, 10, ${a})`);
  g.addColorStop(1, 'rgba(2, 4, 10, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(...rect);
}

export function drawRoomFloor(ctx: Ctx, room: RoomZone, arena: ArenaBlueprint): void {
  const floor = room.floor ?? guessFloor(room);
  const accent = room.accent ?? THEME_PALETTES[arena.theme].accent;
  const mat = MATERIAL[floor];
  const { x, y, width: w, height: h } = room;

  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.fillStyle = mix(room.floorColor, mat.tint, mat.amount);
  ctx.fillRect(x, y, w, h);
  drawMaterial(ctx, room, floor, hashString(room.id), accent);

  if (room.kind === 'corridor') {
    // Guide lines along the direction of travel
    ctx.fillStyle = rgba(accent, 0.34);
    if (w >= h) {
      ctx.fillRect(x, y + 32, w, 4);
      ctx.fillRect(x, y + h - 22, w, 4);
    } else {
      ctx.fillRect(x + 20, y, 4, h);
      ctx.fillRect(x + w - 24, y, 4, h);
    }
  }
  const bell = arena.bellPos;
  if (bell && arena.theme !== 'lobby' && bell.x >= x && bell.x <= x + w && bell.y >= y && bell.y <= y + h) {
    drawHubMedallion(ctx, bell.x, bell.y, accent);
  }

  // Overhead light falloff, then occlusion along the walls
  const cx = x + w / 2;
  const cy = y + h / 2;
  const g = ctx.createRadialGradient(cx, cy, Math.min(w, h) * 0.1, cx, cy, Math.max(w, h) * 0.7);
  g.addColorStop(0, 'rgba(255, 255, 255, 0.055)');
  g.addColorStop(1, 'rgba(0, 0, 0, 0.2)');
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
  shade(ctx, [x, y, w, 40], x, y, x, y + 40, 0.5);
  shade(ctx, [x, y + h - 24, w, 24], x, y + h, x, y + h - 24, 0.32);
  shade(ctx, [x, y, 26, h], x, y, x + 26, y, 0.34);
  shade(ctx, [x + w - 26, y, 26, h], x + w, y, x + w - 26, y, 0.34);
  ctx.restore();
}
