import {
  MEETING_CONSTANTS,
  POWER_CONSTANTS,
  roleCanTakedown,
  type ArenaBlueprint,
  type CctvPrivateState,
  type DownedBody,
  type Footprint,
  type FxEvent,
  type MapProp,
  type PlayerPrivateState,
  type RoomPhase,
  type RoomZone,
  type SabotageNode,
  type SabotageState,
  type TaskNode,
  type VisionStyleOption,
  type VisualProofFx,
  type WallSegment
} from '@ns13/shared';
import type { RenderedPlayer } from './Interpolator';
import type { InteractionTarget } from './interactions';
import { LightingEngine } from './Lighting';
import { drawDownedBot, drawShiftBot } from './drawShiftBot';

export const WORLD_ZOOM = 1.26;

export interface WorldDynamicState {
  bodies: DownedBody[];
  footprints: Footprint[];
  lockdownWalls: WallSegment[];
  visualProofs: VisualProofFx[];
  sabotage: SabotageState;
}

export interface ActiveFx {
  fx: FxEvent;
  startedAtMs: number;
}

export interface RenderFrameInput {
  ctx: CanvasRenderingContext2D;
  viewWidth: number;
  viewHeight: number;
  cameraX: number;
  cameraY: number;
  timeSec: number;
  nowMs: number;
  arena: ArenaBlueprint;
  phase: RoomPhase;
  players: RenderedPlayer[];
  localPlayer: RenderedPlayer | undefined;
  privateState: PlayerPrivateState | null;
  world: WorldDynamicState;
  interaction: InteractionTarget | null;
  fxList: ActiveFx[];
  visionStyle: VisionStyleOption;
  powerOutage: boolean;
  cctvCamerasActive: boolean;
  cctvState: CctvPrivateState;
}

interface DustPuff {
  x: number;
  y: number;
  vx: number;
  vy: number;
  bornMs: number;
  size: number;
}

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
  if (id.includes('espresso') || id.includes('breakroom') || id.includes('lounge') || id.includes('greenhouse') || id.includes('exec')) {
    return 'lounge';
  }
  return 'office';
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

  // Theme-specific architectural floor finish
  if (theme === 'industrial') {
    // Ribbed steel floor tiles + subtle caution edge trim
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
    ctx.lineWidth = 1;
    for (let x = room.x; x <= room.x + room.width; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, room.y);
      ctx.lineTo(x, room.y + room.height);
      ctx.stroke();
    }
    for (let y = room.y; y <= room.y + room.height; y += 64) {
      ctx.beginPath();
      ctx.moveTo(room.x, y);
      ctx.lineTo(room.x + room.width, y);
      ctx.stroke();
    }
    // Subtle industrial bolt dots at intersections
    ctx.fillStyle = 'rgba(148, 163, 184, 0.1)';
    for (let x = room.x + 32; x < room.x + room.width; x += 64) {
      for (let y = room.y + 32; y < room.y + room.height; y += 64) {
        ctx.fillRect(x - 1, y - 1, 2, 2);
      }
    }
    // Caution corner stripe along bottom edge
    ctx.fillStyle = 'rgba(245, 158, 11, 0.12)';
    ctx.fillRect(room.x + 12, room.y + room.height - 14, room.width - 24, 5);
  } else if (theme === 'clinic') {
    // Crisp laboratory square tiles with bright cyan sheen
    const tile = 44;
    for (let x = room.x; x < room.x + room.width; x += tile) {
      for (let y = room.y; y < room.y + room.height; y += tile) {
        const alt = ((Math.floor((x - room.x) / tile) + Math.floor((y - room.y) / tile)) & 1) === 0;
        if (alt) {
          ctx.fillStyle = 'rgba(56, 189, 248, 0.045)';
          ctx.fillRect(x, y, tile, tile);
        }
      }
    }
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.07)';
    ctx.lineWidth = 1;
    ctx.strokeRect(room.x + 18, room.y + 18, room.width - 36, room.height - 36);
  } else if (theme === 'lounge') {
    // Warm plank / carpet strip pattern
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.055)';
    ctx.lineWidth = 1;
    for (let y = room.y + 24; y < room.y + room.height; y += 28) {
      ctx.beginPath();
      ctx.moveTo(room.x, y);
      ctx.lineTo(room.x + room.width, y);
      ctx.stroke();
    }
    // Accent rug inset
    ctx.fillStyle = 'rgba(139, 92, 246, 0.07)';
    ctx.beginPath();
    ctx.roundRect(room.x + 36, room.y + 36, room.width - 72, room.height - 72, 16);
    ctx.fill();
  } else if (theme === 'hub') {
    // Executive tile grid + grand circular medallion around the Emergency Bell
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.07)';
    ctx.lineWidth = 1;
    for (let x = room.x; x <= room.x + room.width; x += 56) {
      ctx.beginPath();
      ctx.moveTo(x, room.y);
      ctx.lineTo(x, room.y + room.height);
      ctx.stroke();
    }
    for (let y = room.y; y <= room.y + room.height; y += 56) {
      ctx.beginPath();
      ctx.moveTo(room.x, y);
      ctx.lineTo(room.x + room.width, y);
      ctx.stroke();
    }
    const cx = bellPos && bellPos.x >= room.x && bellPos.x <= room.x + room.width ? bellPos.x : room.x + room.width / 2;
    const cy = bellPos && bellPos.y >= room.y && bellPos.y <= room.y + room.height ? bellPos.y : room.y + room.height / 2;
    ctx.fillStyle = 'rgba(6, 182, 212, 0.07)';
    ctx.beginPath();
    ctx.arc(cx, cy, 155, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(6, 182, 212, 0.24)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(cx, cy, 155, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.2)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([8, 8]);
    ctx.beginPath();
    ctx.arc(cx, cy, 98, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  } else {
    // Office terrazzo tiles
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.055)';
    ctx.lineWidth = 1;
    for (let x = room.x; x <= room.x + room.width; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, room.y);
      ctx.lineTo(x, room.y + room.height);
      ctx.stroke();
    }
    for (let y = room.y; y <= room.y + room.height; y += 48) {
      ctx.beginPath();
      ctx.moveTo(room.x, y);
      ctx.lineTo(room.x + room.width, y);
      ctx.stroke();
    }
  }

  // Subtle ambient occlusion inset shadow along room perimeter
  const edgeGrad = ctx.createLinearGradient(room.x, room.y, room.x, room.y + 24);
  edgeGrad.addColorStop(0, 'rgba(3, 6, 14, 0.42)');
  edgeGrad.addColorStop(1, 'rgba(3, 6, 14, 0)');
  ctx.fillStyle = edgeGrad;
  ctx.fillRect(room.x, room.y, room.width, 24);

  ctx.restore();
}

