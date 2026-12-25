import type { MapProp } from '@ns13/shared';
import { INK, hash, hashString, rgba } from './palette';

type Ctx = CanvasRenderingContext2D;
type PropArt = (ctx: Ctx, p: MapProp, timeSec: number) => void;

export type FurniturePropKind =
  | 'sofa'
  | 'bed'
  | 'bookshelf'
  | 'pipe_run'
  | 'boiler'
  | 'forklift'
  | 'pallet'
  | 'printer'
  | 'whiteboard'
  | 'water_cooler'
  | 'kitchen_counter'
  | 'telescope'
  | 'generator'
  | 'barrel'
  | 'planter'
  | 'fountain'
  | 'hologram_table'
  | 'ac_unit';

const TAU = Math.PI * 2;

function rr(ctx: Ctx, x: number, y: number, w: number, h: number, r: number, fill: string, lw = 0): void {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, Math.max(0, Math.min(r, w / 2, h / 2)));
  ctx.fill();
  if (lw > 0) {
    ctx.strokeStyle = INK;
    ctx.lineWidth = lw;
    ctx.stroke();
  }
}

function disc(ctx: Ctx, x: number, y: number, rx: number, ry: number, fill: string, lw = 0): void {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
  ctx.fill();
  if (lw > 0) {
    ctx.strokeStyle = INK;
    ctx.lineWidth = lw;
    ctx.stroke();
  }
}

function glow(ctx: Ctx, x: number, y: number, r: number, color: string, alpha: number): void {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, rgba(color, alpha));
  g.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

/** An outlined block: a lit top surface with a darker front face below it. Returns the top's height. */
function block(ctx: Ctx, p: MapProp, top: string, face: string, r = 6): number {
  const faceH = Math.min(18, p.height * 0.28);
  const topH = p.height - faceH;
  rr(ctx, p.x, p.y, p.width, p.height, r, face, 3);
  rr(ctx, p.x + 1.5, p.y + 1.5, p.width - 3, topH, r - 1, top);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.fillRect(p.x + r, p.y + 2.5, p.width - r * 2, 2);
  ctx.fillStyle = 'rgba(5, 8, 16, 0.45)';
  ctx.fillRect(p.x + 1.5, p.y + topH, p.width - 3, 2);
  return topH;
}

