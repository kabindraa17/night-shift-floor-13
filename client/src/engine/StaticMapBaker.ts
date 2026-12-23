import {
  computeAllDoorways,
  type ArenaBlueprint,
  type RoomZone,
  type WallSegment
} from '@ns13/shared';

function classifyRoomTheme(room: RoomZone): 'hub' | 'industrial' | 'clinic' | 'lounge' | 'office' {
  const id = room.id.toLowerCase();
  if (id.includes('hub') || id.includes('boardroom') || id.includes('atrium') || id.includes('lobby')) {
    return 'hub';
  }
  if (
    id.includes('server') ||
    id.includes('boiler') ||
    id.includes('generator') ||
    id.includes('battery') ||
    id.includes('hvac') ||
    id.includes('pump') ||
    id.includes('robotics') ||
    id.includes('drone') ||
    id.includes('cargo') ||
    id.includes('freight') ||
    id.includes('helipad')
  ) {
    return 'industrial';
  }
  if (id.includes('clinic') || id.includes('biomed') || id.includes('cryo') || id.includes('cold')) {
    return 'clinic';
  }
  if (
    id.includes('espresso') ||
    id.includes('breakroom') ||
    id.includes('lounge') ||
    id.includes('greenhouse') ||
    id.includes('exec')
  ) {
    return 'lounge';
  }
  return 'office';
}

function deterministicHash(seed: number): number {
  let x = (seed ^ 0x9e3779b9) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b) >>> 0;
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35) >>> 0;
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

function drawExteriorBackdrop(ctx: CanvasRenderingContext2D, arena: ArenaBlueprint): void {
  const isRooftop = arena.id === 'skybridge_13' || arena.id === 'penthouse14';
  const isBasement = arena.id === 'basement_b2';

  if (isRooftop) {
    // Deep midnight sky with subtle stars & distant high-rise skyscraper lights
    const grad = ctx.createLinearGradient(0, 0, 0, arena.height);
    grad.addColorStop(0, '#040814');
    grad.addColorStop(0.5, '#071124');
    grad.addColorStop(1, '#040915');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, arena.width, arena.height);

    // Distant stars & skyline window speckles
    for (let i = 0; i < 240; i++) {
      const rx = deterministicHash(i * 13 + 7) * arena.width;
      const ry = deterministicHash(i * 29 + 19) * arena.height;
      const bright = deterministicHash(i * 41 + 3);
      ctx.fillStyle =
        bright > 0.85
          ? 'rgba(186, 230, 253, 0.55)'
          : bright > 0.65
            ? 'rgba(253, 224, 71, 0.35)'
            : 'rgba(148, 163, 184, 0.28)';
      ctx.fillRect(rx, ry, bright > 0.85 ? 2.5 : 1.5, bright > 0.85 ? 2.5 : 1.5);
    }

    // Exterior structural steel skybridge truss girders
    ctx.strokeStyle = 'rgba(51, 65, 85, 0.38)';
    ctx.lineWidth = 4;
    for (let x = 0; x < arena.width; x += 140) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 70, arena.height);
      ctx.stroke();
    }
  } else if (isBasement) {
    // Subterranean concrete bedrock + steel foundation I-beams + utility pipes
    ctx.fillStyle = '#07090F';
    ctx.fillRect(0, 0, arena.width, arena.height);

    ctx.strokeStyle = 'rgba(30, 41, 59, 0.55)';
    ctx.lineWidth = 10;
    for (let x = 30; x < arena.width; x += 160) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, arena.height);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(71, 85, 105, 0.25)';
    ctx.lineWidth = 6;
    for (let y = 30; y < arena.height; y += 160) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(arena.width, y);
      ctx.stroke();
    }
  } else {
    // High-rise corporate shaft superstructure
    ctx.fillStyle = '#060A14';
    ctx.fillRect(0, 0, arena.width, arena.height);

    ctx.strokeStyle = 'rgba(30, 41, 59, 0.42)';
    ctx.lineWidth = 3;
    for (let x = 40; x < arena.width; x += 96) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, arena.height);
      ctx.stroke();
    }
    for (let y = 40; y < arena.height; y += 96) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(arena.width, y);
      ctx.stroke();
    }
  }
}

