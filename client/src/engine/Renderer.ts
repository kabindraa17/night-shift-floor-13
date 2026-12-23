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
  type SabotageState,
  type VisionStyleOption,
  type VisualProofFx,
  type WallSegment
} from '@ns13/shared';
import type { RenderedPlayer } from './Interpolator';
import type { InteractionTarget } from './interactions';
import { LightingEngine } from './Lighting';
import { drawDownedBot, drawShiftBot } from './drawShiftBot';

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
 * 4-Layer Canvas Renderer:
 * 1) Muted dark-slate floors, footprints, vents, task/sabotage highlights, visual proofs, low props, walls & lockdown doors
 * 2) Y-Sorted Entity Layer (Shift-Bots, downed bodies, tall props) + FX bursts
 * 3) Offscreen Raycast Darkness Mask (ignores GLASS walls; includes lockdown doors)
 * 4) Always-Readable Emissive & HUD Overlay (room labels, blinking CCTV LEDs, shaft links, [E] prompt pill)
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

    ctx.fillStyle = '#070A12';
    ctx.fillRect(0, 0, viewWidth, viewHeight);

    const nextTaskNodeIds = new Set<string>();
    if (privateState) {
      for (const t of privateState.tasks) {
        if (!t.completed && t.nextNodeId) nextTaskNodeIds.add(t.nextNodeId);
      }
    }

    ctx.save();
    ctx.translate(viewWidth / 2 - cameraX, viewHeight / 2 - cameraY);

    // =========================================================================
    // LAYER 1: Floors, Grid, Footprints, Visual Proofs, Vents, Pads & Walls
    // =========================================================================
    for (const room of arena.rooms) {
      ctx.fillStyle = room.floorColor;
      ctx.fillRect(room.x, room.y, room.width, room.height);
    }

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

    // Detective color-neutral 6s footprints (under darkness mask)
    for (const fp of world.footprints) {
      const alpha = Math.max(0.05, 0.52 * (1 - fp.ageSec / POWER_CONSTANTS.FOOTPRINT_LIFETIME_SEC));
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

    // Visual Task Proofs (under darkness mask so witnesses must see the room)
    for (const vp of world.visualProofs) {
      if (vp.kind === 'fuse') {
        const rm = arena.rooms.find(r => r.id === vp.roomId);
        if (rm) {
          const glow = 0.55 + 0.35 * Math.sin(timeSec * 10);
          ctx.save();
          ctx.fillStyle = `rgba(245, 158, 11, ${glow.toFixed(2)})`;
          ctx.shadowColor = '#F59E0B';
          ctx.shadowBlur = 18;
          ctx.fillRect(rm.x + 18, rm.y + 6, rm.width - 36, 8);
          ctx.restore();
        }
      } else {
        const node = arena.taskNodes.find(n => n.id === vp.nodeId);
        if (node) {
          const pulse = 18 + Math.sin(timeSec * 8) * 6;
          ctx.save();
          ctx.strokeStyle = vp.kind === 'scan' ? '#22D3EE' : '#10B981';
          ctx.fillStyle = vp.kind === 'scan' ? 'rgba(34, 211, 238, 0.22)' : 'rgba(16, 185, 129, 0.22)';
          ctx.lineWidth = 3;
          ctx.shadowColor = vp.kind === 'scan' ? '#22D3EE' : '#10B981';
          ctx.shadowBlur = 16;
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
      ctx.fillStyle = isOccupiedBySelf ? '#164E63' : '#0B1220';
      ctx.strokeStyle = isOccupiedBySelf ? '#22D3EE' : '#334155';
      ctx.lineWidth = isOccupiedBySelf ? 3 : 2;
      if (isOccupiedBySelf) {
        ctx.shadowColor = '#22D3EE';
        ctx.shadowBlur = 16;
      }
      ctx.beginPath();
      ctx.roundRect(shaft.x - 18, shaft.y - 13, 36, 26, 4);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = isOccupiedBySelf ? '#67E8F9' : '#475569';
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

    // Task pads (assigned next-step nodes pulse yellow)
    for (const node of arena.taskNodes) {
      const isNext = nextTaskNodeIds.has(node.id);
      ctx.save();
      if (isNext) {
        const pulse = 15 + Math.sin(timeSec * 6) * 4;
        ctx.fillStyle = 'rgba(250, 204, 21, 0.2)';
        ctx.strokeStyle = '#FACC15';
        ctx.lineWidth = 2.5;
        ctx.shadowColor = '#FACC15';
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.arc(node.x, node.y, pulse, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.strokeStyle = 'rgba(250, 204, 21, 0.22)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(node.x, node.y, 11, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Relevant active Sabotage repair pads pulse crimson
    const sabKind = world.sabotage.kind;
    if (sabKind === 'power' || sabKind === 'meltdown') {
      for (const node of arena.sabotageNodes) {
        const active =
          (sabKind === 'power' && node.kind === 'power') ||
          (sabKind === 'meltdown' && (node.kind === 'meltdown_a' || node.kind === 'meltdown_b'));
        if (!active) continue;
        const pulse = 18 + Math.sin(timeSec * 9) * 5;
        ctx.save();
        ctx.fillStyle = 'rgba(244, 63, 94, 0.25)';
        ctx.strokeStyle = '#F43F5E';
        ctx.lineWidth = 3;
        ctx.shadowColor = '#F43F5E';
        ctx.shadowBlur = 14;
        ctx.beginPath();
        ctx.arc(node.x, node.y, pulse, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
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

    // Magnetic Lockdown Doors (red/amber striped glow)
    for (const door of world.lockdownWalls) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(door.x1, door.y1);
      ctx.lineTo(door.x2, door.y2);
      ctx.strokeStyle = '#F43F5E';
      ctx.shadowColor = '#F43F5E';
      ctx.shadowBlur = 12;
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.stroke();
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 4;
      ctx.setLineDash([10, 8]);
      ctx.lineDashOffset = -timeSec * 36;
      ctx.stroke();
      ctx.restore();
    }

    // Dashed target ring under nearest valid Q target
    const qTarget = findNearestQTarget(localPlayer, privateState, players);
    if (qTarget) {
      ctx.save();
      ctx.strokeStyle = privateState?.role === 'night_guard' ? '#38BDF8' : '#F43F5E';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.arc(qTarget.x, qTarget.y + 8, 25, 0, Math.PI * 2);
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

    // World-space FX bursts (900ms expanding rings)
    for (const item of fxList) {
      const age = nowMs - item.startedAtMs;
      if (age < 0 || age > 900 || item.fx.kind === 'glitch') continue;
      const t = age / 900;
      const alpha = 1 - t;
      const radius = 16 + t * 65;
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
      ctx.lineWidth = 4 * (1 - t * 0.6);
      ctx.beginPath();
      ctx.arc(item.fx.x, item.fx.y, radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();

    // =========================================================================
    // LAYER 3: Offscreen Darkness Mask (Skipped for Ghosts -> full clear vision)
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
        cameraX,
        cameraY,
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
    // LAYER 4: Always-Readable Emissive & HUD Overlay
    // =========================================================================
    ctx.save();
    ctx.translate(viewWidth / 2 - cameraX, viewHeight / 2 - cameraY);

    ctx.font = '700 11px ui-monospace, SFMono-Regular, monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(203, 213, 225, 0.38)';
    for (const room of arena.rooms) {
      ctx.fillText(room.name.toUpperCase(), room.x + room.width / 2, room.y + 22);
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

    // Shaft navigation arrows & [1]/[2] labels when local player is inside a shaft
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

    // [R] REPORT pill over nearest downed Shift-Bot within REPORT_RANGE (living only)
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
        ctx.fillStyle = 'rgba(244, 63, 94, 0.94)';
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
      const py = interaction.y - 46;

      ctx.fillStyle = interaction.cooling
        ? 'rgba(30, 41, 59, 0.92)'
        : interaction.kind === 'repair'
          ? 'rgba(244, 63, 94, 0.92)'
          : interaction.kind === 'emergency'
            ? 'rgba(245, 158, 11, 0.94)'
            : interaction.kind === 'task'
              ? 'rgba(250, 204, 21, 0.94)'
              : 'rgba(6, 182, 212, 0.92)';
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

    if (cctvState.active) {
      ctx.save();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
      ctx.lineWidth = 4;
      ctx.strokeRect(6, 6, viewWidth - 12, viewHeight - 12);
      ctx.restore();
    }
  }
}