function drawTaskStation(
  ctx: CanvasRenderingContext2D,
  node: TaskNode,
  isNextForLocal: boolean,
  timeSec: number
): void {
  ctx.save();
  ctx.translate(node.x, node.y);

  // Subtle pad shadow
  ctx.fillStyle = 'rgba(2, 6, 23, 0.55)';
  ctx.beginPath();
  ctx.ellipse(0, 12, 18, 8, 0, 0, Math.PI * 2);
  ctx.fill();

  // Pulsing golden Among Us–style interaction highlight if this is the local player's next task
  if (isNextForLocal) {
    const pulse = 22 + Math.sin(timeSec * 6.5) * 4;
    ctx.fillStyle = 'rgba(250, 204, 21, 0.16)';
    ctx.strokeStyle = '#FACC15';
    ctx.lineWidth = 2.8;
    ctx.shadowColor = '#FACC15';
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.arc(0, 0, pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;
  }

  // Console chassis
  ctx.fillStyle = '#1E293B';
  ctx.strokeStyle = isNextForLocal ? '#FDE047' : '#0B0F19';
  ctx.lineWidth = isNextForLocal ? 2.5 : 2.2;
  ctx.beginPath();
  ctx.roundRect(-14, -12, 28, 22, 5);
  ctx.fill();
  ctx.stroke();

  // Task-specific mini icon screen
  const t = node.taskType;
  if (t === 'patch_wall_cables') {
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(-10, -8, 20, 14);
    ctx.strokeStyle = '#06B6D4';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-8, -4);
    ctx.lineTo(8, -4);
    ctx.stroke();
    ctx.strokeStyle = '#F59E0B';
    ctx.beginPath();
    ctx.moveTo(-8, 0);
    ctx.lineTo(8, 0);
    ctx.stroke();
    ctx.strokeStyle = '#F43F5E';
    ctx.beginPath();
    ctx.moveTo(-8, 4);
    ctx.lineTo(8, 4);
    ctx.stroke();
  } else if (t === 'clinic_scan') {
    ctx.fillStyle = '#083344';
    ctx.beginPath();
    ctx.arc(0, -1, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#22D3EE';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, -1, 5 + Math.sin(timeSec * 4) * 1.2, 0, Math.PI * 2);
    ctx.stroke();
  } else if (t === 'fuse_align' || t === 'server_ping') {
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(-10, -8, 20, 14);
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = i === 1 ? '#F59E0B' : '#10B981';
      ctx.fillRect(-7 + i * 5.5, -5, 3.5, 8);
    }
  } else {
    ctx.fillStyle = isNextForLocal ? '#FEF08A' : '#38BDF8';
    ctx.fillRect(-9, -7, 18, 9);
    ctx.fillStyle = '#475569';
    ctx.fillRect(-7, 4, 14, 3);
  }

  ctx.restore();
}