function drawFan(ctx: Ctx, x: number, y: number, r: number, angle: number): void {
  disc(ctx, x, y, r, r, '#0A0F1A', 2.5);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = '#7C8CA3';
  for (let i = 0; i < 4; i++) {
    ctx.rotate(TAU / 4);
    ctx.beginPath();
    ctx.ellipse(r * 0.46, 0, r * 0.4, r * 0.17, 0.35, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
  ctx.strokeStyle = 'rgba(203, 213, 225, 0.35)';
  ctx.lineWidth = 1.2;
  for (const k of [0.45, 0.75]) {
    ctx.beginPath();
    ctx.arc(x, y, r * k, 0, TAU);
    ctx.stroke();
  }
  disc(ctx, x, y, r * 0.18, r * 0.18, '#CBD5E1');
}

function drawLeaf(ctx: Ctx, x: number, y: number, angle: number, len: number, color: string): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(len * 0.5, -len * 0.34, len, 0);
  ctx.quadraticCurveTo(len * 0.5, len * 0.34, 0, 0);
  ctx.fill();
  ctx.restore();
}

const sofa: PropArt = (ctx, p) => {
  const { x, y, width: w, height: h } = p;
  const horizontal = w >= h;
  rr(ctx, x, y, w, h, 11, '#8C3B4A', 3);
  // Backrest runs along the top edge, or the left edge when the sofa is turned
  const back = Math.min(16, (horizontal ? h : w) * 0.32);
  rr(ctx, x + 2, y + 2, horizontal ? w - 4 : back, horizontal ? back : h - 4, 8, '#B04F60');
  const arm = Math.min(13, (horizontal ? w : h) * 0.14);
  const long = (horizontal ? w : h) - arm * 2;
  const seats = Math.max(1, Math.round(long / 46));
  for (let i = 0; i < seats; i++) {
    const a = arm + (long * i) / seats + 1.5;
    const len = long / seats - 3;
    if (horizontal) rr(ctx, x + a, y + back + 3, len, h - back - 8, 6, '#C9687A');
    else rr(ctx, x + back + 3, y + a, w - back - 8, len, 6, '#C9687A');
  }
  if (horizontal) {
    rr(ctx, x + 2, y + 5, arm - 2, h - 8, 6, '#A04556');
    rr(ctx, x + w - arm, y + 5, arm - 2, h - 8, 6, '#A04556');
  } else {
    rr(ctx, x + 5, y + 2, w - 8, arm - 2, 6, '#A04556');
    rr(ctx, x + 5, y + h - arm, w - 8, arm - 2, 6, '#A04556');
  }
  ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.fillRect(x + 8, y + 4, Math.max(0, horizontal ? w - 16 : back - 8), 2);
};

const bed: PropArt = (ctx, p) => {
  // Drawn head-up, then turned for beds that lie sideways
  const sideways = p.width > p.height;
  const w = sideways ? p.height : p.width;
  const h = sideways ? p.width : p.height;
  ctx.translate(p.x, p.y);
  if (sideways) {
    ctx.translate(0, p.height);
    ctx.rotate(-Math.PI / 2);
  }
  rr(ctx, 0, 0, w, h, 7, '#DCE5EE', 3);
  rr(ctx, 1.5, 1.5, w - 3, 8, 4, '#64748B');
  rr(ctx, w * 0.16, 13, w * 0.68, h * 0.17, 6, '#FFFFFF', 1.5);
  const fold = h * 0.38;
  rr(ctx, 2, fold, w - 4, h - fold - 2, 6, '#3E9CA8');
  rr(ctx, 2, fold, w - 4, 9, 3, '#A7E0E6');
  ctx.fillStyle = 'rgba(8, 40, 52, 0.25)';
  ctx.fillRect(w * 0.3, fold + 16, 3, Math.max(0, h - fold - 26));
  ctx.fillRect(w * 0.64, fold + 22, 3, Math.max(0, h - fold - 34));
};

const BOOK_COLORS = ['#B4534B', '#3F7C9C', '#C99A3C', '#5C8A58', '#7D62A8', '#C7CEDA'];

const bookshelf: PropArt = (ctx, p) => {
  const { x, y, width: w, height: h } = p;
  const seed = hashString(p.id);
  rr(ctx, x, y, w, h, 4, '#5B3A22', 3);
  ctx.fillStyle = '#8A5D38';
  ctx.fillRect(x + 1.5, y + 1.5, w - 3, 7);
  const rows = Math.max(1, Math.round((h - 12) / 24));
  const rowH = (h - 14) / rows;
  for (let r = 0; r < rows; r++) {
    const ry = y + 11 + r * rowH;
    ctx.fillStyle = '#22140B';
    ctx.fillRect(x + 5, ry, w - 10, rowH - 3);
    let bx = x + 7;
    for (let i = 0; bx < x + w - 11; i++) {
      const s = seed + r * 97 + i * 7;
      const bw = Math.min(4 + hash(s) * 4, x + w - 7 - bx);
      const bh = (rowH - 6) * (0.68 + hash(s + 1) * 0.32);
      if (hash(s + 2) > 0.12) {
        ctx.fillStyle = BOOK_COLORS[Math.floor(hash(s + 3) * BOOK_COLORS.length)];
        ctx.fillRect(bx, ry + rowH - 4 - bh, bw, bh);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
        ctx.fillRect(bx + 1, ry + rowH - 2 - bh, 1, bh - 4);
      }
      bx += bw + 1;
    }
  }
};

const pipeRun: PropArt = (ctx, p) => {
  const horizontal = p.width >= p.height;
  const len = horizontal ? p.width : p.height;
  const thick = horizontal ? p.height : p.width;
  ctx.translate(p.x, p.y);
  if (!horizontal) {
    ctx.translate(p.width, 0);
    ctx.rotate(Math.PI / 2);
  }
  const n = thick >= 30 ? 2 : 1;
  const gap = thick / n;
  const d = Math.min(14, gap * 0.66);
  const colors = ['#A85D34', '#4F7A6E'];
  for (let i = 0; i < n; i++) {
    const cy = gap * (i + 0.5);
    ctx.fillStyle = 'rgba(2, 6, 18, 0.45)';
    ctx.fillRect(2, cy - d / 2 + 5, len - 2, d);
    rr(ctx, 0, cy - d / 2, len, d, 3, colors[i], 2.5);
    ctx.fillStyle = 'rgba(255, 236, 214, 0.34)';
    ctx.fillRect(3, cy - d * 0.3, len - 6, d * 0.2);
    for (let t = 16 + i * 24; t < len - 12; t += 72) rr(ctx, t, cy - d / 2 - 3, 9, d + 6, 2, '#8C96A5', 2);
  }
  if (len > 90) {
    // Valve wheel
    ctx.beginPath();
    ctx.arc(len * 0.5, gap * 0.5, 9, 0, TAU);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.moveTo(len * 0.5 - 9, gap * 0.5);
    ctx.lineTo(len * 0.5 + 9, gap * 0.5);
    ctx.moveTo(len * 0.5, gap * 0.5 - 9);
    ctx.lineTo(len * 0.5, gap * 0.5 + 9);
    ctx.strokeStyle = '#E04848';
    ctx.lineWidth = 3;
    ctx.stroke();
  }
};

const boiler: PropArt = (ctx, p, t) => {
  const { x, y, width: w, height: h } = p;
  const cx = x + w / 2;
  const capH = Math.min(h * 0.16, w * 0.22);
  rr(ctx, x, y + capH, w, h - capH, 10, '#7E3F2B', 3);
  const g = ctx.createLinearGradient(x, 0, x + w, 0);
  g.addColorStop(0, 'rgba(20, 6, 2, 0.5)');
  g.addColorStop(0.35, 'rgba(255, 190, 140, 0.28)');
  g.addColorStop(1, 'rgba(20, 6, 2, 0.6)');
  ctx.fillStyle = g;
  ctx.fillRect(x + 1.5, y + capH + 3, w - 3, h - capH - 8);
  disc(ctx, cx, y + capH, w / 2, capH, '#A65A3C', 3);
  disc(ctx, cx, y + capH, w * 0.16, capH * 0.45, '#2A1510', 2);
  ctx.fillStyle = '#3B1D14';
  for (const k of [0.36, 0.92]) ctx.fillRect(x + 1.5, y + h * k, w - 3, 5);
  ctx.fillStyle = '#D9A184';
  for (let bx = x + 9; bx < x + w - 6; bx += 14) ctx.fillRect(bx, y + h * 0.36 + 1.2, 2.5, 2.5);
  // Firebox window
  const fw = w * 0.52;
  const fh = h * 0.26;
  const fy = y + h * 0.54;
  const flick = 0.72 + Math.sin(t * 9) * 0.1 + Math.sin(t * 23 + 1) * 0.08;
  rr(ctx, cx - fw / 2 - 4, fy - 4, fw + 8, fh + 8, 7, '#2A1510', 2);
  rr(ctx, cx - fw / 2, fy, fw, fh, 4, rgba('#F97316', flick));
  ctx.fillStyle = '#FDE68A';
  for (let i = 0; i < 3; i++) {
    const fx = cx + (i - 1) * fw * 0.27;
    const fl = fh * (0.55 + 0.25 * Math.sin(t * 11 + i * 2.1));
    ctx.beginPath();
    ctx.moveTo(fx - fw * 0.11, fy + fh);
    ctx.quadraticCurveTo(fx, fy + fh - fl * 1.5, fx + fw * 0.11, fy + fh);
    ctx.fill();
  }
  glow(ctx, cx, fy + fh * 0.6, w * 0.85, '#FB923C', 0.2 * flick);
};

const forklift: PropArt = (ctx, p) => {
  // Drawn facing right, then turned to run along the longer side
  const horizontal = p.width >= p.height;
  const w = horizontal ? p.width : p.height;
  const h = horizontal ? p.height : p.width;
  ctx.translate(p.x, p.y);
  if (!horizontal) {
    ctx.translate(p.width, 0);
    ctx.rotate(Math.PI / 2);
  }
  const body = w * 0.66;
  for (const fy of [h * 0.26, h * 0.64]) rr(ctx, body, fy, w - body, h * 0.12, 2, '#9AA7B8', 2);
  for (const [tx, ty] of [[w * 0.06, -2], [w * 0.44, -2], [w * 0.06, h - 9], [w * 0.44, h - 9]]) {
    rr(ctx, tx, ty, w * 0.17, 11, 4, '#1A1F2B', 2);
  }
  rr(ctx, 0, 4, body, h - 8, 8, '#EDB022', 3);
  rr(ctx, 3, 8, w * 0.13, h - 16, 4, '#2B3140');
  rr(ctx, w * 0.2, h * 0.2, w * 0.28, h * 0.6, 5, 'rgba(18, 24, 36, 0.88)', 2);
  rr(ctx, w * 0.23, h * 0.32, w * 0.12, h * 0.36, 4, '#565F70');
  ctx.strokeStyle = '#D5DCE6';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(w * 0.41, h * 0.5, h * 0.11, 0, TAU);
  ctx.stroke();
  rr(ctx, body - 7, 6, 8, h - 12, 2, '#3A4356', 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.fillRect(w * 0.18, 7, body - w * 0.24, 2.5);
  for (const ly of [h * 0.2, h * 0.8]) disc(ctx, body - 11, ly, 2.8, 2.8, '#FEF3C7');
};

const pallet: PropArt = (ctx, p) => {
  const { x, y, width: w, height: h } = p;
  const seed = hashString(p.id);
  rr(ctx, x, y, w, h, 3, '#4A3018', 3);
  const slats = Math.max(3, Math.round(h / 13));
  for (let i = 0; i < slats; i++) {
    ctx.fillStyle = i % 2 ? '#A87843' : '#B98850';
    ctx.fillRect(x + 2, y + 2 + ((h - 4) * i) / slats, w - 4, (h - 4) / slats - 2.5);
  }
  // Low pallets stay bare so other props can be stacked on them
  if (!p.tall || w < 44 || h < 36) return;
  const cols = Math.max(1, Math.floor((w - 12) / 34));
  const bw = (w - 14) / cols;
  for (let i = 0; i < cols; i++) {
    const lift = hash(seed + i) > 0.5 ? 5 : 0;
    const bx = x + 7 + bw * i;
    rr(ctx, bx, y + 5 - lift, bw - 2, h - 12 + lift, 3, '#8E6840', 2.2);
    ctx.fillStyle = '#C89A63';
    ctx.fillRect(bx + 1.5, y + 6.5 - lift, bw - 5, (h - 14) * 0.62);
    ctx.fillStyle = '#E3C697';
    ctx.fillRect(bx + bw / 2 - 4, y + 6.5 - lift, 6, h - 16 + lift);
  }
};

const printer: PropArt = (ctx, p, t) => {
  const { x, y, width: w, height: h } = p;
  const topH = block(ctx, p, '#D5DCE5', '#7E8A9B', 7);
  rr(ctx, x + w * 0.12, y + topH * 0.14, w * 0.5, topH * 0.4, 3, '#33404F', 1.5);
  rr(ctx, x + w * 0.7, y + topH * 0.14, w * 0.2, topH * 0.3, 2, '#0E7490', 1.5);
  // The scan lamp sweeps under the lid; a page creeps out of the tray
  const sweep = (Math.sin(t * 1.6) + 1) / 2;
  ctx.fillStyle = 'rgba(134, 239, 172, 0.8)';
  ctx.fillRect(x + w * 0.14 + sweep * w * 0.44, y + topH * 0.18, 3, topH * 0.32);
  ctx.fillStyle = '#1C2531';
  ctx.fillRect(x + w * 0.14, y + topH * 0.68, w * 0.72, 4);
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(x + w * 0.24, y + topH * 0.68 + 2, w * 0.52, ((t * 0.22) % 1) * h * 0.26);
  ctx.fillStyle = Math.sin(t * 5) > 0 ? '#4ADE80' : '#166534';
  ctx.fillRect(x + w * 0.72, y + topH * 0.52, 5, 3);
};

const whiteboard: PropArt = (ctx, p) => {
  const { x, y, width: w, height: h } = p;
  const horizontal = w >= h;
  const faceH = h - 6;
  for (const lx of [x + 6, x + w - 10]) rr(ctx, lx, y + h - 10, 4, 11, 1, '#4B5563', 1.5);
  rr(ctx, x, y, w, faceH, 4, '#98A3B3', 3);
  rr(ctx, x + 4, y + 4, w - 8, Math.max(2, faceH - 9), 2, '#F1F5F9');
  ctx.save();
  ctx.beginPath();
  ctx.rect(x + 5, y + 5, w - 10, Math.max(1, faceH - 11));
  ctx.clip();
  ctx.lineWidth = 1.8;
  ctx.lineCap = 'round';
  const ih = faceH - 12;
  ctx.strokeStyle = '#2563EB';
  ctx.beginPath();
  for (let i = 0; i < 3; i++) {
    const ly = y + 9 + i * Math.max(5, ih * 0.27);
    ctx.moveTo(x + 9, ly);
    ctx.lineTo(x + w * (horizontal ? 0.42 - i * 0.07 : 0.78 - i * 0.14), ly);
  }
  ctx.stroke();
  if (horizontal) {
    ctx.strokeStyle = '#DC2626';
    ctx.beginPath();
    ctx.moveTo(x + w * 0.54, y + ih);
    ctx.lineTo(x + w * 0.65, y + ih * 0.6);
    ctx.lineTo(x + w * 0.75, y + ih * 0.8);
    ctx.lineTo(x + w * 0.91, y + ih * 0.3);
    ctx.stroke();
  }
  ctx.restore();
  rr(ctx, x + w * 0.3, y + faceH - 5, w * 0.4, 5, 2, '#5B6777', 1.2);
};

const waterCooler: PropArt = (ctx, p, t) => {
  const { x, y, width: w, height: h } = p;
  const cx = x + w / 2;
  const split = h * 0.52;
  rr(ctx, x + w * 0.08, y + split, w * 0.84, h - split, 5, '#D9E1EA', 3);
  ctx.fillStyle = '#8795A8';
  ctx.fillRect(x + w * 0.2, y + split + (h - split) * 0.7, w * 0.6, 3);
  ctx.fillStyle = '#38BDF8';
  ctx.fillRect(cx - w * 0.2, y + split + 6, 4.5, 5);
  ctx.fillStyle = '#F43F5E';
  ctx.fillRect(cx + w * 0.1, y + split + 6, 4.5, 5);
  rr(ctx, x + w * 0.14, y, w * 0.72, split + 3, w * 0.22, '#3B9BD0', 3);
  rr(ctx, x + w * 0.21, y + split * 0.26, w * 0.58, split * 0.64, w * 0.14, 'rgba(165, 225, 255, 0.6)');
  ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
  ctx.fillRect(x + w * 0.27, y + split * 0.22, 2.5, split * 0.5);
  for (let i = 0; i < 3; i++) {
    const k = (t * 0.45 + i * 0.37) % 1;
    ctx.beginPath();
    ctx.arc(cx + Math.sin(i * 4 + t) * w * 0.12, y + split * (0.84 - k * 0.52), 1.6 + i * 0.4, 0, TAU);
    ctx.fill();
  }
};

const kitchenCounter: PropArt = (ctx, p, t) => {
  const { x, y, width: w, height: h } = p;
  const topH = block(ctx, p, '#C4B8A5', '#5B4635', 6);
  const horizontal = w >= h;
  const long = horizontal ? w : topH;
  const cross = horizontal ? topH : w;
  // Maps a position along the counter to world space
  const at = (a: number, c: number): [number, number] => (horizontal ? [x + a, y + c] : [x + c, y + a]);
  if (horizontal) {
    ctx.fillStyle = 'rgba(10, 6, 2, 0.5)';
    for (let dx = 46; dx < w - 10; dx += 46) ctx.fillRect(x + dx, y + topH + 3, 2, h - topH - 6);
  }
  const s = Math.min(cross * 0.62, 32);
  const [sx, sy] = at(Math.max(s * 0.8, long * 0.2), cross / 2);
  rr(ctx, sx - s * 0.6, sy - s / 2, s * 1.2, s, 5, '#8E9BAB', 2);
  rr(ctx, sx - s * 0.46, sy - s * 0.36, s * 0.92, s * 0.72, 4, '#46525F');
  ctx.fillStyle = '#DCE4EC';
  ctx.fillRect(sx - 1.5, sy - s * 0.55, 3, s * 0.45);
  if (long > 90) {
    // Coffee machine with a pilot light and steam
    const [mx, my] = at(long * 0.55, cross / 2);
    rr(ctx, mx - s * 0.5, my - s * 0.55, s, s * 1.05, 4, '#27303F', 2.2);
    rr(ctx, mx - s * 0.3, my, s * 0.6, s * 0.34, 2, '#0B0F19');
    disc(ctx, mx + s * 0.3, my - s * 0.32, 2, 2, Math.sin(t * 3) > -0.4 ? '#FB923C' : '#7C2D12');
    ctx.strokeStyle = 'rgba(241, 245, 249, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i <= 8; i++) {
      const px = mx + Math.sin(i * 0.8 + t * 3) * 2.5;
      if (i === 0) ctx.moveTo(px, my - s * 0.55);
      else ctx.lineTo(px, my - s * 0.55 - i * 2);
    }
    ctx.stroke();
  }
  if (long > 140) {
    for (const [i, c] of ['#E05252', '#F1F5F9', '#4F9D8B'].entries()) {
      const [cx, cy] = at(long * 0.78 + i * 13, cross * (i === 1 ? 0.36 : 0.6));
      disc(ctx, cx, cy, 5.5, 5.5, c, 1.8);
      disc(ctx, cx, cy, 3, 3, '#3A2417');
    }
  }
};

const telescope: PropArt = (ctx, p) => {
  const { x, y, width: w, height: h } = p;
  const s = Math.min(w, h);
  const cx = x + w / 2;
  const cy = y + h * 0.5;
  ctx.lineCap = 'round';
  for (const [c, lw] of [[INK, 7], ['#8A5D38', 3.5]] as const) {
    ctx.strokeStyle = c;
    ctx.lineWidth = lw;
    ctx.beginPath();
    for (const dx of [-0.34, 0, 0.34]) {
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + s * dx, y + h - 3 - Math.abs(dx) * 6);
    }
    ctx.stroke();
  }
  ctx.translate(cx, cy);
  ctx.rotate(-0.62);
  rr(ctx, -s * 0.44, -s * 0.08, s * 0.28, s * 0.16, 3, '#CBA24A', 2.5);
  rr(ctx, -s * 0.22, -s * 0.12, s * 0.5, s * 0.24, 4, '#E6EBF2', 2.5);
  rr(ctx, s * 0.22, -s * 0.16, s * 0.26, s * 0.32, 4, '#CBA24A', 2.5);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
  ctx.fillRect(-s * 0.18, -s * 0.08, s * 0.38, 2.5);
  disc(ctx, s * 0.47, 0, s * 0.045, s * 0.13, '#7DD3FC', 1.5);
};

