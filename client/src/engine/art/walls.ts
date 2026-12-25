import { computeAllDoorways, type ArenaBlueprint, type RoomZone, type WallSegment } from '@ns13/shared';
import { THEME_PALETTES, rgba, type ThemePalette } from './palette';

type Ctx = CanvasRenderingContext2D;

/** How far the front face of a wall drops below its collision line. */
const FACE = 13;
/** Openings wider than this read as open plan, not as a door. */
const MAX_DOOR = 230;

function roomAt(arena: ArenaBlueprint, x: number, y: number): RoomZone | undefined {
  return arena.rooms.find(r => x >= r.x && x <= r.x + r.width && y >= r.y && y <= r.y + r.height);
}

function line(ctx: Ctx, w: WallSegment, dy: number, color: string, lw: number): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = lw;
  ctx.beginPath();
  ctx.moveTo(w.x1, w.y1 + dy);
  ctx.lineTo(w.x2, w.y2 + dy);
  ctx.stroke();
}

function sweepDown(ctx: Ctx, w: WallSegment, color: string): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(w.x1, w.y1);
  ctx.lineTo(w.x2, w.y2);
  ctx.lineTo(w.x2, w.y2 + FACE);
  ctx.lineTo(w.x1, w.y1 + FACE);
  ctx.fill();
}

/** Gives a wall a visible front face at any angle. */
function extrude(ctx: Ctx, w: WallSegment, color: string, lw: number): void {
  sweepDown(ctx, w, color);
  line(ctx, w, 0, color, lw);
  line(ctx, w, FACE, color, lw);
}

/**
 * Fills every pocket walls seal off from the walkable floor (cut corners, stairwells, columns),
 * so it reads as part of the building instead of a floor nobody can reach.
 */
function drawSealedPockets(ctx: Ctx, arena: ArenaBlueprint, pal: ThemePalette): void {
  const start = arena.spawnPoints[0];
  if (!start) return;
  const cell = 4;
  const cols = Math.ceil(arena.width / cell);
  const rows = Math.ceil(arena.height / cell);
  const OPEN = 0;
  const WALL = 1;
  const REACHED = 2;
  const state = new Uint8Array(cols * rows);
  for (const w of arena.walls) {
    const steps = Math.max(1, Math.ceil(Math.hypot(w.x2 - w.x1, w.y2 - w.y1) / 2));
    for (let i = 0; i <= steps; i++) {
      const c = Math.floor((w.x1 + ((w.x2 - w.x1) * i) / steps) / cell);
      const r = Math.floor((w.y1 + ((w.y2 - w.y1) * i) / steps) / cell);
      // Two cells wide, so the flood cannot slip through a diagonal step
      for (const k of [r * cols + c, r * cols + c - 1]) if (k >= 0 && k < state.length) state[k] = WALL;
    }
  }
  const stack = [Math.floor(start.y / cell) * cols + Math.floor(start.x / cell)];
  while (stack.length > 0) {
    const i = stack.pop() as number;
    if (i < 0 || i >= state.length || state[i] !== OPEN) continue;
    state[i] = REACHED;
    const c = i % cols;
    if (c > 0) stack.push(i - 1);
    if (c < cols - 1) stack.push(i + 1);
    stack.push(i - cols, i + cols);
  }

  ctx.save();
  ctx.beginPath();
  let found = false;
  for (const room of arena.rooms) {
    for (let r = Math.ceil(room.y / cell); (r + 1) * cell <= room.y + room.height; r++) {
      for (let c = Math.ceil(room.x / cell); (c + 1) * cell <= room.x + room.width; c++) {
        if (state[r * cols + c] !== OPEN) continue;
        // Grown to meet the walls that enclose it
        ctx.rect(c * cell - 3, r * cell - 4, cell + 10, cell + 8);
        found = true;
      }
    }
  }
  if (found) {
    ctx.clip();
    ctx.fillStyle = pal.slab;
    ctx.fillRect(0, 0, arena.width, arena.height);
    ctx.strokeStyle = rgba(pal.wallTop, 0.3);
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let x = -arena.height; x < arena.width; x += 16) {
      ctx.moveTo(x, arena.height);
      ctx.lineTo(x + arena.height, 0);
    }
    ctx.stroke();
  }
  ctx.restore();
}

function drawLightStrips(ctx: Ctx, arena: ArenaBlueprint, w: WallSegment, pal: ThemePalette): void {
  const len = Math.hypot(w.x2 - w.x1, w.y2 - w.y1);
  // Only walls facing the camera have a face to mount a lamp on.
  if (len < 150 || Math.abs(w.y2 - w.y1) > 4) return;
  const count = Math.max(1, Math.floor(len / 230));
  for (let i = 0; i < count; i++) {
    const x = w.x1 + ((w.x2 - w.x1) * (i + 0.5)) / count;
    const y = w.y1;
    const room = roomAt(arena, x, y + 12);
    if (!room) continue;
    const accent = room.accent ?? pal.accent;
    const gy = y + FACE + 7;
    const g = ctx.createRadialGradient(x, gy, 2, x, gy, 74);
    g.addColorStop(0, rgba(accent, 0.27));
    g.addColorStop(1, rgba(accent, 0));
    ctx.fillStyle = g;
    ctx.fillRect(x - 74, gy, 148, 74);
    ctx.fillStyle = '#05070D';
    ctx.fillRect(x - 24, y + 8, 48, 8);
    ctx.fillStyle = accent;
    ctx.fillRect(x - 22, y + 10, 44, 4);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
    ctx.fillRect(x - 18, y + 11, 36, 1.4);
  }
}