function drawCautionStripe(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number
): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.fillStyle = 'rgba(245, 158, 11, 0.22)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.65)';
  ctx.lineWidth = 6;
  for (let d = -h; d < w + h; d += 16) {
    ctx.beginPath();
    ctx.moveTo(x + d, y);
    ctx.lineTo(x + d - h, y + h);
    ctx.stroke();
  }
  ctx.restore();
}

function drawRoomFloor(ctx: CanvasRenderingContext2D, room: RoomZone, bellPos?: { x: number; y: number }): void {
  const theme = classifyRoomTheme(room);
  ctx.save();
  ctx.beginPath();
  ctx.rect(room.x, room.y, room.width, room.height);
  ctx.clip();

  // Base floor fill
  ctx.fillStyle = room.floorColor;
  ctx.fillRect(room.x, room.y, room.width, room.height);

  if (theme === 'industrial') {
    // Ribbed metallic floor panels with rivets & caution strips
    const tile = 64;
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.1)';
    ctx.lineWidth = 1.2;
    for (let x = room.x; x <= room.x + room.width; x += tile) {
      ctx.beginPath();
      ctx.moveTo(x, room.y);
      ctx.lineTo(x, room.y + room.height);
      ctx.stroke();
    }
    for (let y = room.y; y <= room.y + room.height; y += tile) {
      ctx.beginPath();
      ctx.moveTo(room.x, y);
      ctx.lineTo(room.x + room.width, y);
      ctx.stroke();
    }
    // Corner rivets in every steel panel
    ctx.fillStyle = 'rgba(148, 163, 184, 0.14)';
    for (let x = room.x + 8; x < room.x + room.width; x += tile) {
      for (let y = room.y + 8; y < room.y + room.height; y += tile) {
        ctx.fillRect(x, y, 2.5, 2.5);
        ctx.fillRect(x + tile - 18, y + tile - 18, 2.5, 2.5);
      }
    }
    // Hazard floor stripe along top & bottom edges
    drawCautionStripe(ctx, room.x + 14, room.y + room.height - 16, room.width - 28, 8);
  } else if (theme === 'clinic') {
    // Clean laboratory checkerboard tiles with cyan architectural border
    const tile = 44;
    for (let x = room.x; x < room.x + room.width; x += tile) {
      for (let y = room.y; y < room.y + room.height; y += tile) {
        const alt = ((Math.floor((x - room.x) / tile) + Math.floor((y - room.y) / tile)) & 1) === 0;
        if (alt) {
          ctx.fillStyle = 'rgba(56, 189, 248, 0.06)';
          ctx.fillRect(x, y, tile, tile);
        }
      }
    }
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.14)';
    ctx.lineWidth = 2;
    ctx.strokeRect(room.x + 22, room.y + 22, room.width - 44, room.height - 44);
  } else if (theme === 'lounge') {
    // Warm architectural wood planks with subtle plank seams
    const plankH = 26;
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.07)';
    ctx.lineWidth = 1;
    for (let row = 0, y = room.y; y < room.y + room.height; row++, y += plankH) {
      ctx.beginPath();
      ctx.moveTo(room.x, y);
      ctx.lineTo(room.x + room.width, y);
      ctx.stroke();
      const stagger = (row % 2) * 58;
      for (let x = room.x + stagger; x < room.x + room.width; x += 116) {
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x, y + plankH);
        ctx.stroke();
      }
    }
  } else if (theme === 'hub') {
    // Grand executive hub tiles + layered radial medallion around the Emergency Bell
    const tile = 56;
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
    ctx.lineWidth = 1;
    for (let x = room.x; x <= room.x + room.width; x += tile) {
      ctx.beginPath();
      ctx.moveTo(x, room.y);
      ctx.lineTo(x, room.y + room.height);
      ctx.stroke();
    }
    for (let y = room.y; y <= room.y + room.height; y += tile) {
      ctx.beginPath();
      ctx.moveTo(room.x, y);
      ctx.lineTo(room.x + room.width, y);
      ctx.stroke();
    }
    const cx =
      bellPos && bellPos.x >= room.x && bellPos.x <= room.x + room.width
        ? bellPos.x
        : room.x + room.width / 2;
    const cy =
      bellPos && bellPos.y >= room.y && bellPos.y <= room.y + room.height
        ? bellPos.y
        : room.y + room.height / 2;

    ctx.fillStyle = 'rgba(6, 182, 212, 0.08)';
    ctx.beginPath();
    ctx.arc(cx, cy, 165, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(6, 182, 212, 0.28)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, 165, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(245, 158, 11, 0.25)';
    ctx.lineWidth = 2;
    ctx.setLineDash([10, 8]);
    ctx.beginPath();
    ctx.arc(cx, cy, 102, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  } else {
    // Office terrazzo tiles with subtle speckled sheen
    const tile = 48;
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.065)';
    ctx.lineWidth = 1;
    for (let x = room.x; x <= room.x + room.width; x += tile) {
      ctx.beginPath();
      ctx.moveTo(x, room.y);
      ctx.lineTo(x, room.y + room.height);
      ctx.stroke();
    }
    for (let y = room.y; y <= room.y + room.height; y += tile) {
      ctx.beginPath();
      ctx.moveTo(room.x, y);
      ctx.lineTo(room.x + room.width, y);
      ctx.stroke();
    }
  }

  // Soft 4-sided interior wall ambient occlusion shading
  const aoSize = 26;
  const topAo = ctx.createLinearGradient(room.x, room.y, room.x, room.y + aoSize);
  topAo.addColorStop(0, 'rgba(3, 6, 14, 0.48)');
  topAo.addColorStop(1, 'rgba(3, 6, 14, 0)');
  ctx.fillStyle = topAo;
  ctx.fillRect(room.x, room.y, room.width, aoSize);

  const botAo = ctx.createLinearGradient(room.x, room.y + room.height, room.x, room.y + room.height - aoSize);
  botAo.addColorStop(0, 'rgba(3, 6, 14, 0.36)');
  botAo.addColorStop(1, 'rgba(3, 6, 14, 0)');
  ctx.fillStyle = botAo;
  ctx.fillRect(room.x, room.y + room.height - aoSize, room.width, aoSize);

  const leftAo = ctx.createLinearGradient(room.x, room.y, room.x + aoSize, room.y);
  leftAo.addColorStop(0, 'rgba(3, 6, 14, 0.34)');
  leftAo.addColorStop(1, 'rgba(3, 6, 14, 0)');
  ctx.fillStyle = leftAo;
  ctx.fillRect(room.x, room.y, aoSize, room.height);

  const rightAo = ctx.createLinearGradient(room.x + room.width, room.y, room.x + room.width - aoSize, room.y);
  rightAo.addColorStop(0, 'rgba(3, 6, 14, 0.34)');
  rightAo.addColorStop(1, 'rgba(3, 6, 14, 0)');
  ctx.fillStyle = rightAo;
  ctx.fillRect(room.x + room.width - aoSize, room.y, aoSize, room.height);

  ctx.restore();
}