const generator: PropArt = (ctx, p, t) => {
  // A slight idle shudder
  ctx.translate(Math.sin(t * 38) * 0.45, 0);
  const { x, y, width: w } = p;
  const topH = block(ctx, p, '#5C7A54', '#2F4030', 7);
  const r = Math.min(topH * 0.36, w * 0.24);
  drawFan(ctx, x + r + 9, y + topH / 2, r, t * 9);
  const px = x + r * 2 + 18;
  const pw = x + w - 9 - px;
  if (pw > 12) {
    ctx.fillStyle = '#26341F';
    for (let gy = y + topH * 0.52; gy < y + topH - 6; gy += 6) ctx.fillRect(px, gy, pw, 3);
    rr(ctx, px, y + topH * 0.14, pw, topH * 0.28, 3, '#16201A', 1.5);
    for (let i = 0; i < 4; i++) {
      const bh = topH * 0.2 * (0.65 + 0.35 * Math.sin(t * 4 + i * 1.4));
      ctx.fillStyle = i === 3 ? '#F59E0B' : '#4ADE80';
      ctx.fillRect(px + 4 + (i * (pw - 8)) / 4, y + topH * 0.38 - bh, (pw - 8) / 4 - 2, bh);
    }
  }
  // High-voltage bolt on the front face
  const bx = x + w / 2;
  const by = y + topH + 3;
  ctx.fillStyle = '#FACC15';
  ctx.beginPath();
  ctx.moveTo(bx + 2, by);
  ctx.lineTo(bx - 5, by + 7);
  ctx.lineTo(bx, by + 7);
  ctx.lineTo(bx - 2, by + 13);
  ctx.lineTo(bx + 5, by + 5);
  ctx.lineTo(bx, by + 5);
  ctx.fill();
};