function drawSabotageStation(
  ctx: CanvasRenderingContext2D,
  node: SabotageNode,
  isActive: boolean,
  timeSec: number
): void {
  ctx.save();
  ctx.translate(node.x, node.y);

  if (isActive) {
    const pulse = 24 + Math.sin(timeSec * 10) * 6;
    ctx.fillStyle = 'rgba(244, 63, 94, 0.25)';
    ctx.strokeStyle = '#F43F5E';
    ctx.lineWidth = 3.2;
    ctx.shadowColor = '#F43F5E';
    ctx.shadowBlur = 20;
    ctx.beginPath();
    ctx.arc(0, 0, pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;
  }

  ctx.fillStyle = '#1E1B2E';
  ctx.strokeStyle = isActive ? '#FB7185' : '#0B0F19';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.roundRect(-15, -13, 30, 26, 6);
  ctx.fill();
  ctx.stroke();

  // Hazard band + status indicator
  ctx.fillStyle = node.kind === 'power' ? '#F59E0B' : '#F43F5E';
  ctx.fillRect(-11, -9, 22, 5);
  ctx.fillStyle = isActive && Math.sin(timeSec * 12) > 0 ? '#FEF08A' : '#334155';
  ctx.beginPath();
  ctx.arc(0, 4, 4.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawProp(ctx: CanvasRenderingContext2D, prop: MapProp, timeSec: number): void {
  ctx.save();

  // Ground drop shadow for every prop
  ctx.fillStyle = 'rgba(2, 6, 23, 0.45)';
  ctx.beginPath();
  ctx.roundRect(prop.x + 4, prop.y + 7, prop.width, prop.height, 9);
  ctx.fill();

  switch (prop.kind) {
    case 'bell': {
      const cx = prop.x + prop.width / 2;
      const cy = prop.y + prop.height / 2;
      // Conference pedestal base
      ctx.fillStyle = '#1E293B';
      ctx.strokeStyle = '#0B0F19';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(cx, cy, prop.width / 2 + 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Brushed metal inner ring
      ctx.strokeStyle = '#64748B';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, prop.width / 2 - 4, 0, Math.PI * 2);
      ctx.stroke();

      // Glowing red emergency dome button
      ctx.fillStyle = '#EF4444';
      ctx.shadowColor = 'rgba(239, 68, 68, 0.55)';
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(cx, cy - 2, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = '#0B0F19';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // Glass dome highlight
      ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
      ctx.beginPath();
      ctx.arc(cx - 5, cy - 7, 4.5, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'cctv_desk': {
      ctx.fillStyle = '#1E293B';
      ctx.strokeStyle = '#0B0F19';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(prop.x, prop.y, prop.width, prop.height, 8);
      ctx.fill();
      ctx.stroke();

      // Top bezel
      ctx.fillStyle = '#334155';
      ctx.fillRect(prop.x + 5, prop.y + 5, prop.width - 10, 8);

      // Glowing cyan dual monitors
      const pulse = 0.72 + 0.28 * Math.sin(timeSec * 3);
      ctx.fillStyle = `rgba(6, 182, 212, ${pulse.toFixed(2)})`;
      ctx.shadowColor = '#06B6D4';
      ctx.shadowBlur = 10;
      ctx.fillRect(prop.x + 10, prop.y + 16, 25, 19);
      ctx.fillRect(prop.x + prop.width - 35, prop.y + 16, 25, 19);
      ctx.shadowBlur = 0;

      // Keyboard deck
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(prop.x + 14, prop.y + 48, prop.width - 28, 14);
      ctx.fillStyle = '#475569';
      ctx.fillRect(prop.x + 18, prop.y + 52, prop.width - 36, 6);
      break;
    }
    case 'server_rack': {
      ctx.fillStyle = '#0F172A';
      ctx.strokeStyle = '#0B0F19';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(prop.x, prop.y, prop.width, prop.height, 6);
      ctx.fill();
      ctx.stroke();

      // Front metallic vent grille
      ctx.fillStyle = '#1E293B';
      ctx.fillRect(prop.x + 6, prop.y + 6, prop.width - 12, prop.height - 12);

      for (let i = 0; i < 4; i++) {
        const blink = Math.sin(timeSec * 5 + i * 1.7) > 0;
        ctx.fillStyle = blink ? '#10B981' : '#065F46';
        ctx.fillRect(prop.x + 11 + i * 19, prop.y + 12, 9, 5);
        ctx.fillStyle = i % 2 === 0 ? '#38BDF8' : '#0284C7';
        ctx.fillRect(prop.x + 11 + i * 19, prop.y + 22, 9, 4);
      }
      break;
    }
    case 'crate':
      ctx.fillStyle = '#45322E';
      ctx.strokeStyle = '#0B0F19';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(prop.x, prop.y, prop.width, prop.height, 6);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.45)';
      ctx.lineWidth = 2;
      ctx.strokeRect(prop.x + 7, prop.y + 7, prop.width - 14, prop.height - 14);
      ctx.beginPath();
      ctx.moveTo(prop.x + 7, prop.y + 7);
      ctx.lineTo(prop.x + prop.width - 7, prop.y + prop.height - 7);
      ctx.stroke();
      break;
    case 'plant': {
      const cx = prop.x + prop.width / 2;
      const cy = prop.y + prop.height / 2;
      ctx.fillStyle = '#475569';
      ctx.strokeStyle = '#0B0F19';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(cx, cy, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#059669';
      ctx.beginPath();
      ctx.arc(cx - 6, cy - 5, 8, 0, Math.PI * 2);
      ctx.arc(cx + 7, cy - 3, 8, 0, Math.PI * 2);
      ctx.arc(cx, cy + 6, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#34D399';
      ctx.beginPath();
      ctx.arc(cx - 2, cy - 2, 5, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'console':
      ctx.fillStyle = '#1E293B';
      ctx.strokeStyle = '#0B0F19';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(prop.x, prop.y, prop.width, prop.height, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#F59E0B';
      ctx.fillRect(prop.x + 10, prop.y + 12, prop.width - 20, 14);
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(prop.x + 10, prop.y + 34, prop.width - 20, prop.height - 46);
      ctx.fillStyle = '#22D3EE';
      ctx.fillRect(prop.x + 14, prop.y + 39, prop.width - 28, 6);
      break;
    case 'desk':
    case 'table':
    default:
      ctx.fillStyle = '#243044';
      ctx.strokeStyle = '#0B0F19';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(prop.x, prop.y, prop.width, prop.height, 9);
      ctx.fill();
      ctx.stroke();
      // Tabletop inner surface sheen
      ctx.fillStyle = 'rgba(148, 163, 184, 0.12)';
      ctx.beginPath();
      ctx.roundRect(prop.x + 7, prop.y + 7, prop.width - 14, prop.height - 14, 5);
      ctx.fill();
      // Subtle laptop/tablet prop on desks
      if (prop.kind === 'desk') {
        ctx.fillStyle = '#0F172A';
        ctx.fillRect(prop.x + 18, prop.y + 12, 26, 18);
        ctx.fillStyle = 'rgba(56, 189, 248, 0.55)';
        ctx.fillRect(prop.x + 21, prop.y + 15, 20, 11);
      }
      break;
  }
  ctx.restore();
}

function drawWalls25D(ctx: CanvasRenderingContext2D, walls: readonly WallSegment[]): void {
  // Pass 1: Floor cast shadows behind SOLID walls
  ctx.save();
  ctx.lineCap = 'round';
  for (const wall of walls) {
    if (wall.kind !== 'SOLID') continue;
    ctx.strokeStyle = 'rgba(2, 6, 23, 0.55)';
    ctx.lineWidth = 18;
    ctx.beginPath();
    ctx.moveTo(wall.x1, wall.y1 + 6);
    ctx.lineTo(wall.x2, wall.y2 + 6);
    ctx.stroke();
  }
  ctx.restore();

  // Pass 2: 2.5D extruded wall bodies & bevel caps
  for (const wall of walls) {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(wall.x1, wall.y1);
    ctx.lineTo(wall.x2, wall.y2);

    if (wall.kind === 'GLASS') {
      // Translucent architectural glass partition with metallic mullions
      ctx.strokeStyle = 'rgba(14, 165, 233, 0.35)';
      ctx.lineWidth = 11;
      ctx.stroke();

      ctx.strokeStyle = 'rgba(56, 189, 248, 0.82)';
      ctx.lineWidth = 5;
      ctx.stroke();

      ctx.strokeStyle = 'rgba(224, 242, 254, 0.78)';
      ctx.lineWidth = 2;
      ctx.setLineDash([14, 10]);
      ctx.stroke();
      ctx.setLineDash([]);

      // Stanchion posts at wall endpoints
      ctx.fillStyle = '#475569';
      ctx.strokeStyle = '#0B0F19';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(wall.x1, wall.y1, 5.5, 0, Math.PI * 2);
      ctx.arc(wall.x2, wall.y2, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      // Outer dark silhouette
      ctx.strokeStyle = '#060A12';
      ctx.lineWidth = 18;
      ctx.stroke();
      // Mid slate wall body
      ctx.strokeStyle = '#1E293B';
      ctx.lineWidth = 12;
      ctx.stroke();
      // Top bevel highlight shifted slightly upward for 2.5D depth
      ctx.beginPath();
      ctx.moveTo(wall.x1, wall.y1 - 2.5);
      ctx.lineTo(wall.x2, wall.y2 - 2.5);
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 5;
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawCompassArrow(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  tx: number,
  ty: number,
  color: string,
  orbitRadius: number,
  scale = 1
): void {
  const dx = tx - ox;
  const dy = ty - oy;
  const dist = Math.hypot(dx, dy);
  if (dist < 130) return;

  const angle = Math.atan2(dy, dx);
  const ax = ox + Math.cos(angle) * orbitRadius;
  const ay = oy + Math.sin(angle) * orbitRadius;

  ctx.save();
  ctx.translate(ax, ay);
  ctx.rotate(angle);
  ctx.scale(scale, scale);

  ctx.fillStyle = color;
  ctx.strokeStyle = '#0B0F19';
  ctx.lineWidth = 2.4;
  ctx.shadowColor = color;
  ctx.shadowBlur = 10;
  ctx.beginPath();
  ctx.moveTo(11, 0);
  ctx.lineTo(-7, -8);
  ctx.lineTo(-3, 0);
  ctx.lineTo(-7, 8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function findNearestQTarget(
  local: RenderedPlayer | undefined,
  priv: PlayerPrivateState | null,
  players: RenderedPlayer[]
): RenderedPlayer | null {
  if (!local || !local.alive || !priv || priv.inShaftId) return null;

  let maxRange = 0;
  let isAntag = false;
  if (roleCanTakedown(priv.role) && (priv.takedownCooldownSec ?? 1) <= 0) {
    maxRange = POWER_CONSTANTS.TAKEDOWN_RANGE;
    isAntag = priv.faction === 'antagonist';
  } else if (priv.role === 'night_guard' && priv.stunShotAvailable) {
    maxRange = POWER_CONSTANTS.STUN_RANGE;
  } else {
    return null;
  }

  let best: RenderedPlayer | null = null;
  let bestDist = maxRange;
  for (const other of players) {
    if (other.id === local.id || !other.alive || other.inShaft) continue;
    if (isAntag && other.allyForViewer) continue;
    const d = Math.hypot(other.x - local.x, other.y - local.y);
    if (d <= bestDist) {
      bestDist = d;
      best = other;
    }
  }
  return best;
}

/**
 * 4-Layer Canvas Renderer (Among Us–grade 2.5D polish):
 * 1) Room-themed floors, footprints, visual proofs, vents, diegetic task/sabotage consoles, low props & 2.5D walls
 * 2) Y-Sorted Entity Layer (Shift-Bots, dust puffs, downed bodies, tall props) + FX bursts
 * 3) Offscreen Raycast Darkness Mask + Volumetric Flashlight Beam (skipped for Ghosts)
 * 4) Always-Readable Emissive & HUD Overlay (room labels, blinking CCTV LEDs, orbiting task/sabotage compass arrows, prompts, meltdown siren wash)
 */
export class GameRenderer {
  private readonly lighting = new LightingEngine();
  private readonly dustPuffs: DustPuff[] = [];
  private readonly lastDustByPlayer = new Map<string, number>();

  render(input: RenderFrameInput): void {
    const {
      ctx,
      viewWidth,
      viewHeight,
      cameraX,
      cameraY,
      timeSec,
      nowMs,
      arena,
      phase,
      players,
      localPlayer,
      privateState,
      world,
      interaction,
      fxList,
      visionStyle,
      powerOutage,
      cctvCamerasActive,
      cctvState
    } = input;

    const zoom = phase === 'lobby' ? 1.12 : WORLD_ZOOM;

    // Micro screen-shake on visceral FX (takedown, stun, clang)
    let shakeX = 0;
    let shakeY = 0;
    for (const item of fxList) {
      const age = nowMs - item.startedAtMs;
      if (age >= 0 && age < 260 && (item.fx.kind === 'takedown' || item.fx.kind === 'stun' || item.fx.kind === 'clang')) {
        const amp = (1 - age / 260) * 6;
        shakeX += (Math.random() - 0.5) * 2 * amp;
        shakeY += (Math.random() - 0.5) * 2 * amp;
      }
    }

    const camX = cameraX + shakeX;
    const camY = cameraY + shakeY;

    // Spawn walking dust puffs behind moving living players
    for (const p of players) {
      if (!p.alive || p.inShaft || p.watchingCctv) continue;
      if (Math.hypot(p.vx, p.vy) > 45) {
        const last = this.lastDustByPlayer.get(p.id) ?? 0;
        if (nowMs - last > 150) {
          this.lastDustByPlayer.set(p.id, nowMs);
          this.dustPuffs.push({
            x: p.x + (Math.random() - 0.5) * 8,
            y: p.y + 14,
            vx: -p.vx * 0.06 + (Math.random() - 0.5) * 10,
            vy: -p.vy * 0.06 - 4,
            bornMs: nowMs,
            size: 3.5 + Math.random() * 2.5
          });
          if (this.dustPuffs.length > 60) this.dustPuffs.shift();
        }
      }
    }

    ctx.fillStyle = '#050810';
    ctx.fillRect(0, 0, viewWidth, viewHeight);

    const nextTaskNodeIds = new Set<string>();
    if (privateState) {
      for (const t of privateState.tasks) {
        if (!t.completed && t.nextNodeId) nextTaskNodeIds.add(t.nextNodeId);
      }
    }

    ctx.save();
    ctx.translate(viewWidth / 2, viewHeight / 2);
    ctx.scale(zoom, zoom);
    ctx.translate(-camX, -camY);

    // =========================================================================
    // LAYER 1: Room-Themed Floors, Footprints, Visual Proofs, Vents, Stations & 2.5D Walls
    // =========================================================================
    for (const room of arena.rooms) {
      drawRoomFloor(ctx, room, arena.bellPos);
    }

    // Detective color-neutral 6s footprints
    for (const fp of world.footprints) {
      const alpha = Math.max(0.05, 0.56 * (1 - fp.ageSec / POWER_CONSTANTS.FOOTPRINT_LIFETIME_SEC));
      ctx.save();
      ctx.translate(fp.x, fp.y);
      ctx.rotate(fp.angle);
      ctx.fillStyle = `rgba(148, 163, 184, ${alpha.toFixed(2)})`;
      ctx.beginPath();
      ctx.ellipse(-2, -4, 5, 2.5, 0, 0, Math.PI * 2);
      ctx.ellipse(3, 4, 5, 2.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Visual Task Proofs (under darkness mask)
    for (const vp of world.visualProofs) {
      if (vp.kind === 'fuse') {
        const rm = arena.rooms.find(r => r.id === vp.roomId);
        if (rm) {
          const glow = 0.6 + 0.35 * Math.sin(timeSec * 10);
          ctx.save();
          ctx.fillStyle = `rgba(245, 158, 11, ${glow.toFixed(2)})`;
          ctx.shadowColor = '#F59E0B';
          ctx.shadowBlur = 20;
          ctx.fillRect(rm.x + 18, rm.y + 8, rm.width - 36, 9);
          ctx.restore();
        }
      } else {
        const node = arena.taskNodes.find(n => n.id === vp.nodeId);
        if (node) {
          const pulse = 22 + Math.sin(timeSec * 8) * 6;
          ctx.save();
          ctx.strokeStyle = vp.kind === 'scan' ? '#22D3EE' : '#10B981';
          ctx.fillStyle = vp.kind === 'scan' ? 'rgba(34, 211, 238, 0.24)' : 'rgba(16, 185, 129, 0.24)';
          ctx.lineWidth = 3.2;
          ctx.shadowColor = vp.kind === 'scan' ? '#22D3EE' : '#10B981';
          ctx.shadowBlur = 18;
          ctx.beginPath();
          ctx.arc(node.x, node.y, pulse, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
      }
    }

    // Service Shaft floor grilles
    for (const shaft of arena.shafts) {
      const isOccupiedBySelf = privateState?.inShaftId === shaft.id;
      ctx.save();
      ctx.fillStyle = isOccupiedBySelf ? '#164E63' : '#0A101D';
      ctx.strokeStyle = isOccupiedBySelf ? '#22D3EE' : '#475569';
      ctx.lineWidth = isOccupiedBySelf ? 3 : 2.2;
      if (isOccupiedBySelf) {
        ctx.shadowColor = '#22D3EE';
        ctx.shadowBlur = 16;
      }
      ctx.beginPath();
      ctx.roundRect(shaft.x - 20, shaft.y - 14, 40, 28, 5);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = isOccupiedBySelf ? '#67E8F9' : '#334155';
      for (let slat = -9; slat <= 9; slat += 6) {
        ctx.beginPath();
        ctx.moveTo(shaft.x - 13, shaft.y + slat);
        ctx.lineTo(shaft.x + 13, shaft.y + slat);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Low floor props (!tall)
    for (const prop of arena.props) {
      if (!prop.tall) drawProp(ctx, prop, timeSec);
    }

    // Diegetic Task Stations
    for (const node of arena.taskNodes) {
      drawTaskStation(ctx, node, nextTaskNodeIds.has(node.id), timeSec);
    }

    // Diegetic Sabotage Stations
    const sabKind = world.sabotage.kind;
    for (const node of arena.sabotageNodes) {
      const active =
        (sabKind === 'power' && node.kind === 'power') ||
        (sabKind === 'meltdown' && (node.kind === 'meltdown_a' || node.kind === 'meltdown_b'));
      drawSabotageStation(ctx, node, active, timeSec);
    }

    // 2.5D Extruded SOLID & GLASS walls
    drawWalls25D(ctx, arena.walls);

    // Magnetic Lockdown Doors (red/amber hazard barriers)
    for (const door of world.lockdownWalls) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(door.x1, door.y1);
      ctx.lineTo(door.x2, door.y2);
      ctx.strokeStyle = '#F43F5E';
      ctx.shadowColor = '#F43F5E';
      ctx.shadowBlur = 14;
      ctx.lineWidth = 12;
      ctx.lineCap = 'round';
      ctx.stroke();
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 4.5;
      ctx.setLineDash([10, 8]);
      ctx.lineDashOffset = -timeSec * 36;
      ctx.stroke();
      ctx.restore();
    }

    // Walking dust puffs (fade out over 420ms)
    for (let i = this.dustPuffs.length - 1; i >= 0; i--) {
      const d = this.dustPuffs[i];
      const age = nowMs - d.bornMs;
      if (age > 420) {
        this.dustPuffs.splice(i, 1);
        continue;
      }
      const t = age / 420;
      ctx.fillStyle = `rgba(203, 213, 225, ${(0.28 * (1 - t)).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(d.x + d.vx * t * 0.4, d.y + d.vy * t * 0.4, d.size * (1 + t * 0.6), 0, Math.PI * 2);
      ctx.fill();
    }

    // Dashed target ring under nearest valid Q target
    const qTarget = findNearestQTarget(localPlayer, privateState, players);
    if (qTarget) {
      ctx.save();
      ctx.strokeStyle = privateState?.role === 'night_guard' ? '#38BDF8' : '#F43F5E';
      ctx.lineWidth = 2.8;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.arc(qTarget.x, qTarget.y + 8, 26, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // =========================================================================
    // LAYER 2: Y-Sorted Entity Layer (Shift-Bots, Downed Bodies, Tall Props)
    // =========================================================================
    type RenderItem = { sortY: number; draw: () => void };
    const ySorted: RenderItem[] = [];

    for (const prop of arena.props) {
      if (prop.tall) {
        ySorted.push({
          sortY: prop.y + prop.height,
          draw: () => drawProp(ctx, prop, timeSec)
        });
      }
    }

    for (const body of world.bodies) {
      ySorted.push({
        sortY: body.y + 8,
        draw: () => drawDownedBot(ctx, body.x, body.y, body.victimBotId)
      });
    }

    for (const p of players) {
      if (p.inShaft) continue;
      ySorted.push({
        sortY: p.y + 14,
        draw: () =>
          drawShiftBot(ctx, {
            player: p,
            timeSec,
            shieldedForViewer: p.shieldedForViewer
          })
      });
    }

    ySorted.sort((a, b) => a.sortY - b.sortY);
    for (const item of ySorted) {
      item.draw();
    }

    // World-space FX bursts
    for (const item of fxList) {
      const age = nowMs - item.startedAtMs;
      if (age < 0 || age > 900 || item.fx.kind === 'glitch') continue;
      const t = age / 900;
      const alpha = 1 - t;
      const radius = 16 + t * 70;
      const color =
        item.fx.kind === 'clang'
          ? '#10B981'
          : item.fx.kind === 'stun'
            ? '#38BDF8'
            : item.fx.kind === 'alert_beep'
              ? '#F59E0B'
              : item.fx.kind === 'sweep'
                ? '#A855F7'
                : '#F43F5E';

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = color;
      ctx.lineWidth = 4.5 * (1 - t * 0.6);
      ctx.beginPath();
      ctx.arc(item.fx.x, item.fx.y, radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();

    // =========================================================================
    // LAYER 3: Offscreen Darkness Mask + Volumetric Beam (Skipped for Ghosts)
    // =========================================================================
    if (phase === 'playing' && localPlayer && localPlayer.alive) {
      const watchedCam =
        cctvState.active && cctvState.activeCameraId
          ? arena.cctvCameras.find(c => c.id === cctvState.activeCameraId)
          : undefined;

      const lightWalls =
        world.lockdownWalls.length > 0
          ? [...arena.walls, ...world.lockdownWalls]
          : arena.walls;

      const hasNightVision =
        privateState?.faction === 'antagonist' || privateState?.role === 'rogue_agent';

      this.lighting.renderDarknessMask(ctx, {
        viewWidth,
        viewHeight,
        cameraX: camX,
        cameraY: camY,
        zoom,
        originX: watchedCam ? watchedCam.x : localPlayer.x,
        originY: watchedCam ? watchedCam.y : localPlayer.y,
        aimAngle: localPlayer.aimAngle,
        walls: lightWalls,
        visionStyle,
        powerOutage,
        nightVision: hasNightVision,
        cctvRadius: watchedCam ? watchedCam.viewRadius : undefined,
        blackoutStatic: Boolean(watchedCam && (powerOutage || cctvState.blackoutStatic))
      });

      if (watchedCam && (powerOutage || cctvState.blackoutStatic)) {
        ctx.save();
        ctx.fillStyle = 'rgba(226, 232, 240, 0.08)';
        for (let i = 0; i < 90; i++) {
          const sx = Math.random() * viewWidth;
          const sy = Math.random() * viewHeight;
          ctx.fillRect(sx, sy, 28 + Math.random() * 60, 2);
        }
        ctx.restore();
      }
    }

    // =========================================================================
    // LAYER 4: Always-Readable Emissive Overlay, Compass Arrows & Prompts
    // =========================================================================
    ctx.save();
    ctx.translate(viewWidth / 2, viewHeight / 2);
    ctx.scale(zoom, zoom);
    ctx.translate(-camX, -camY);

    // Subtle readable room labels
    ctx.font = '800 11px ui-monospace, SFMono-Regular, monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(226, 232, 240, 0.42)';
    for (const room of arena.rooms) {
      ctx.fillText(room.name.toUpperCase(), room.x + room.width / 2, room.y + 24);
    }

    // Physical CCTV Camera domes + blinking red LED ONLY while someone watches
    const blinkOn = Math.sin(timeSec * 7.5) > 0;
    for (const cam of arena.cctvCameras) {
      ctx.save();
      ctx.translate(cam.x, cam.y);
      ctx.fillStyle = '#0F172A';
      ctx.strokeStyle = '#64748B';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      if (cctvCamerasActive && blinkOn && !powerOutage) {
        ctx.fillStyle = '#EF4444';
        ctx.shadowColor = '#EF4444';
        ctx.shadowBlur = 14;
        ctx.beginPath();
        ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = '#334155';
        ctx.beginPath();
        ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Orbiting Among Us–style Directional Compass Arrows around local player!
    if (phase === 'playing' && localPlayer && !cctvState.active && !privateState?.inShaftId) {
      // 1) Flashing crimson arrows pointing to active Sabotage repair terminals
      if (sabKind === 'power' || sabKind === 'meltdown') {
        const flashScale = 1.15 + Math.sin(timeSec * 10) * 0.15;
        for (const sNode of arena.sabotageNodes) {
          const match =
            (sabKind === 'power' && sNode.kind === 'power') ||
            (sabKind === 'meltdown' && (sNode.kind === 'meltdown_a' || sNode.kind === 'meltdown_b'));
          if (!match) continue;
          drawCompassArrow(ctx, localPlayer.x, localPlayer.y, sNode.x, sNode.y, '#F43F5E', 102, flashScale);
        }
      }

      // 2) Bright yellow arrows pointing to closest 2 incomplete assigned tasks
      if (privateState) {
        const taskTargets: Array<{ x: number; y: number; dist: number }> = [];
        for (const t of privateState.tasks) {
          if (t.completed || !t.nextNodeId) continue;
          const node = arena.taskNodes.find(n => n.id === t.nextNodeId);
          if (!node) continue;
          taskTargets.push({
            x: node.x,
            y: node.y,
            dist: Math.hypot(node.x - localPlayer.x, node.y - localPlayer.y)
          });
        }
        taskTargets.sort((a, b) => a.dist - b.dist);
        for (const tt of taskTargets.slice(0, 2)) {
          drawCompassArrow(ctx, localPlayer.x, localPlayer.y, tt.x, tt.y, '#FACC15', 86, 0.92);
        }
      }
    }

    // Shaft navigation arrows & [1]/[2] labels
    if (phase === 'playing' && privateState?.inShaftId) {
      const curShaft = arena.shafts.find(s => s.id === privateState.inShaftId);
      if (curShaft) {
        curShaft.linksTo.forEach((linkId, idx) => {
          const dest = arena.shafts.find(s => s.id === linkId);
          if (!dest) return;
          const angle = Math.atan2(dest.y - curShaft.y, dest.x - curShaft.x);
          const ax = curShaft.x + Math.cos(angle) * 68;
          const ay = curShaft.y + Math.sin(angle) * 68;
          const destRoom = arena.rooms.find(r => r.id === dest.roomId)?.name ?? linkId;

          ctx.save();
          ctx.strokeStyle = '#22D3EE';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(curShaft.x + Math.cos(angle) * 24, curShaft.y + Math.sin(angle) * 24);
          ctx.lineTo(ax, ay);
          ctx.stroke();

          ctx.fillStyle = 'rgba(8, 47, 73, 0.92)';
          ctx.strokeStyle = '#22D3EE';
          ctx.lineWidth = 1.5;
          const lbl = `[${idx + 1}] ${destRoom}`;
          ctx.font = '800 10.5px ui-monospace, SFMono-Regular, monospace';
          const tw = ctx.measureText(lbl).width + 14;
          ctx.beginPath();
          ctx.roundRect(ax - tw / 2, ay - 12, tw, 22, 6);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#ECFEFF';
          ctx.fillText(lbl, ax, ay + 3);
          ctx.restore();
        });
      }
    }

    // [R] REPORT pill over nearest downed Shift-Bot
    if (
      phase === 'playing' &&
      localPlayer &&
      localPlayer.alive &&
      !cctvState.active &&
      !privateState?.inShaftId &&
      world.sabotage.kind !== 'meltdown'
    ) {
      let nearestBody = null;
      let bestDist: number = MEETING_CONSTANTS.REPORT_RANGE;
      for (const b of world.bodies) {
        const d = Math.hypot(b.x - localPlayer.x, b.y - localPlayer.y);
        if (d <= bestDist) {
          bestDist = d;
          nearestBody = b;
        }
      }
      if (nearestBody) {
        const text = '[R] REPORT';
        ctx.font = '800 11px ui-monospace, SFMono-Regular, monospace';
        const w = ctx.measureText(text).width + 20;
        const px = nearestBody.x;
        const py = nearestBody.y - 38;
        ctx.fillStyle = 'rgba(244, 63, 94, 0.95)';
        ctx.beginPath();
        ctx.roundRect(px - w / 2, py - 12, w, 24, 8);
        ctx.fill();
        ctx.fillStyle = '#FFF1F2';
        ctx.fillText(text, px, py + 4);
      }
    }

    // [E] Interaction prompt pill
    if (phase === 'playing' && interaction && interaction.kind !== 'cctv_close') {
      ctx.font = '800 11px ui-monospace, SFMono-Regular, monospace';
      const w = ctx.measureText(interaction.label).width + 20;
      const px = interaction.x;
      const py = interaction.y - 44;

      ctx.fillStyle = interaction.cooling
        ? 'rgba(30, 41, 59, 0.92)'
        : interaction.kind === 'repair'
          ? 'rgba(244, 63, 94, 0.95)'
          : interaction.kind === 'emergency'
            ? 'rgba(245, 158, 11, 0.96)'
            : interaction.kind === 'task'
              ? 'rgba(250, 204, 21, 0.96)'
              : 'rgba(6, 182, 212, 0.95)';
      ctx.beginPath();
      ctx.roundRect(px - w / 2, py - 12, w, 24, 8);
      ctx.fill();

      ctx.fillStyle = interaction.cooling
        ? '#94A3B8'
        : interaction.kind === 'repair'
          ? '#FFF1F2'
          : '#0B0F19';
      ctx.fillText(interaction.label, px, py + 4);
    }

    ctx.restore();

    // Screen-space atmospheric emergency siren pulse during Meltdown!
    if (phase === 'playing' && sabKind === 'meltdown') {
      const pulse = 0.08 + 0.14 * (0.5 + 0.5 * Math.sin(timeSec * 6.5));
      ctx.save();
      const vig = ctx.createRadialGradient(
        viewWidth / 2,
        viewHeight / 2,
        Math.min(viewWidth, viewHeight) * 0.25,
        viewWidth / 2,
        viewHeight / 2,
        Math.max(viewWidth, viewHeight) * 0.72
      );
      vig.addColorStop(0, 'rgba(244, 63, 94, 0)');
      vig.addColorStop(1, `rgba(244, 63, 94, ${pulse.toFixed(3)})`);
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, viewWidth, viewHeight);
      ctx.restore();
    }

    if (cctvState.active) {
      ctx.save();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
      ctx.lineWidth = 4;
      ctx.strokeRect(6, 6, viewWidth - 12, viewHeight - 12);
      ctx.restore();
    }
  }
}