/**
 * Paints cohesive transit corridor runners linking connected room waypoints through doorways
 * so rooms flow like an interconnected Skeld / Mira HQ floorplate instead of isolated boxes.
 */
function drawTransitCorridors(ctx: CanvasRenderingContext2D, arena: ArenaBlueprint): void {
  if (arena.botWaypoints.length === 0) return;

  const byId = new Map(arena.botWaypoints.map(w => [w.id, w]));
  const drawnEdges = new Set<string>();

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Pass 1: Wide recessed corridor runner path
  for (const wp of arena.botWaypoints) {
    for (const nId of wp.neighbors) {
      const key = wp.id < nId ? `${wp.id}|${nId}` : `${nId}|${wp.id}`;
      if (drawnEdges.has(key)) continue;
      drawnEdges.add(key);
      const other = byId.get(nId);
      if (!other) continue;

      ctx.strokeStyle = 'rgba(30, 41, 59, 0.42)';
      ctx.lineWidth = 68;
      ctx.beginPath();
      ctx.moveTo(wp.x, wp.y);
      ctx.lineTo(other.x, other.y);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
      ctx.lineWidth = 60;
      ctx.beginPath();
      ctx.moveTo(wp.x, wp.y);
      ctx.lineTo(other.x, other.y);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(15, 23, 42, 0.55)';
      ctx.lineWidth = 54;
      ctx.beginPath();
      ctx.moveTo(wp.x, wp.y);
      ctx.lineTo(other.x, other.y);
      ctx.stroke();
    }
  }

  // Pass 2: Subtle glowing center guidance line
  drawnEdges.clear();
  ctx.setLineDash([14, 18]);
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.16)';
  ctx.lineWidth = 2.5;
  for (const wp of arena.botWaypoints) {
    for (const nId of wp.neighbors) {
      const key = wp.id < nId ? `${wp.id}|${nId}` : `${nId}|${wp.id}`;
      if (drawnEdges.has(key)) continue;
      drawnEdges.add(key);
      const other = byId.get(nId);
      if (!other) continue;

      ctx.beginPath();
      ctx.moveTo(wp.x, wp.y);
      ctx.lineTo(other.x, other.y);
      ctx.stroke();
    }
  }
  ctx.setLineDash([]);
  ctx.restore();
}