export function drawDoorways(ctx: Ctx, arena: ArenaBlueprint): void {
  const pal = THEME_PALETTES[arena.theme];
  for (const d of computeAllDoorways(arena)) {
    const len = Math.hypot(d.x2 - d.x1, d.y2 - d.y1);
    ctx.save();
    ctx.translate((d.x1 + d.x2) / 2, (d.y1 + d.y2) / 2);
    if (Math.abs(d.y1 - d.y2) > 2) ctx.rotate(Math.PI / 2);
    if (len > MAX_DOOR) {
      ctx.fillStyle = 'rgba(4, 7, 14, 0.4)';
      ctx.fillRect(-len / 2, -1.5, len, 3);
    } else {
      ctx.fillStyle = pal.baseboard;
      ctx.fillRect(-len / 2, -11, len, 22);
      ctx.fillStyle = pal.wallFace;
      ctx.fillRect(-len / 2, -8, len, 16);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
      ctx.fillRect(-len / 2, -8, len, 2);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
      for (let x = -len / 2 + 16; x < len / 2 - 12; x += 11) ctx.fillRect(x, -5, 2.5, 10);
      ctx.fillStyle = 'rgba(250, 204, 21, 0.45)';
      ctx.fillRect(-len / 2, -13, len, 2);
      ctx.fillRect(-len / 2, 11, len, 2);
    }
    ctx.restore();
  }
}

/** Door posts sit on top of the walls, so they are drawn after them. */
export function drawDoorPosts(ctx: Ctx, arena: ArenaBlueprint): void {
  const pal = THEME_PALETTES[arena.theme];
  for (const d of computeAllDoorways(arena)) {
    if (Math.hypot(d.x2 - d.x1, d.y2 - d.y1) > MAX_DOOR) continue;
    for (const [x, y] of [[d.x1, d.y1], [d.x2, d.y2]]) {
      ctx.fillStyle = '#04060B';
      ctx.beginPath();
      ctx.roundRect(x - 13, y - 14, 26, 34, 5);
      ctx.fill();
      ctx.fillStyle = pal.wallFace;
      ctx.fillRect(x - 10, y + 5, 20, 12);
      ctx.fillStyle = pal.wallTop;
      ctx.beginPath();
      ctx.roundRect(x - 10, y - 11, 20, 18, 3);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
      ctx.fillRect(x - 8, y - 10, 16, 2);
      ctx.fillStyle = '#10B981';
      ctx.beginPath();
      ctx.arc(x, y - 2, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawGlass(ctx: Ctx, w: WallSegment): void {
  const len = Math.hypot(w.x2 - w.x1, w.y2 - w.y1);
  line(ctx, w, FACE - 2, 'rgba(4, 10, 20, 0.6)', 9);
  sweepDown(ctx, w, 'rgba(125, 211, 252, 0.2)');
  line(ctx, w, 0, 'rgba(6, 14, 28, 0.9)', 12);
  line(ctx, w, 0, 'rgba(56, 189, 248, 0.75)', 7);
  line(ctx, w, -1.5, 'rgba(224, 242, 254, 0.9)', 2);
  const posts = Math.max(1, Math.round(len / 110));
  for (let i = 0; i <= posts; i++) {
    const x = w.x1 + ((w.x2 - w.x1) * i) / posts;
    const y = w.y1 + ((w.y2 - w.y1) * i) / posts;
    ctx.fillStyle = '#060A12';
    ctx.beginPath();
    ctx.roundRect(x - 7, y - 8, 14, 24, 4);
    ctx.fill();
    ctx.fillStyle = '#7C93AD';
    ctx.beginPath();
    ctx.roundRect(x - 4.5, y - 5.5, 9, 18, 3);
    ctx.fill();
    ctx.fillStyle = '#C7D9EA';
    ctx.fillRect(x - 3, y - 4.5, 6, 3);
  }
}

export function drawWalls(ctx: Ctx, arena: ArenaBlueprint): void {
  const pal = THEME_PALETTES[arena.theme];
  const solid = arena.walls.filter(w => w.kind === 'SOLID');
  ctx.save();
  drawSealedPockets(ctx, arena, pal);
  ctx.lineCap = 'round';
  // One pass per layer across all walls, so corners and T-joints merge without seams.
  for (const w of solid) line(ctx, w, FACE + 10, 'rgba(2, 4, 12, 0.4)', 22);
  for (const w of solid) extrude(ctx, w, '#04060B', 21);
  for (const w of solid) extrude(ctx, w, pal.wallFace, 15);
  for (const w of solid) line(ctx, w, FACE + 5, pal.baseboard, 4);
  for (const w of solid) drawLightStrips(ctx, arena, w, pal);
  for (const w of solid) line(ctx, w, 0, '#04060B', 17);
  for (const w of solid) line(ctx, w, -1, pal.wallTop, 13);
  for (const w of solid) line(ctx, w, -5, rgba(pal.wallRim, 0.55), 2.2);
  for (const w of arena.walls) if (w.kind === 'GLASS') drawGlass(ctx, w);
  ctx.restore();
}
