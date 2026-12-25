import {
  MEETING_CONSTANTS,
  POWER_CONSTANTS,
  beamScale,
  roleCanTakedown,
  type ArenaBlueprint,
  type CctvPrivateState,
  type DownedBody,
  type Footprint,
  type FxEvent,
  type MapProp,
  type PlayerPrivateState,
  type RoomPhase,
  type SabotageNode,
  type SabotageState,
  type ShiftClockView,
  type TaskNode,
  type VisionStyleOption,
  type VisualProofFx,
  type WallSegment
} from '@ns13/shared';
import type { RenderedPlayer } from './Interpolator';
import type { InteractionTarget } from './interactions';
import { LightingEngine } from './Lighting';
import { StaticMapBaker } from './StaticMapBaker';
import { drawDownedBot, drawShiftBot } from './drawShiftBot';

export const WORLD_ZOOM = 1.32;

export interface TapMoveIndicator {
  x: number;
  y: number;
  startedAtMs: number;
}

export interface WorldDynamicState {
  bodies: DownedBody[];
  footprints: Footprint[];
  lockdownWalls: WallSegment[];
  clock: ShiftClockView | null;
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
  hoveredTargetId?: string | null;
  autoChaseTargetId?: string | null;
  tapMoveTarget?: TapMoveIndicator | null;
  zoomPunch?: number;
}

interface DustPuff {
  x: number;
  y: number;
  vx: number;
  vy: number;
  bornMs: number;
  size: number;
}