/**
 * Draws metallic threshold plates & steel door jambs at every doorway opening across the map.
 */
function drawDoorwayFrames(ctx: CanvasRenderingContext2D, arena: ArenaBlueprint): void {
  const doors = computeAllDoorways(arena);

  for (const door of doors) {
    const isHorizontal = Math.abs(door.y1 - door.y2) <= 2;
    const x1 = Math.min(door.x1, door.x2);
    const x2 = Math.max(door.x1, door.x2);
    const y1 = Math.min(door.y1, door.y2);
    const y2 = Math.max(door.y1, door.y2);

    ctx.save();
    if (isHorizontal) {
      const y = (door.y1 + door.y2) * 0.5;
      const w = x2 - x1;
      // Grooved steel threshold plate
      ctx.fillStyle = '#1E293B';
      ctx.fillRect(x1, y - 10, w, 20);
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x1 + 2, y - 8, w - 4, 16);
      // Grooves
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.75)';
      ctx.lineWidth = 2;
      for (let gx = x1 + 14; gx < x2 - 10; gx += 12) {
        ctx.beginPath();
        ctx.moveTo(gx, y - 6);
        ctx.lineTo(gx, y + 6);
        ctx.stroke();
      }
      // Steel door jamb pillars + green unlocked LEDs
      for (const px of [x1, x2]) {
        ctx.fillStyle = '#334155';
        ctx.strokeStyle = '#060A12';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(px - 8, y - 12, 16, 24, 4);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#10B981';
        ctx.beginPath();
        ctx.arc(px, y, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      const x = (door.x1 + door.x2) * 0.5;
      const h = y2 - y1;
      ctx.fillStyle = '#1E293B';
      ctx.fillRect(x - 10, y1, 20, h);
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x - 8, y1 + 2, 16, h - 4);
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.75)';
      ctx.lineWidth = 2;
      for (let gy = y1 + 14; gy < y2 - 10; gy += 12) {
        ctx.beginPath();
        ctx.moveTo(x - 6, gy);
        ctx.lineTo(x + 6, gy);
        ctx.stroke();
      }
      for (const py of [y1, y2]) {
        ctx.fillStyle = '#334155';
        ctx.strokeStyle = '#060A12';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(x - 12, py - 8, 24, 16, 4);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#10B981';
        ctx.beginPath();
        ctx.arc(x, py, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }
}

function drawArchitecturalWalls(ctx: CanvasRenderingContext2D, walls: readonly WallSegment[]): void {
  // Pass 1: Deep cast floor shadows behind SOLID walls
  ctx.save();
  ctx.lineCap = 'round';
  for (const wall of walls) {
    if (wall.kind !== 'SOLID') continue;
    ctx.strokeStyle = 'rgba(2, 6, 23, 0.65)';
    ctx.lineWidth = 22;
    ctx.beginPath();
    ctx.moveTo(wall.x1, wall.y1 + 8);
    ctx.lineTo(wall.x2, wall.y2 + 8);
    ctx.stroke();
  }
  ctx.restore();

  // Pass 2: 2.5D Extruded SOLID walls + wall-mounted panel details + GLASS partitions
  for (const wall of walls) {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(wall.x1, wall.y1);
    ctx.lineTo(wall.x2, wall.y2);

    if (wall.kind === 'GLASS') {
      // Floor track rail
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.lineWidth = 14;
      ctx.stroke();
      // Translucent cyan double-pane glass glow
      ctx.strokeStyle = 'rgba(14, 165, 233, 0.4)';
      ctx.lineWidth = 10;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
      ctx.lineWidth = 5;
      ctx.stroke();
      // Specular glass highlight dashes
      ctx.strokeStyle = 'rgba(224, 242, 254, 0.82)';
      ctx.lineWidth = 2;
      ctx.setLineDash([16, 12]);
      ctx.stroke();
      ctx.setLineDash([]);

      // Brushed aluminum stanchions at endpoints
      ctx.fillStyle = '#64748B';
      ctx.strokeStyle = '#060A12';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(wall.x1, wall.y1, 6.5, 0, Math.PI * 2);
      ctx.arc(wall.x2, wall.y2, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      // Heavy outer cartoon ink outline
      ctx.strokeStyle = '#050811';
      ctx.lineWidth = 22;
      ctx.stroke();
      // Vertical extruded steel-slate body
      ctx.strokeStyle = '#1E293B';
      ctx.lineWidth = 15;
      ctx.stroke();
      // Top bevel cap shifted slightly upward for 2.5D perspective
      ctx.beginPath();
      ctx.moveTo(wall.x1, wall.y1 - 3);
      ctx.lineTo(wall.x2, wall.y2 - 3);
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 7;
      ctx.stroke();
      // Crisp specular top rim
      ctx.beginPath();
      ctx.moveTo(wall.x1, wall.y1 - 5);
      ctx.lineTo(wall.x2, wall.y2 - 5);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Embedded subtle wall accent strip lights on long solid walls
      const len = Math.hypot(wall.x2 - wall.x1, wall.y2 - wall.y1);
      if (len >= 180) {
        const count = Math.floor(len / 220);
        const dx = (wall.x2 - wall.x1) / len;
        const dy = (wall.y2 - wall.y1) / len;
        for (let i = 1; i <= count; i++) {
          const t = (i / (count + 1)) * len;
          const mx = wall.x1 + dx * t;
          const my = wall.y1 + dy * t;
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(mx - dx * 16, my - dy * 16 - 3);
          ctx.lineTo(mx + dx * 16, my + dy * 16 - 3);
          ctx.stroke();
        }
      }
    }
    ctx.restore();
  }
}

/**
 * Pre-bakes the entire static 2.5D map architecture (exterior backdrop, multi-layered floors,
 * connecting transit corridors, doorway thresholds/frames, and 2.5D extruded walls) once per arena
 * into an offscreen canvas so rendering runs at locked 60fps.
 */
export class StaticMapBaker {
  private cachedArenaId: string | null = null;
  private canvas: HTMLCanvasElement | null = null;

  getBakedCanvas(arena: ArenaBlueprint): HTMLCanvasElement {
    if (this.cachedArenaId === arena.id && this.canvas) {
      return this.canvas;
    }

    const canvas = document.createElement('canvas');
    canvas.width = arena.width;
    canvas.height = arena.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Failed to create offscreen static map canvas');
    }

    drawExteriorBackdrop(ctx, arena);

    for (const room of arena.rooms) {
      drawRoomFloor(ctx, room, arena.bellPos);
    }

    drawTransitCorridors(ctx, arena);
    drawDoorwayFrames(ctx, arena);
    drawArchitecturalWalls(ctx, arena.walls);

    this.cachedArenaId = arena.id;
    this.canvas = canvas;
    return canvas;
  }
}