const DRUM_COLORS = [['#3478A8', '#1F4B6C'], ['#C4572F', '#7A3219'], ['#5F9150', '#385A30']];

const barrel: PropArt = (ctx, p) => {
  const { x, y, width: w, height: h } = p;
  // One drum per roughly square cell, so a wide prop becomes a cluster
  const size = Math.min(w, h, 46);
  const cols = Math.max(1, Math.floor(w / size));
  const rows = Math.max(1, Math.floor(h / size));
  const cw = w / cols;
  const ch = h / rows;
  const seed = hashString(p.id);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const [top, side] = DRUM_COLORS[Math.floor(hash(seed + r * 5 + c) * DRUM_COLORS.length)];
      const bx = x + cw * (c + 0.5);
      const rad = Math.min(cw, ch) / 2 - 1;
      const by = y + ch * r + rad * 0.72 + 1;
      const drop = ch - rad * 1.44 - 2;
      disc(ctx, bx, by + drop, rad, rad * 0.72, side, 3);
      ctx.fillStyle = side;
      ctx.fillRect(bx - rad, by, rad * 2, drop);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
      ctx.fillRect(bx - rad * 0.7, by, rad * 0.22, drop + rad * 0.4);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(bx - rad, by);
      ctx.lineTo(bx - rad, by + drop);
      ctx.moveTo(bx + rad, by);
      ctx.lineTo(bx + rad, by + drop);
      ctx.stroke();
      disc(ctx, bx, by, rad, rad * 0.72, top, 3);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.32)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(bx, by, rad * 0.76, rad * 0.52, 0, 0, TAU);
      ctx.stroke();
      disc(ctx, bx + rad * 0.32, by - rad * 0.1, rad * 0.15, rad * 0.12, '#10151F');
    }
  }
};