interface WorldSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  bornMs: number;
  lifeMs: number;
  color: string;
  kind: 'spark' | 'paper';
  rot: number;
  vrot: number;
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

  // Floor decals (rug, cables, helipad_pad) have no drop shadow
  const isFlatDecal = prop.kind === 'rug' || prop.kind === 'cables' || prop.kind === 'helipad_pad';
  if (!isFlatDecal) {
    ctx.fillStyle = 'rgba(2, 6, 23, 0.5)';
    ctx.beginPath();
    ctx.roundRect(prop.x + 4, prop.y + 8, prop.width, prop.height, 9);
    ctx.fill();
  }

  switch (prop.kind) {
    case 'rug': {
      ctx.fillStyle = 'rgba(30, 41, 59, 0.55)';
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(prop.x, prop.y, prop.width, prop.height, 18);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.22)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.roundRect(prop.x + 10, prop.y + 10, prop.width - 20, prop.height - 20, 12);
      ctx.stroke();
      ctx.setLineDash([]);
      break;
    }
    case 'cables': {
      const colors = ['#06B6D4', '#F59E0B', '#F43F5E'];
      colors.forEach((hex, idx) => {
        const yOff = prop.y + 6 + idx * 7;
        ctx.strokeStyle = hex;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(prop.x, yOff);
        ctx.bezierCurveTo(
          prop.x + prop.width * 0.35,
          yOff + (idx - 1) * 5,
          prop.x + prop.width * 0.65,
          yOff - (idx - 1) * 5,
          prop.x + prop.width,
          yOff
        );
        ctx.stroke();
      });
      // Floor cable clamps
      ctx.fillStyle = '#334155';
      ctx.fillRect(prop.x + prop.width * 0.25, prop.y + 2, 10, prop.height - 4);
      ctx.fillRect(prop.x + prop.width * 0.72, prop.y + 2, 10, prop.height - 4);
      break;
    }
    case 'helipad_pad': {
      const cx = prop.x + prop.width / 2;
      const cy = prop.y + prop.height / 2;
      const r = Math.min(prop.width, prop.height) * 0.44;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.75)';
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.45)';
      ctx.lineWidth = 2;
      ctx.setLineDash([12, 10]);
      ctx.beginPath();
      ctx.arc(cx, cy, r - 14, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      // Giant painted H
      ctx.fillStyle = 'rgba(251, 191, 36, 0.85)';
      ctx.font = '900 72px ui-monospace, SFMono-Regular, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('H', cx, cy + 4);
      break;
    }
    case 'conference_table': {
      const cx = prop.x + prop.width / 2;
      const cy = prop.y + prop.height / 2;
      // Surrounding office chairs
      const chairOffsets = [
        { dx: -prop.width * 0.36, dy: -prop.height * 0.52 },
        { dx: prop.width * 0.36, dy: -prop.height * 0.52 },
        { dx: -prop.width * 0.36, dy: prop.height * 0.52 },
        { dx: prop.width * 0.36, dy: prop.height * 0.52 }
      ];
      ctx.fillStyle = '#334155';
      ctx.strokeStyle = '#0B0F19';
      ctx.lineWidth = 2;
      for (const ch of chairOffsets) {
        ctx.beginPath();
        ctx.arc(cx + ch.dx, cy + ch.dy, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      // Executive oval mahogany/slate tabletop
      ctx.fillStyle = '#293548';
      ctx.strokeStyle = '#0B0F19';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.ellipse(cx, cy, prop.width / 2, prop.height / 2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(cx, cy, prop.width / 2 - 9, prop.height / 2 - 9, 0, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }
    case 'cryo_pod': {
      ctx.fillStyle = '#1E293B';
      ctx.strokeStyle = '#0B0F19';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(prop.x, prop.y, prop.width, prop.height, 12);
      ctx.fill();
      ctx.stroke();
      const glow = 0.65 + 0.3 * Math.sin(timeSec * 3.2);
      ctx.fillStyle = `rgba(34, 211, 238, ${glow.toFixed(2)})`;
      ctx.shadowColor = '#22D3EE';
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.roundRect(prop.x + 8, prop.y + 12, prop.width - 16, prop.height - 24, 8);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(224, 242, 254, 0.55)';
      ctx.fillRect(prop.x + 12, prop.y + 18, 5, prop.height - 36);
      break;
    }
    case 'greenhouse_bed': {
      ctx.fillStyle = '#3F2E21';
      ctx.strokeStyle = '#0B0F19';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(prop.x, prop.y, prop.width, prop.height, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#14532D';
      ctx.fillRect(prop.x + 6, prop.y + 6, prop.width - 12, prop.height - 12);
      const bushes = Math.max(3, Math.floor(prop.width / 32));
      for (let i = 0; i < bushes; i++) {
        const bx = prop.x + 18 + i * ((prop.width - 36) / Math.max(1, bushes - 1));
        const by = prop.y + prop.height / 2;
        ctx.fillStyle = '#10B981';
        ctx.beginPath();
        ctx.arc(bx, by, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#34D399';
        ctx.beginPath();
        ctx.arc(bx - 3, by - 3, 7, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'lockers': {
      ctx.fillStyle = '#334155';
      ctx.strokeStyle = '#0B0F19';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(prop.x, prop.y, prop.width, prop.height, 6);
      ctx.fill();
      ctx.stroke();
      const horizontal = prop.width > prop.height;
      const bays = horizontal ? Math.max(2, Math.floor(prop.width / 28)) : Math.max(2, Math.floor(prop.height / 28));
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 2;
      for (let i = 1; i < bays; i++) {
        ctx.beginPath();
        if (horizontal) {
          const lx = prop.x + (prop.width * i) / bays;
          ctx.moveTo(lx, prop.y + 3);
          ctx.lineTo(lx, prop.y + prop.height - 3);
        } else {
          const ly = prop.y + (prop.height * i) / bays;
          ctx.moveTo(prop.x + 3, ly);
          ctx.lineTo(prop.x + prop.width - 3, ly);
        }
        ctx.stroke();
      }
      ctx.fillStyle = '#38BDF8';
      ctx.fillRect(prop.x + 6, prop.y + 6, 8, 4);
      break;
    }
    case 'vending': {
      ctx.fillStyle = '#1E293B';
      ctx.strokeStyle = '#0B0F19';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(prop.x, prop.y, prop.width, prop.height, 7);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#0EA5E9';
      ctx.fillRect(prop.x + 7, prop.y + 7, prop.width - 22, prop.height - 14);
      ctx.fillStyle = '#F43F5E';
      ctx.fillRect(prop.x + 10, prop.y + 11, prop.width - 28, 5);
      ctx.fillStyle = '#FACC15';
      ctx.fillRect(prop.x + 10, prop.y + 20, prop.width - 28, 5);
      ctx.fillStyle = '#10B981';
      ctx.fillRect(prop.x + 10, prop.y + 29, prop.width - 28, 5);
      break;
    }
    case 'filing_cabinet': {
      ctx.fillStyle = '#475569';
      ctx.strokeStyle = '#0B0F19';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(prop.x, prop.y, prop.width, prop.height, 5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#1E293B';
      ctx.fillRect(prop.x + 6, prop.y + 8, prop.width - 12, prop.height - 16);
      ctx.fillStyle = '#F59E0B';
      ctx.fillRect(prop.x + prop.width / 2 - 5, prop.y + 16, 10, 4);
      ctx.fillRect(prop.x + prop.width / 2 - 5, prop.y + prop.height - 20, 10, 4);
      break;
    }
    case 'solar_panel': {
      ctx.fillStyle = '#0F172A';
      ctx.strokeStyle = '#0B0F19';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(prop.x, prop.y, prop.width, prop.height, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#1D4ED8';
      ctx.fillRect(prop.x + 5, prop.y + 5, prop.width - 10, prop.height - 10);
      ctx.strokeStyle = 'rgba(147, 197, 253, 0.5)';
      ctx.lineWidth = 1.5;
      for (let gx = prop.x + 22; gx < prop.x + prop.width - 8; gx += 20) {
        ctx.beginPath();
        ctx.moveTo(gx, prop.y + 5);
        ctx.lineTo(gx, prop.y + prop.height - 5);
        ctx.stroke();
      }
      break;
    }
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

export function findNearestQTarget(
  local: RenderedPlayer | undefined,
  priv: PlayerPrivateState | null,
  players: RenderedPlayer[],
  preferredId?: string | null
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

  if (preferredId) {
    const pref = players.find(p => p.id === preferredId);
    if (
      pref &&
      pref.id !== local.id &&
      pref.alive &&
      !pref.inShaft &&
      !(isAntag && pref.allyForViewer) &&
      Math.hypot(pref.x - local.x, pref.y - local.y) <= maxRange
    ) {
      return pref;
    }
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
  private readonly mapBaker = new StaticMapBaker();
  private readonly dustPuffs: DustPuff[] = [];
  private readonly lastDustByPlayer = new Map<string, number>();
  private readonly bodyBornMs = new Map<string, { bornMs: number; knockAngle: number }>();
  private readonly worldSparks: WorldSpark[] = [];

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
      cctvState,
      hoveredTargetId = null,
      autoChaseTargetId = null,
      tapMoveTarget = null,
      zoomPunch = 0
    } = input;

    const zoom = (phase === 'lobby' ? 1.16 : WORLD_ZOOM) + zoomPunch;

    // Track freshly downed bodies for animated knockback/topple + physics spark burst
    const activeBodyIds = new Set<string>();
    for (const body of world.bodies) {
      activeBodyIds.add(body.id);
      if (!this.bodyBornMs.has(body.id)) {
        let knockAngle = -0.35;
        let sparkColor = '#F43F5E';
        for (const item of fxList) {
          if (
            (item.fx.kind === 'takedown' || item.fx.kind === 'stun') &&
            Math.hypot(item.fx.x - body.x, item.fx.y - body.y) < 90
          ) {
            if (item.fx.fromX !== undefined && item.fx.fromY !== undefined) {
              knockAngle = Math.atan2(item.fx.y - item.fx.fromY, item.fx.x - item.fx.fromX);
            }
            if (item.fx.kind === 'stun') sparkColor = '#38BDF8';
            break;
          }
        }
        this.bodyBornMs.set(body.id, { bornMs: nowMs, knockAngle });
        for (let i = 0; i < 18; i++) {
          const ang = (i / 18) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
          const spd = 55 + Math.random() * 140;
          this.worldSparks.push({
            x: body.x,
            y: body.y,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd - 24,
            bornMs: nowMs,
            lifeMs: 520 + Math.random() * 300,
            color: i < 5 ? '#F8FAFC' : i % 2 === 0 ? '#FFFFFF' : sparkColor,
            kind: i < 5 ? 'paper' : 'spark',
            rot: Math.random() * Math.PI * 2,
            vrot: (Math.random() - 0.5) * 12
          });
        }
        if (this.worldSparks.length > 90) {
          this.worldSparks.splice(0, this.worldSparks.length - 90);
        }
      }
    }
    for (const id of this.bodyBornMs.keys()) {
      if (!activeBodyIds.has(id)) this.bodyBornMs.delete(id);
    }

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
    // LAYER 1: Pre-Baked 2.5D Map Architecture + Dynamic Floor Elements
    // =========================================================================
    const bakedMap = this.mapBaker.getBakedCanvas(arena);
    ctx.drawImage(bakedMap, 0, 0);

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

    // Animated Service Shaft floor grilles (hinged lid swings open on vent_enter / vent_exit)
    for (const shaft of arena.shafts) {
      const isOccupiedBySelf = privateState?.inShaftId === shaft.id;

      // Compute smooth hinged-lid open amount (0 = closed, 1 = wide open)
      let openAmt = isOccupiedBySelf ? 0.42 : 0;
      let ventBurstT: number | null = null;
      for (const item of fxList) {
        if (
          (item.fx.kind === 'vent_enter' || item.fx.kind === 'vent_exit') &&
          item.fx.shaftId === shaft.id
        ) {
          const age = nowMs - item.startedAtMs;
          if (age >= 0 && age <= 560) {
            let anim = 0;
            if (age < 130) {
              anim = age / 130;
            } else if (age < 360) {
              anim = 1;
            } else {
              anim = 1 - (age - 360) / 200;
            }
            openAmt = Math.max(openAmt, anim);
            ventBurstT = Math.min(1, age / 420);
          }
        }
      }

      ctx.save();
      ctx.translate(shaft.x, shaft.y);

      // Outer bolted metal frame
      ctx.fillStyle = '#1E293B';
      ctx.strokeStyle = isOccupiedBySelf ? '#22D3EE' : '#0B0F19';
      ctx.lineWidth = isOccupiedBySelf ? 3 : 2.5;
      if (isOccupiedBySelf || openAmt > 0.1) {
        ctx.shadowColor = isOccupiedBySelf ? '#22D3EE' : '#38BDF8';
        ctx.shadowBlur = isOccupiedBySelf ? 16 : 10 * openAmt;
      }
      ctx.beginPath();
      ctx.roundRect(-22, -16, 44, 32, 6);
      ctx.fill();
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Recessed dark duct cavity visible underneath when lid swings open
      ctx.fillStyle = '#03060C';
      ctx.beginPath();
      ctx.roundRect(-18, -12, 36, 24, 4);
      ctx.fill();
      if (openAmt > 0.05) {
        // Subtle inner shaft depth steps
        ctx.strokeStyle = `rgba(34, 211, 238, ${(0.24 * openAmt).toFixed(2)})`;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(-14, -8, 28, 16);
      }

      // Hinged louvered steel cover (pivots upward along top edge y = -13)
      ctx.save();
      ctx.translate(0, -13);
      const liftY = -openAmt * 9;
      const tiltScaleY = Math.max(0.28, 1 - openAmt * 0.68);
      ctx.translate(0, liftY);
      ctx.scale(1 + openAmt * 0.06, tiltScaleY);

      ctx.fillStyle = isOccupiedBySelf ? '#164E63' : '#1E293B';
      ctx.strokeStyle = isOccupiedBySelf ? '#67E8F9' : '#64748B';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-19, 0, 38, 26, 4);
      ctx.fill();
      ctx.stroke();

      // Grille slats
      ctx.strokeStyle = isOccupiedBySelf ? '#22D3EE' : '#0F172A';
      ctx.lineWidth = 2.4;
      for (let slat = 5; slat <= 21; slat += 5.3) {
        ctx.beginPath();
        ctx.moveTo(-13, slat);
        ctx.lineTo(13, slat);
        ctx.stroke();
      }
      // Top metallic sheen on lid
      ctx.fillStyle = 'rgba(226, 232, 240, 0.14)';
      ctx.fillRect(-16, 2, 32, 3);
      ctx.restore();

      // Corner rivets
      ctx.fillStyle = '#64748B';
      for (const [rx, ry] of [[-18, -12], [18, -12], [-18, 12], [18, 12]]) {
        ctx.beginPath();
        ctx.arc(rx, ry, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }

      // Vent steam / spark ring on open
      if (ventBurstT !== null && ventBurstT < 1) {
        ctx.strokeStyle = `rgba(103, 232, 249, ${(0.65 * (1 - ventBurstT)).toFixed(2)})`;
        ctx.lineWidth = 2.5 * (1 - ventBurstT * 0.5);
        ctx.beginPath();
        ctx.ellipse(0, 0, 18 + ventBurstT * 26, 12 + ventBurstT * 18, 0, 0, Math.PI * 2);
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

    // Tap-to-move destination ring on the floor
    if (tapMoveTarget) {
      const tapAge = (nowMs - tapMoveTarget.startedAtMs) / 1000;
      const ringPulse = 10 + (tapAge * 26) % 16;
      const ringAlpha = Math.max(0.2, 0.85 - ((tapAge * 26) % 16) / 18);
      ctx.save();
      ctx.strokeStyle = `rgba(34, 211, 238, ${ringAlpha.toFixed(2)})`;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(tapMoveTarget.x, tapMoveTarget.y, ringPulse, ringPulse * 0.55, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(34, 211, 238, 0.75)';
      ctx.beginPath();
      ctx.arc(tapMoveTarget.x, tapMoveTarget.y, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Glowing Among Us–style Lock-On Reticle under valid Q target (preferring hovered enemy!)
    const qTarget = findNearestQTarget(localPlayer, privateState, players, hoveredTargetId);
    if (qTarget) {
      const isGuard = privateState?.role === 'night_guard';
      const targetColor = isGuard ? '#38BDF8' : '#F43F5E';
      const pulse = 25 + Math.sin(timeSec * 10) * 3;
      ctx.save();
      ctx.strokeStyle = targetColor;
      ctx.fillStyle = isGuard ? 'rgba(56, 189, 248, 0.14)' : 'rgba(244, 63, 94, 0.16)';
      ctx.shadowColor = targetColor;
      ctx.shadowBlur = 16;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(qTarget.x, qTarget.y + 10, pulse, pulse * 0.52, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Corner crosshair ticks
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.arc(qTarget.x, qTarget.y - 2, 29, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else if (autoChaseTargetId) {
      const chaseTarget = players.find(p => p.id === autoChaseTargetId && p.alive);
      if (chaseTarget) {
        ctx.save();
        ctx.strokeStyle = 'rgba(251, 113, 133, 0.75)';
        ctx.lineWidth = 2.4;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.arc(chaseTarget.x, chaseTarget.y - 2, 28, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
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
      const born = this.bodyBornMs.get(body.id);
      const deathAnimT = born ? Math.min(1, (nowMs - born.bornMs) / 480) : 1;
      const knockAngle = born ? born.knockAngle : -0.35;
      ySorted.push({
        sortY: body.y + 8,
        draw: () => drawDownedBot(ctx, body.x, body.y, body.victimBotId, timeSec, deathAnimT, knockAngle)
      });
    }

    // Map active killer/stunner strike animations (420ms energy blade swing on Shift-Bot)
    const activeAttackers = new Map<string, { t: number; accent: string }>();
    for (const item of fxList) {
      if ((item.fx.kind === 'takedown' || item.fx.kind === 'stun') && item.fx.attackerId) {
        const age = nowMs - item.startedAtMs;
        if (age >= 0 && age <= 420) {
          activeAttackers.set(item.fx.attackerId, {
            t: age / 420,
            accent: item.fx.kind === 'stun' ? '#38BDF8' : '#F43F5E'
          });
        }
      }
    }

    const alertActive = powerOutage || sabKind === 'meltdown';
    for (const p of players) {
      if (p.inShaft) continue;
      const atk = activeAttackers.get(p.id);
      ySorted.push({
        sortY: p.y + 14,
        draw: () =>
          drawShiftBot(ctx, {
            player: p,
            timeSec,
            shieldedForViewer: p.shieldedForViewer,
            alertActive,
            attackPoseT: atk?.t,
            attackAccent: atk?.accent
          })
      });
    }

    ySorted.sort((a, b) => a.sortY - b.sortY);
    for (const item of ySorted) {
      item.draw();
    }

    // World-space spark & office-paper bursts from freshly downed Shift-Bots
    for (let i = this.worldSparks.length - 1; i >= 0; i--) {
      const sp = this.worldSparks[i];
      const age = nowMs - sp.bornMs;
      if (age > sp.lifeMs) {
        this.worldSparks.splice(i, 1);
        continue;
      }
      const st = age / sp.lifeMs;
      const sec = age / 1000;
      const px = sp.x + sp.vx * sec * (1 - st * 0.35);
      const py = sp.y + sp.vy * sec + 110 * sec * sec;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - st);
      ctx.translate(px, py);
      ctx.rotate(sp.rot + sp.vrot * sec);
      ctx.fillStyle = sp.color;
      if (sp.kind === 'paper') {
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 1;
        ctx.fillRect(-4, -5, 8, 10);
        ctx.strokeRect(-4, -5, 8, 10);
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, 2.8 * (1 - st * 0.5), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // World-space FX bursts (vent dive-in, lunge dash trails, energy slashes, shockwaves)
    for (const item of fxList) {
      const age = nowMs - item.startedAtMs;
      if (age < 0 || age > 900 || item.fx.kind === 'glitch' || item.fx.kind === 'vent_move') continue;

      // 1) Animated Shift-Bot diving into open vent grate (vent_enter)
      if (item.fx.kind === 'vent_enter') {
        if (age <= 340 && item.fx.botId) {
          const vt = age / 340;
          const hopY = -Math.sin(vt * Math.PI) * 26 + vt * 12;
          const scale = Math.max(0.18, 1 - vt * 0.82);
          ctx.save();
          ctx.translate(item.fx.x, item.fx.y + hopY);
          ctx.scale(scale, scale);
          ctx.globalAlpha = Math.max(0, 1 - vt * 1.15);
          drawShiftBot(ctx, {
            player: {
              id: 'vent_ghost',
              name: '',
              botId: item.fx.botId,
              isBot: false,
              isHost: false,
              connected: true,
              alive: true,
              x: 0,
              y: 0,
              vx: 0,
              vy: 0,
              aimAngle: 0,
              watchingCctv: false,
              workingTask: false,
              disguisedAsBotId: null,
              disguisedName: null,
              inShaft: false,
              shieldedForViewer: false,
              allyForViewer: false,
              spawnProtected: false,
              isLocal: false
            },
            timeSec,
            hideNamePill: true
          });
          ctx.restore();
        }
        continue;
      }

      // 2) Vent pop-out burst sparks (vent_exit)
      if (item.fx.kind === 'vent_exit') {
        if (age <= 420) {
          const vt = age / 420;
          ctx.save();
          ctx.globalAlpha = 1 - vt;
          for (let i = 0; i < 6; i++) {
            const ang = (i / 6) * Math.PI * 2 + 0.3;
            const dist = 12 + vt * 34;
            ctx.fillStyle = i % 2 === 0 ? '#67E8F9' : '#CBD5E1';
            ctx.beginPath();
            ctx.arc(
              item.fx.x + Math.cos(ang) * dist,
              item.fx.y + Math.sin(ang) * dist * 0.7 - (1 - vt) * 10,
              3.4 * (1 - vt * 0.6),
              0,
              Math.PI * 2
            );
            ctx.fill();
          }
          ctx.restore();
        }
        continue;
      }

      // 3) Dramatic Lunge Dash Trail + Diagonal Slash + Radial Impact Sparks (takedown / stun)
      if ((item.fx.kind === 'takedown' || item.fx.kind === 'stun') && age <= 520) {
        const lt = age / 520;
        const slashColor = item.fx.kind === 'stun' ? '#38BDF8' : '#F43F5E';
        ctx.save();

        // Glowing lunge motion streak from killer's start position to victim
        if (item.fx.fromX !== undefined && item.fx.fromY !== undefined) {
          const streakGrad = ctx.createLinearGradient(item.fx.fromX, item.fx.fromY, item.fx.x, item.fx.y);
          streakGrad.addColorStop(0, 'rgba(244, 63, 94, 0)');
          streakGrad.addColorStop(1, slashColor);
          ctx.globalAlpha = (1 - lt) * 0.85;
          ctx.strokeStyle = streakGrad;
          ctx.lineWidth = 18 * (1 - lt * 0.65);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(item.fx.fromX, item.fx.fromY);
          ctx.lineTo(item.fx.x, item.fx.y);
          ctx.stroke();
        }

        // Sharp diagonal energy slash arc over impact center
        if (age <= 340) {
          const st = age / 340;
          ctx.save();
          ctx.translate(item.fx.x, item.fx.y);
          ctx.rotate(-0.55);
          ctx.globalAlpha = 1 - st;
          ctx.strokeStyle = slashColor;
          ctx.shadowColor = slashColor;
          ctx.shadowBlur = 16;
          ctx.lineWidth = 8 * (1 - st * 0.5);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(-36 * (0.4 + st * 0.8), 10);
          ctx.quadraticCurveTo(0, -24, 38 * (0.4 + st * 0.8), 6);
          ctx.stroke();

          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = 3 * (1 - st * 0.5);
          ctx.stroke();
          ctx.restore();
        }

        // 8 radial impact sparks bursting outward
        ctx.globalAlpha = 1 - lt;
        for (let i = 0; i < 8; i++) {
          const ang = (i / 8) * Math.PI * 2 + 0.25;
          const r0 = 10 + lt * 34;
          const r1 = 22 + lt * 54;
          ctx.strokeStyle = i % 2 === 0 ? '#FFFFFF' : slashColor;
          ctx.lineWidth = 2.6 * (1 - lt * 0.5);
          ctx.beginPath();
          ctx.moveTo(item.fx.x + Math.cos(ang) * r0, item.fx.y + Math.sin(ang) * r0);
          ctx.lineTo(item.fx.x + Math.cos(ang) * r1, item.fx.y + Math.sin(ang) * r1);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Expanding ring shockwave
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

      const darkRoomIds = world.clock?.darkRoomIds ?? [];
      const localRoomDark = arena.rooms.some(
        r =>
          darkRoomIds.includes(r.id) &&
          localPlayer.x >= r.x &&
          localPlayer.x <= r.x + r.width &&
          localPlayer.y >= r.y &&
          localPlayer.y <= r.y + r.height
      );
      // A power outage already shrinks the beam, so the dark-room penalty does not stack with it.
      const visionScale = world.clock
        ? beamScale(localRoomDark && !powerOutage, privateState?.batteryPct ?? 100)
        : 1;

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
        visionScale,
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
      const lightsOut = world.clock?.darkRoomIds.includes(room.id) ?? false;
      ctx.fillStyle = lightsOut ? 'rgba(251, 113, 133, 0.5)' : 'rgba(226, 232, 240, 0.42)';
      ctx.fillText(
        lightsOut ? `${room.name.toUpperCase()} · LIGHTS OUT` : room.name.toUpperCase(),
        room.x + room.width / 2,
        room.y + 24
      );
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

    // Floating TAP / [Q] KILL badge directly over targeted enemy in range!
    if (phase === 'playing' && qTarget && !cctvState.active) {
      const isGuard = privateState?.role === 'night_guard';
      const tag = isGuard ? 'TAP / [Q] STUN' : 'TAP / [Q] KILL';
      ctx.save();
      ctx.font = '900 10.5px ui-monospace, SFMono-Regular, monospace';
      const w = ctx.measureText(tag).width + 16;
      const px = qTarget.x;
      const py = qTarget.y - 60 + Math.sin(timeSec * 8) * 2;
      ctx.fillStyle = isGuard ? 'rgba(14, 165, 233, 0.95)' : 'rgba(244, 63, 94, 0.96)';
      ctx.shadowColor = isGuard ? '#38BDF8' : '#F43F5E';
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.roundRect(px - w / 2, py - 10, w, 20, 6);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.fillText(tag, px, py + 4);
      ctx.restore();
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

    // Subtle drifting ambient facility dust motes (gives depth & alive game atmosphere)
    if (phase === 'playing' && !cctvState.active) {
      ctx.save();
      ctx.fillStyle = powerOutage ? 'rgba(253, 224, 71, 0.16)' : 'rgba(186, 230, 253, 0.14)';
      for (let i = 0; i < 18; i++) {
        const mx = ((i * 197 + timeSec * (11 + (i % 4) * 4) - camX * 0.25) % viewWidth + viewWidth) % viewWidth;
        const my = ((i * 131 + Math.sin(timeSec * 0.8 + i) * 18 - camY * 0.25) % viewHeight + viewHeight) % viewHeight;
        ctx.beginPath();
        ctx.arc(mx, my, 1.3 + (i % 3) * 0.65, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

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

    // Brief screen-edge crimson/cyan impact flash on takedown / stun
    for (const item of fxList) {
      if (item.fx.kind !== 'takedown' && item.fx.kind !== 'stun') continue;
      const age = nowMs - item.startedAtMs;
      if (age < 0 || age > 260) continue;
      const flashAlpha = 0.36 * (1 - age / 260);
      const rgb = item.fx.kind === 'stun' ? '56, 189, 248' : '244, 63, 94';
      ctx.save();
      const impactVig = ctx.createRadialGradient(
        viewWidth / 2,
        viewHeight / 2,
        Math.min(viewWidth, viewHeight) * 0.22,
        viewWidth / 2,
        viewHeight / 2,
        Math.max(viewWidth, viewHeight) * 0.72
      );
      impactVig.addColorStop(0, `rgba(${rgb}, 0)`);
      impactVig.addColorStop(1, `rgba(${rgb}, ${flashAlpha.toFixed(3)})`);
      ctx.fillStyle = impactVig;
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
