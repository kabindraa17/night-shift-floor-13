import {
  CCTV_CONSTANTS,
  type ArenaBlueprint,
  type CctvPrivateState,
  type MapProp,
  type RoomPhase,
  type VisionStyleOption
} from '@ns13/shared';
import type { RenderedPlayer } from './Interpolator';
import { LightingEngine } from './Lighting';
import { drawShiftBot } from './drawShiftBot';

export interface RenderFrameInput {
  ctx: CanvasRenderingContext2D;
  viewWidth: number;
  viewHeight: number;
  cameraX: number;
  cameraY: number;
  timeSec: number;
  arena: ArenaBlueprint;
  phase: RoomPhase;
  players: RenderedPlayer[];
  localPlayer: RenderedPlayer | undefined;
  visionStyle: VisionStyleOption;
  powerOutage: boolean;
  cctvCamerasActive: boolean;
  cctvState: CctvPrivateState;
}

function drawProp(ctx: CanvasRenderingContext2D, prop: MapProp, timeSec: number): void {
  ctx.save();
  switch (prop.kind) {
    case 'bell': {
      const cx = prop.x + prop.width / 2;
      const cy = prop.y + prop.height / 2;
      ctx.fillStyle = '#1E293B';
      ctx.strokeStyle = '#0B0F19';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, prop.width / 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#EF4444';
      ctx.beginPath();
      ctx.arc(cx, cy - 3, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.beginPath();
      ctx.arc(cx - 4, cy - 7, 4, 0, Math.PI * 2);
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

      // Glowing cyan dual monitors
      const pulse = 0.7 + 0.3 * Math.sin(timeSec * 3);
      ctx.fillStyle = `rgba(6, 182, 212, ${pulse.toFixed(2)})`;
      ctx.fillRect(prop.x + 10, prop.y + 12, 24, 18);
      ctx.fillRect(prop.x + 42, prop.y + 12, 24, 18);
      ctx.fillStyle = '#334155';
      ctx.fillRect(prop.x + 14, prop.y + 44, prop.width - 28, 12);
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

      for (let i = 0; i < 4; i++) {
        const blink = Math.sin(timeSec * 5 + i * 1.7) > 0;
        ctx.fillStyle = blink ? '#10B981' : '#065F46';
        ctx.fillRect(prop.x + 10 + i * 18, prop.y + 12, 8, 5);
      }
      break;
    }
    case 'crate':
      ctx.fillStyle = '#3B2F2F';
      ctx.strokeStyle = '#0B0F19';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(prop.x, prop.y, prop.width, prop.height, 6);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.35)';
      ctx.lineWidth = 2;
      ctx.strokeRect(prop.x + 7, prop.y + 7, prop.width - 14, prop.height - 14);
      break;
    case 'plant': {
      const cx = prop.x + prop.width / 2;
      const cy = prop.y + prop.height / 2;
      ctx.fillStyle = '#475569';
      ctx.strokeStyle = '#0B0F19';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(cx, cy, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#10B981';
      ctx.beginPath();
      ctx.arc(cx - 5, cy - 4, 7, 0, Math.PI * 2);
      ctx.arc(cx + 6, cy - 2, 7, 0, Math.PI * 2);
      ctx.arc(cx, cy + 5, 7, 0, Math.PI * 2);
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
      ctx.fillRect(prop.x + 12, prop.y + 14, prop.width - 24, 12);
      break;
    case 'desk':
    case 'table':
    default:
      ctx.fillStyle = '#1E293B';
      ctx.strokeStyle = '#0B0F19';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(prop.x, prop.y, prop.width, prop.height, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(148, 163, 184, 0.1)';
      ctx.fillRect(prop.x + 8, prop.y + 8, prop.width - 16, prop.height - 16);
      break;
  }
  ctx.restore();
}

/**
 * 4-Layer Canvas Renderer:
 * 1) Muted dark-slate floors, carpets, vents, low props, and wall geometry
 * 2) Y-Sorted Entity Layer (Shift-Bots + tall props)
 * 3) Offscreen Raycast Darkness Mask (ignores GLASS walls)
 * 4) Always-Readable Emissive & HUD Overlay (room labels, blinking CCTV LEDs, [E] prompts)
 */
export class GameRenderer {
  private readonly lighting = new LightingEngine();

  render(input: RenderFrameInput): void {
    const {
      ctx,
      viewWidth,
      viewHeight,
      cameraX,
      cameraY,
      timeSec,
      arena,
      phase,
      players,
      localPlayer,
      visionStyle,
      powerOutage,
      cctvCamerasActive,
      cctvState
    } = input;

    ctx.fillStyle = '#070A12';
    ctx.fillRect(0, 0, viewWidth, viewHeight);

    ctx.save();
    ctx.translate(viewWidth / 2 - cameraX, viewHeight / 2 - cameraY);

    // =========================================================================
    // LAYER 1: Muted Floors, Grid, Vent Shafts, Low Props, and Walls
    // =========================================================================
    for (const room of arena.rooms) {
      ctx.fillStyle = room.floorColor;
      ctx.fillRect(room.x, room.y, room.width, room.height);
    }

    // Subtle architectural floor grid
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.045)';
    ctx.lineWidth = 1;
    for (let gx = 60; gx <= arena.width - 60; gx += 48) {
      ctx.beginPath();
      ctx.moveTo(gx, 60);
      ctx.lineTo(gx, arena.height - 60);
      ctx.stroke();
    }
    for (let gy = 60; gy <= arena.height - 60; gy += 48) {
      ctx.beginPath();
      ctx.moveTo(60, gy);
      ctx.lineTo(arena.width - 60, gy);
      ctx.stroke();
    }

    // Service Shaft floor grilles
    for (const shaft of arena.shafts) {
      ctx.save();
      ctx.fillStyle = '#0B1220';
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(shaft.x - 18, shaft.y - 13, 36, 26, 4);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#475569';
      for (let slat = -10; slat <= 10; slat += 6) {
        ctx.beginPath();
        ctx.moveTo(shaft.x - 12, shaft.y + slat * 0.7);
        ctx.lineTo(shaft.x + 12, shaft.y + slat * 0.7);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Low floor props (!tall)
    for (const prop of arena.props) {
      if (!prop.tall) drawProp(ctx, prop, timeSec);
    }

    // Task & Sabotage subtle floor pads
    for (const node of arena.taskNodes) {
      ctx.save();
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(node.x, node.y, 12, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // SOLID & GLASS walls
    for (const wall of arena.walls) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(wall.x1, wall.y1);
      ctx.lineTo(wall.x2, wall.y2);
      if (wall.kind === 'GLASS') {
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.72)';
        ctx.lineWidth = 6;
        ctx.lineCap = 'round';
        ctx.stroke();
        ctx.strokeStyle = 'rgba(224, 242, 254, 0.65)';
        ctx.lineWidth = 2;
        ctx.setLineDash([12, 8]);
        ctx.stroke();
      } else {
        ctx.strokeStyle = '#0B0F19';
        ctx.lineWidth = 12;
        ctx.lineCap = 'round';
        ctx.stroke();
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 7;
        ctx.stroke();
      }
      ctx.restore();
    }

    // =========================================================================
    // LAYER 2: Y-Sorted Entity Layer (Shift-Bots + Tall Props)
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

    for (const p of players) {
      ySorted.push({
        sortY: p.y + 14,
        draw: () => drawShiftBot(ctx, { player: p, timeSec })
      });
    }

    ySorted.sort((a, b) => a.sortY - b.sortY);
    for (const item of ySorted) {
      item.draw();
    }

    ctx.restore();

    // =========================================================================
    // LAYER 3: Offscreen Darkness Mask (Raycasted against SOLID walls only)
    // =========================================================================
    if (phase === 'playing' && localPlayer) {
      const watchedCam =
        cctvState.active && cctvState.activeCameraId
          ? arena.cctvCameras.find(c => c.id === cctvState.activeCameraId)
          : undefined;

      this.lighting.renderDarknessMask(ctx, {
        viewWidth,
        viewHeight,
        cameraX,
        cameraY,
        originX: watchedCam ? watchedCam.x : localPlayer.x,
        originY: watchedCam ? watchedCam.y : localPlayer.y,
        aimAngle: localPlayer.aimAngle,
        walls: arena.walls,
        visionStyle,
        powerOutage,
        nightVision: !localPlayer.alive, // Ghosts keep full clear vision
        cctvRadius: watchedCam ? watchedCam.viewRadius : undefined,
        blackoutStatic: Boolean(watchedCam && (powerOutage || cctvState.blackoutStatic))
      });

      // CCTV static snow effect when power is out while watching cameras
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
    // LAYER 4: Always-Readable Emissive & HUD Overlay
    // =========================================================================
    ctx.save();
    ctx.translate(viewWidth / 2 - cameraX, viewHeight / 2 - cameraY);

    // Subtle readable room labels
    ctx.font = '700 11px ui-monospace, SFMono-Regular, monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(203, 213, 225, 0.38)';
    for (const room of arena.rooms) {
      ctx.fillText(room.name.toUpperCase(), room.x + room.width / 2, room.y + 22);
    }

    // Physical CCTV Camera domes + blinking red recording LED ONLY when someone is watching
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

    // [E] Security CCTV interaction prompt when near the CCTV desk
    if (
      phase === 'playing' &&
      localPlayer &&
      localPlayer.alive &&
      !cctvState.active &&
      arena.cctvDeskPos
    ) {
      const dist = Math.hypot(
        localPlayer.x - arena.cctvDeskPos.x,
        localPlayer.y - arena.cctvDeskPos.y
      );
      if (dist <= CCTV_CONSTANTS.DESK_INTERACT_RADIUS) {
        const cooling = cctvState.deskCooldownSec > 0;
        const text = cooling
          ? `CCTV COOLDOWN (${Math.ceil(cctvState.deskCooldownSec)}s)`
          : '[E] SECURITY CCTV (10s)';
        ctx.font = '800 11px ui-monospace, SFMono-Regular, monospace';
        const w = ctx.measureText(text).width + 20;
        const px = arena.cctvDeskPos.x;
        const py = arena.cctvDeskPos.y - 54;

        ctx.fillStyle = cooling ? 'rgba(30, 41, 59, 0.92)' : 'rgba(6, 182, 212, 0.92)';
        ctx.beginPath();
        ctx.roundRect(px - w / 2, py - 12, w, 24, 8);
        ctx.fill();
        ctx.fillStyle = cooling ? '#94A3B8' : '#042F2E';
        ctx.fillText(text, px, py + 4);
      }
    }

    ctx.restore();

    // Subtle CCTV green/cyan scanline vignette border when viewing cameras
    if (cctvState.active) {
      ctx.save();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
      ctx.lineWidth = 4;
      ctx.strokeRect(6, 6, viewWidth - 12, viewHeight - 12);
      ctx.restore();
    }
  }
}