const planter: PropArt = (ctx, p, t) => {
  const { x, y, width: w, height: h } = p;
  const seed = hashString(p.id);
  const topH = block(ctx, p, '#8D96A3', '#4C5664', 6);
  rr(ctx, x + 5, y + 5, w - 10, topH - 9, 4, '#33241A');
  const n = Math.min(14, Math.max(3, Math.round(((w - 10) * (topH - 8)) / 260)));
  const horizontal = w >= h;
  for (let i = 0; i < n; i++) {
    const along = (i + 0.5) / n;
    const px = horizontal ? x + 9 + along * (w - 18) : x + w * (0.3 + hash(seed + i) * 0.4);
    const py = horizontal ? y + topH * (0.35 + hash(seed + i) * 0.35) : y + 9 + along * (topH - 16);
    const sway = Math.sin(t * 1.4 + i * 1.7) * 0.07;
    const len = 12 + hash(seed + i * 3) * 6;
    for (let l = 0; l < 6; l++) {
      drawLeaf(ctx, px, py, (l / 6) * TAU + hash(seed + i + l) + sway, len, l % 2 ? '#2F8F57' : '#57C07A');
    }
    if (hash(seed + i * 9) > 0.6) disc(ctx, px, py, 3.2, 3.2, '#F9A8D4', 1);
  }
};

const fountain: PropArt = (ctx, p, t) => {
  const { x, y, width: w, height: h } = p;
  const cx = x + w / 2;
  const cy = y + h / 2;
  const rx = w / 2;
  const ry = h / 2;
  disc(ctx, cx, cy + 5, rx, ry - 5, '#4F5B6D', 3);
  disc(ctx, cx, cy - 2, rx, ry - 5, '#A9B5C4', 3);
  disc(ctx, cx, cy - 1, rx * 0.84, (ry - 5) * 0.82, '#1F7FA8', 2);
  ctx.lineWidth = 2.4;
  for (let i = 0; i < 3; i++) {
    const k = (t * 0.4 + i / 3) % 1;
    ctx.strokeStyle = `rgba(190, 238, 255, ${(0.55 * (1 - k)).toFixed(2)})`;
    ctx.beginPath();
    ctx.ellipse(cx, cy - 1, rx * (0.25 + k * 0.55), (ry - 5) * (0.25 + k * 0.53), 0, 0, TAU);
    ctx.stroke();
  }
  const tier = Math.min(rx, ry) * 0.34;
  disc(ctx, cx, cy - 2, tier, tier * 0.7, '#7F8DA0', 2.5);
  disc(ctx, cx, cy - 7, tier * 0.8, tier * 0.54, '#5CC6EC', 2);
  // Eight arcing jets
  const reach = Math.min(rx, ry) * 0.6;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    for (let d = 0; d < 4; d++) {
      const k = (t * 0.9 + d / 4 + i * 0.09) % 1;
      ctx.fillStyle = `rgba(224, 247, 255, ${(0.95 - k * 0.55).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(
        cx + Math.cos(a) * reach * k,
        cy - 8 + Math.sin(a) * reach * 0.8 * k - Math.sin(k * Math.PI) * reach * 0.62,
        2.4 - k * 0.9,
        0,
        TAU
      );
      ctx.fill();
    }
  }
};

const hologramTable: PropArt = (ctx, p, t) => {
  const { x, y, width: w, height: h } = p;
  const cx = x + w / 2;
  const cy = y + h / 2;
  const rx = w / 2;
  const ry = h / 2 - 5;
  disc(ctx, cx, cy + 5, rx, ry, '#151D2C', 3);
  disc(ctx, cx, cy - 3, rx, ry, '#334155', 3);
  disc(ctx, cx, cy - 3, rx * 0.76, ry * 0.76, '#083344', 2);
  glow(ctx, cx, cy - 6, Math.min(rx, ry) * 1.25, '#22D3EE', 0.36 + Math.sin(t * 2.4) * 0.06);
  // A turning wireframe of the tower, with a red floor 13
  const s = Math.min(rx, ry) * 0.42;
  const corners = [0, 1, 2, 3].map(i => {
    const a = t * 0.6 + (i / 4) * TAU;
    return { x: cx + Math.cos(a) * s, y: cy - 4 + Math.sin(a) * s * 0.5 };
  });
  const levels = 5;
  const rise = Math.min(rx, ry) * 0.27;
  ctx.lineWidth = 1.5;
  for (let l = 0; l < levels; l++) {
    ctx.strokeStyle = l === 3 ? 'rgba(251, 113, 133, 0.95)' : 'rgba(103, 232, 249, 0.75)';
    ctx.beginPath();
    for (const c of corners) ctx.lineTo(c.x, c.y - l * rise);
    ctx.closePath();
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(103, 232, 249, 0.6)';
  ctx.beginPath();
  for (const c of corners) {
    ctx.moveTo(c.x, c.y);
    ctx.lineTo(c.x, c.y - (levels - 1) * rise);
  }
  ctx.stroke();
};

const acUnit: PropArt = (ctx, p, t) => {
  const { x, y, width: w, height: h } = p;
  const topH = block(ctx, p, '#B6C0CC', '#6A7687', 5);
  const n = Math.max(1, Math.round(w / Math.max(40, topH)));
  const r = Math.min(topH * 0.38, (w / n) * 0.38);
  for (let i = 0; i < n; i++) drawFan(ctx, x + (w * (i + 0.5)) / n, y + topH / 2, r, t * 5 + i);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
  for (let gx = x + 6; gx < x + w - 6; gx += 6) ctx.fillRect(gx, y + topH + 4, 2.5, Math.max(0, h - topH - 8));
};

export const FURNITURE_ART: Record<FurniturePropKind, PropArt> = {
  sofa,
  bed,
  bookshelf,
  pipe_run: pipeRun,
  boiler,
  forklift,
  pallet,
  printer,
  whiteboard,
  water_cooler: waterCooler,
  kitchen_counter: kitchenCounter,
  telescope,
  generator,
  barrel,
  planter,
  fountain,
  hologram_table: hologramTable,
  ac_unit: acUnit
};
