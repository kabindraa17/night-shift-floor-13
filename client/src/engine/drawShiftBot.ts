import {
  PLAYER_RADIUS,
  SHIFT_BOT_MAP,
  type AccessoryKind,
  type ShiftBotId,
  type VisorGlyph
} from '@ns13/shared';
import type { RenderedPlayer } from './Interpolator';

export interface DrawShiftBotOptions {
  player: RenderedPlayer;
  timeSec: number;
  shieldedForViewer?: boolean;
  hideNamePill?: boolean;
  alertActive?: boolean;
  /** 0..1 normalized progress of a world-space killer/stunner strike swing animation. */
  attackPoseT?: number;
  attackAccent?: string;
}

function hashPhase(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) {
    h = (h * 31 + id.charCodeAt(i)) | 0;
  }
  return Math.abs(h % 100) / 100;
}

function drawHoloTaskTerminal(
  ctx: CanvasRenderingContext2D,
  facing: number,
  timeSec: number,
  isRepairAlert: boolean
): void {
  const hx = facing * 24;
  const hy = -4 + Math.sin(timeSec * 6.5) * 1.4;
  const primary = isRepairAlert ? '#F59E0B' : '#22D3EE';
  const fillBg = isRepairAlert ? 'rgba(69, 26, 3, 0.78)' : 'rgba(8, 47, 73, 0.8)';

  ctx.save();
  // Faint projector beam from Shift-Bot's hands to floating screen
  const beam = ctx.createLinearGradient(facing * 12, 4, hx, hy);
  beam.addColorStop(0, isRepairAlert ? 'rgba(245, 158, 11, 0.34)' : 'rgba(34, 211, 238, 0.36)');
  beam.addColorStop(1, 'rgba(34, 211, 238, 0.04)');
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(facing * 12, 5);
  ctx.lineTo(hx - facing * 4, hy - 11);
  ctx.lineTo(hx + facing * 12, hy + 10);
  ctx.closePath();
  ctx.fill();

  // Floating holographic screen card
  ctx.translate(hx, hy);
  ctx.fillStyle = fillBg;
  ctx.strokeStyle = primary;
  ctx.shadowColor = primary;
  ctx.shadowBlur = 10;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(-11, -10, 22, 16, 3.5);
  ctx.fill();
  ctx.stroke();
  ctx.shadowBlur = 0;

  // Animated scrolling data bars inside holo terminal
  ctx.fillStyle = isRepairAlert ? '#FDE68A' : '#A5F3FC';
  const bar1 = 6 + ((Math.sin(timeSec * 8.2) + 1) * 0.5) * 9;
  const bar2 = 5 + ((Math.cos(timeSec * 6.4) + 1) * 0.5) * 10;
  ctx.fillRect(-8, -6.5, bar1, 2.2);
  ctx.fillRect(-8, -2.5, bar2, 2.2);
  ctx.fillStyle = '#10B981';
  const progressW = ((timeSec * 14) % 16);
  ctx.fillRect(-8, 1.5, progressW, 2.4);

  ctx.restore();
}

function drawVisorGlyph(ctx: CanvasRenderingContext2D, glyph: VisorGlyph, cx: number, cy: number): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = '#38BDF8';
  ctx.fillStyle = '#38BDF8';
  ctx.lineWidth = 1.8;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  switch (glyph) {
    case 'checkmark':
      ctx.strokeStyle = '#6EE7B7';
      ctx.beginPath();
      ctx.moveTo(-5, 0.5);
      ctx.lineTo(-1.5, 4);
      ctx.lineTo(5.5, -3.5);
      ctx.stroke();
      break;
    case 'audiowave':
      ctx.strokeStyle = '#22D3EE';
      [-6, -3, 0, 3, 6].forEach((x, idx) => {
        const h = idx === 2 ? 4.5 : idx % 2 === 1 ? 3 : 1.8;
        ctx.beginPath();
        ctx.moveTo(x, -h);
        ctx.lineTo(x, h);
        ctx.stroke();
      });
      break;
    case 'glasses':
      ctx.strokeStyle = '#FDE68A';
      ctx.beginPath();
      ctx.arc(-4.2, 0, 3.1, 0, Math.PI * 2);
      ctx.arc(4.2, 0, 3.1, 0, Math.PI * 2);
      ctx.moveTo(-1.1, 0);
      ctx.lineTo(1.1, 0);
      ctx.stroke();
      break;
    case 'shield':
      ctx.strokeStyle = '#93C5FD';
      ctx.beginPath();
      ctx.moveTo(0, -4.5);
      ctx.lineTo(4.5, -2.5);
      ctx.lineTo(4.5, 1);
      ctx.quadraticCurveTo(4.5, 4, 0, 5);
      ctx.quadraticCurveTo(-4.5, 4, -4.5, 1);
      ctx.lineTo(-4.5, -2.5);
      ctx.closePath();
      ctx.stroke();
      break;
    case 'sparkle':
      ctx.fillStyle = '#DDD6FE';
      ctx.beginPath();
      ctx.moveTo(0, -5);
      ctx.lineTo(1.6, -1.6);
      ctx.lineTo(5, 0);
      ctx.lineTo(1.6, 1.6);
      ctx.lineTo(0, 5);
      ctx.lineTo(-1.6, 1.6);
      ctx.lineTo(-5, 0);
      ctx.lineTo(-1.6, -1.6);
      ctx.closePath();
      ctx.fill();
      break;
    case 'smile':
      ctx.fillStyle = '#A7F3D0';
      ctx.strokeStyle = '#A7F3D0';
      ctx.beginPath();
      ctx.arc(-3.5, -1.5, 1.2, 0, Math.PI * 2);
      ctx.arc(3.5, -1.5, 1.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, 0.5, 3.6, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
      break;
    case 'barchart':
      ctx.fillStyle = '#F9A8D4';
      ctx.fillRect(-6, 0, 2.8, 4);
      ctx.fillRect(-1.4, -3.5, 2.8, 7.5);
      ctx.fillRect(3.2, -1.5, 2.8, 5.5);
      break;
    case 'tools':
      ctx.strokeStyle = '#FDE047';
      ctx.beginPath();
      ctx.moveTo(-4.5, -3.5);
      ctx.lineTo(4.5, 3.5);
      ctx.moveTo(4.5, -3.5);
      ctx.lineTo(-4.5, 3.5);
      ctx.stroke();
      break;
    case 'scales':
      ctx.strokeStyle = '#FDA4AF';
      ctx.beginPath();
      ctx.moveTo(0, -4);
      ctx.lineTo(0, 4);
      ctx.moveTo(-5.5, -2);
      ctx.lineTo(5.5, -2);
      ctx.moveTo(-5.5, -2);
      ctx.lineTo(-7, 1.5);
      ctx.lineTo(-4, 1.5);
      ctx.closePath();
      ctx.moveTo(5.5, -2);
      ctx.lineTo(4, 1.5);
      ctx.lineTo(7, 1.5);
      ctx.closePath();
      ctx.stroke();
      break;
    case 'signal':
      ctx.strokeStyle = '#5EEAD4';
      ctx.beginPath();
      ctx.arc(0, 0, 1.6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 4.4, -0.7, 0.7);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 4.4, Math.PI - 0.7, Math.PI + 0.7);
      ctx.stroke();
      break;
    case 'gear':
      ctx.strokeStyle = '#FDBA74';
      ctx.beginPath();
      ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 3.2, Math.sin(a) * 3.2);
        ctx.lineTo(Math.cos(a) * 5, Math.sin(a) * 5);
        ctx.stroke();
      }
      break;
    case 'utensils':
      ctx.strokeStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.moveTo(-3.2, -4);
      ctx.lineTo(-3.2, 4);
      ctx.moveTo(-4.8, -4);
      ctx.lineTo(-4.8, -1);
      ctx.lineTo(-1.6, -1);
      ctx.lineTo(-1.6, -4);
      ctx.moveTo(3.2, -4);
      ctx.lineTo(3.2, 4);
      ctx.stroke();
      break;
  }

  ctx.restore();
}

function drawAccessory(ctx: CanvasRenderingContext2D, accessory: AccessoryKind, timeSec: number): void {
  ctx.save();
  ctx.strokeStyle = '#0B0F19';
  ctx.lineWidth = 2.4;
  ctx.lineJoin = 'round';

  switch (accessory) {
    case 'clipboard':
      ctx.fillStyle = '#B45309';
      ctx.beginPath();
      ctx.roundRect(-10, -27, 20, 11, 3);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#CBD5E1';
      ctx.fillRect(-4, -29, 8, 4);
      ctx.strokeRect(-4, -29, 8, 4);
      break;
    case 'headphones':
      ctx.strokeStyle = '#0B0F19';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(0, -14, 17, Math.PI * 1.08, Math.PI * 1.92);
      ctx.stroke();
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.fillStyle = '#0891B2';
      ctx.strokeStyle = '#0B0F19';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.roundRect(-20, -14, 6, 12, 3);
      ctx.roundRect(14, -14, 6, 12, 3);
      ctx.fill();
      ctx.stroke();
      break;
    case 'antenna':
      ctx.beginPath();
      ctx.moveTo(0, -18);
      ctx.lineTo(0, -28);
      ctx.stroke();
      ctx.fillStyle = '#FBBF24';
      ctx.beginPath();
      ctx.arc(0, -30, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    case 'security_cap':
      ctx.fillStyle = '#1E3A8A';
      ctx.beginPath();
      ctx.roundRect(-14, -26, 28, 9, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(-16, -20, 32, 3.5);
      ctx.fillStyle = '#FACC15';
      ctx.beginPath();
      ctx.arc(0, -22, 2.2, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'beret':
      ctx.save();
      ctx.rotate(-0.18);
      ctx.fillStyle = '#6D28D9';
      ctx.beginPath();
      ctx.ellipse(2, -23, 15, 6.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      break;
    case 'sprout':
      ctx.strokeStyle = '#0B0F19';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(0, -18);
      ctx.quadraticCurveTo(0, -25, 2, -28);
      ctx.stroke();
      ctx.fillStyle = '#34D399';
      ctx.beginPath();
      ctx.ellipse(-5, -26, 5.5, 3, -0.4, 0, Math.PI * 2);
      ctx.ellipse(6, -27, 5.5, 3, 0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    case 'bow':
      ctx.fillStyle = '#F472B6';
      ctx.beginPath();
      ctx.moveTo(0, -22);
      ctx.lineTo(-10, -28);
      ctx.lineTo(-10, -17);
      ctx.closePath();
      ctx.moveTo(0, -22);
      ctx.lineTo(10, -28);
      ctx.lineTo(10, -17);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, -22, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    case 'hardhat':
      ctx.fillStyle = '#FACC15';
      ctx.beginPath();
      ctx.arc(0, -18, 15, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillRect(-18, -20, 36, 4);
      ctx.strokeRect(-18, -20, 36, 4);
      break;
    case 'bowtie':
      // Crisp collar + burgundy bowtie under visor
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.moveTo(-7, 9);
      ctx.lineTo(0, 13);
      ctx.lineTo(7, 9);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#F43F5E';
      ctx.beginPath();
      ctx.moveTo(0, 11);
      ctx.lineTo(-6, 7.5);
      ctx.lineTo(-6, 14.5);
      ctx.closePath();
      ctx.moveTo(0, 11);
      ctx.lineTo(6, 7.5);
      ctx.lineTo(6, 14.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    case 'halo': {
      const hover = Math.sin(timeSec * 4) * 1.4;
      ctx.strokeStyle = '#5EEAD4';
      ctx.shadowColor = '#14B8A6';
      ctx.shadowBlur = 10;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(0, -26 + hover, 12, 4, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.shadowBlur = 0;
      break;
    }
    case 'beanie':
      ctx.fillStyle = '#C2410C';
      ctx.beginPath();
      ctx.arc(0, -18, 14, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FED7AA';
      ctx.beginPath();
      ctx.arc(0, -33, 3.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    case 'toque':
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.roundRect(-11, -26, 22, 9, 3);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(-6, -27, 6, 0, Math.PI * 2);
      ctx.arc(0, -29, 7, 0, Math.PI * 2);
      ctx.arc(6, -27, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
  }

  ctx.restore();
}

/**
 * Modular 8-layer expressive Shift-Bot renderer (Among Us–grade cartoon polish):
 * 1) Ground shadow -> 2) 4-frame cartoon boots (or wavy Ghost tail) -> 3) Directional power-cell backpack
 * -> 4) Cel-shaded rounded-cube chassis with thick #0B0F19 ink outline -> 5) Aim-parallax visor, blink & glyph
 * -> 6) Facing-aware top silhouette accessory -> 7) Typing hands + holographic task terminal / CCTV tablet / flashlight hand
 * -> 8) Overhead name pill.
 */
export function drawShiftBot(ctx: CanvasRenderingContext2D, opts: DrawShiftBotOptions): void {
  const {
    player,
    timeSec,
    shieldedForViewer = false,
    hideNamePill = false,
    alertActive = false,
    attackPoseT,
    attackAccent = '#F43F5E'
  } = opts;
  const effectiveBotId: ShiftBotId = player.disguisedAsBotId ?? player.botId;
  const effectiveName = player.disguisedName ?? player.name;
  const profile = SHIFT_BOT_MAP[effectiveBotId];

  const isGhost = !player.alive;
  const speed = Math.hypot(player.vx, player.vy);
  const walking = speed > 10 && !player.watchingCctv && !player.workingTask;
  const walkCycle = timeSec * 13.5;

  // Determine left/right facing direction cleanly from movement or aim
  const facing = Math.abs(player.vx) > 22
    ? player.vx >= 0 ? 1 : -1
    : Math.cos(player.aimAngle) >= -0.05 ? 1 : -1;

  // Expressive bounce, lean & squash/stretch
  const bob = isGhost
    ? Math.sin(timeSec * 3.8) * 4.5 + 6
    : walking
      ? Math.abs(Math.sin(walkCycle)) * 4.8
      : Math.sin(timeSec * 2.6 + hashPhase(player.id) * 6.28) * 1.1;

  const strideLean = walking && !isGhost ? facing * 0.065 + Math.sin(walkCycle) * 0.055 : 0;
  const squashX = walking && !isGhost ? 1 + Math.sin(walkCycle * 2) * 0.055 : 1;
  const squashY = walking && !isGhost ? 1 - Math.sin(walkCycle * 2) * 0.055 : 1;

  const aimX = Math.cos(player.aimAngle);
  const aimY = Math.sin(player.aimAngle);

  // Periodic natural visor scan-blink (~every 4.2s per bot)
  const blinkPhase = (timeSec + hashPhase(effectiveBotId) * 4.2) % 4.2;
  const isBlinking = !isGhost && !player.workingTask && blinkPhase > 4.06;

  ctx.save();
  ctx.translate(player.x, player.y);

  if (isGhost) {
    ctx.globalAlpha = 0.52;
  } else if (!player.connected) {
    ctx.globalAlpha = 0.45;
  }

  // Layer 1: Ground shadow (shrinks subtly as Shift-Bot hops upward)
  const shadowScale = Math.max(0.75, 1 - bob * 0.025);
  ctx.fillStyle = isGhost ? 'rgba(34, 211, 238, 0.24)' : 'rgba(2, 6, 23, 0.52)';
  ctx.beginPath();
  ctx.ellipse(0, PLAYER_RADIUS - 1, PLAYER_RADIUS * 0.96 * shadowScale, 6.8 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();

  // Subtle local player ground beacon ring so you never lose yourself in crowds
  if (player.isLocal && !hideNamePill) {
    ctx.strokeStyle = isGhost ? 'rgba(34, 211, 238, 0.52)' : 'rgba(6, 182, 212, 0.48)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(0, PLAYER_RADIUS - 1, 22, 9.5, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Layer 2: 4-Frame expressive rounded boots (quadrature lift + forward stride)
  if (!isGhost) {
    const strideA = walking ? Math.sin(walkCycle) : 0;
    const liftA = walking ? Math.max(0, Math.cos(walkCycle)) * 4.8 : 0;
    const strideB = walking ? -Math.sin(walkCycle) : 0;
    const liftB = walking ? Math.max(0, -Math.cos(walkCycle)) * 4.8 : 0;

    ctx.fillStyle = '#1E293B';
    ctx.strokeStyle = '#0B0F19';
    ctx.lineWidth = 2.6;

    // Back foot
    ctx.beginPath();
    ctx.roundRect(-11.5 + strideA * 4.2, 9.5 + strideA * 2.2 - liftA, 9.5, 8.2, 4);
    ctx.fill();
    ctx.stroke();

    // Front foot
    ctx.beginPath();
    ctx.roundRect(2 + strideB * 4.2, 9.5 + strideB * 2.2 - liftB, 9.5, 8.2, 4);
    ctx.fill();
    ctx.stroke();
  }

  ctx.save();
  ctx.translate(0, -bob);
  ctx.rotate(strideLean);
  ctx.scale(squashX, squashY);

  // Hovering wavy Ghost tail under translucent chassis
  if (isGhost) {
    const wave = Math.sin(timeSec * 7.2) * 3.5;
    ctx.fillStyle = '#22D3EE';
    ctx.strokeStyle = '#083344';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-13, 10);
    ctx.quadraticCurveTo(-8 + wave, 22, -3, 16);
    ctx.quadraticCurveTo(2 + wave * 0.7, 25, 8, 17);
    ctx.quadraticCurveTo(13 + wave * 0.5, 22, 13, 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Optional Spawn Protection translucent sky-blue shimmer aura (visible to all players)
  if (player.spawnProtected && !isGhost) {
    const pulse = 0.5 + 0.5 * Math.sin(timeSec * 8);
    ctx.save();
    ctx.strokeStyle = `rgba(56, 189, 248, ${(0.5 + pulse * 0.4).toFixed(2)})`;
    ctx.fillStyle = `rgba(56, 189, 248, ${(0.08 + pulse * 0.08).toFixed(2)})`;
    ctx.lineWidth = 2.6;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.roundRect(-24, -26, 48, 46, 15);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Optional Medic Shield emerald rim pulse (visible only to Medic)
  if (shieldedForViewer && !isGhost) {
    const pulse = 0.5 + 0.5 * Math.sin(timeSec * 5);
    ctx.strokeStyle = `rgba(16, 185, 129, ${(0.45 + pulse * 0.45).toFixed(2)})`;
    ctx.lineWidth = 3.8;
    ctx.beginPath();
    ctx.roundRect(-22, -23, 44, 41, 13);
    ctx.stroke();
  }

  // Layer 3: Directional back-mounted power-cell backpack (Among Us silhouette cue!)
  const packX = facing > 0 ? -21 : 12;
  ctx.fillStyle = isGhost ? '#06B6D4' : profile.chassisColor;
  ctx.strokeStyle = '#0B0F19';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.roundRect(packX, -10, 9, 19, 4.5);
  ctx.fill();
  ctx.stroke();
  // Dark cel-shade on backpack + status pip
  ctx.fillStyle = 'rgba(2, 6, 23, 0.28)';
  ctx.beginPath();
  ctx.roundRect(packX + 1.5, -2, 6, 9.5, 2.5);
  ctx.fill();
  ctx.fillStyle = player.workingTask ? '#22D3EE' : alertActive ? '#F59E0B' : '#34D399';
  ctx.fillRect(packX + 3, -7, 3, 3);

  // Layer 4: Cel-shaded rounded-cube Shift-Bot chassis with bold cartoon ink outline
  ctx.fillStyle = isGhost ? '#22D3EE' : profile.chassisColor;
  ctx.strokeStyle = '#0B0F19';
  ctx.lineWidth = 3.8;
  ctx.beginPath();
  ctx.roundRect(-16, -18, 32, 30, 10);
  ctx.fill();

  // Cel-shading underside shadow band (clipped inside chassis)
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(-16, -18, 32, 30, 10);
  ctx.clip();
  ctx.fillStyle = 'rgba(2, 6, 23, 0.24)';
  ctx.fillRect(-17, 4, 34, 10);
  // Subtle opposite-side shadow sliver for 3D cylindrical volume
  ctx.fillStyle = 'rgba(2, 6, 23, 0.14)';
  ctx.fillRect(facing > 0 ? -16 : 9, -18, 7, 30);
  // Crisp top highlight sheen
  ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.beginPath();
  ctx.roundRect(-13, -15.5, 26, 6.2, 4);
  ctx.fill();
  ctx.restore();

  // Re-stroke thick ink outline crisp over cel shading
  ctx.strokeStyle = '#0B0F19';
  ctx.lineWidth = 3.8;
  ctx.beginPath();
  ctx.roundRect(-16, -18, 32, 30, 10);
  ctx.stroke();

  // Layer 5: Aim-parallax visor screen & unique mascot glyph
  const vx = facing * 1.8 + aimX * 2.4;
  const vy = aimY * 1.9;
  ctx.fillStyle = '#0B1220';
  ctx.strokeStyle = '#060A12';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-11.5 + vx, -11.5 + vy, 23, 14, 5);
  ctx.fill();
  ctx.stroke();

  // Subtle cyan reflection inside visor when working on a holographic terminal
  if (player.workingTask) {
    ctx.fillStyle = 'rgba(34, 211, 238, 0.22)';
    ctx.beginPath();
    ctx.roundRect(-10.5 + vx, -10.5 + vy, 21, 12, 4);
    ctx.fill();
  }

  // Glossy angled visor highlight
  ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
  ctx.beginPath();
  ctx.roundRect(-9.5 + vx, -10.2 + vy, 15, 3.2, 2);
  ctx.fill();

  if (isBlinking) {
    // Crisp closed-visor blink line
    ctx.strokeStyle = '#67E8F9';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-6.5 + vx, -4.5 + vy);
    ctx.lineTo(6.5 + vx, -4.5 + vy);
    ctx.stroke();
  } else {
    drawVisorGlyph(ctx, profile.visorGlyph, vx, -4.5 + vy);
  }

  // Layer 6: Facing-aware top silhouette accessory
  ctx.save();
  if (facing < 0) {
    ctx.scale(-1, 1);
  }
  drawAccessory(ctx, profile.accessory, timeSec);
  ctx.restore();

  // Subtle animated sweat-drop / tension spark during active Meltdown or Blackout
  if (alertActive && !isGhost && !hideNamePill) {
    const dropY = -20 + ((timeSec * 12) % 8);
    ctx.fillStyle = '#38BDF8';
    ctx.strokeStyle = '#0B0F19';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(-facing * 17, dropY, 2.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Layer 7: CCTV tablet OR Holographic Task Terminal + typing hands OR rotating flashlight hand
  if (player.watchingCctv && !isGhost) {
    ctx.save();
    ctx.fillStyle = '#0EA5E9';
    ctx.shadowColor = '#38BDF8';
    ctx.shadowBlur = 12;
    ctx.strokeStyle = '#0B0F19';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(-9, 3, 18, 12, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#E0F2FE';
    ctx.fillRect(-6, 6, 12, 6);
    ctx.restore();
  } else if (player.workingTask) {
    // Expressive typing hands + floating holographic terminal!
    const tapA = Math.sin(timeSec * 20) * 2.2;
    const tapB = Math.cos(timeSec * 20) * 2.2;
    ctx.fillStyle = '#E2E8F0';
    ctx.strokeStyle = '#0B0F19';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(facing * 13, 3 + tapA, 3.8, 0, Math.PI * 2);
    ctx.arc(facing * 17, 7 + tapB, 3.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    drawHoloTaskTerminal(ctx, facing, timeSec, alertActive);
  } else if (!isGhost) {
    const hx = aimX * 19;
    const hy = aimY * 14;
    ctx.fillStyle = '#CBD5E1';
    ctx.strokeStyle = '#0B0F19';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(hx, hy, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Killer / Stunner energy blade sweep pose during attackPoseT (0..1)
    if (attackPoseT !== undefined && attackPoseT >= 0 && attackPoseT <= 1) {
      const swingAng = player.aimAngle - 1.15 + attackPoseT * 2.3;
      const alpha = Math.max(0, 1 - Math.max(0, attackPoseT - 0.55) / 0.45);
      ctx.save();
      ctx.rotate(swingAng);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = attackAccent;
      ctx.shadowColor = attackAccent;
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.moveTo(14, -3);
      ctx.lineTo(44, -6);
      ctx.lineTo(52, 0);
      ctx.lineTo(44, 5);
      ctx.lineTo(14, 3);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(16, -1.5, 30, 3);
      ctx.restore();
    }
  }

  ctx.restore();

  // Layer 8: Overhead name pill
  if (!hideNamePill) {
    ctx.font = '800 11px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    const label = player.isHost && !player.disguisedName ? `★ ${effectiveName}` : effectiveName;
    const tw = ctx.measureText(label).width;
    const isAlly = player.allyForViewer;
    ctx.fillStyle = isAlly
      ? 'rgba(244, 63, 94, 0.32)'
      : player.isLocal
        ? 'rgba(6, 182, 212, 0.3)'
        : 'rgba(11, 15, 25, 0.84)';
    ctx.strokeStyle = isAlly
      ? '#F43F5E'
      : player.isLocal
        ? 'rgba(6, 182, 212, 0.88)'
        : 'rgba(148, 163, 184, 0.32)';
    ctx.lineWidth = isAlly ? 1.6 : 1.1;
    ctx.beginPath();
    ctx.roundRect(-tw / 2 - 7, -48, tw + 14, 17, 6);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = isGhost
      ? '#A5F3FC'
      : isAlly
        ? '#FDA4AF'
        : player.isLocal
          ? '#ECFEFF'
          : '#E2E8F0';
    ctx.fillText(label, 0, -36);
  }

  ctx.restore();
}

/**
 * Tipped-over downed Shift-Bot with scattered office papers, cracked X_X visor & short-circuit sparks.
 */
export function drawDownedBot(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  botId: ShiftBotId,
  timeSec = 0,
  deathAnimT = 1,
  knockAngle = -0.3
): void {
  const profile = SHIFT_BOT_MAP[botId];
  const dt = Math.max(0, Math.min(1, deathAnimT));
  const easeOut = 1 - Math.pow(1 - dt, 3);
  const knockSlide = (1 - easeOut) * -22;
  const hopY = dt < 1 ? -Math.sin(dt * Math.PI) * 18 : 0;
  const tilt = easeOut * (Math.PI / 2 - 0.15);

  ctx.save();
  ctx.translate(x + Math.cos(knockAngle) * knockSlide, y + Math.sin(knockAngle) * knockSlide + hopY);

  // Dark floor shadow & oil/coolant puddle underneath
  ctx.fillStyle = 'rgba(2, 6, 23, 0.65)';
  ctx.beginPath();
  ctx.ellipse(0, 6 - hopY * 0.6, 24 * (0.7 + 0.3 * easeOut), 12 * (0.7 + 0.3 * easeOut), 0, 0, Math.PI * 2);
  ctx.fill();

  // Scattered white office papers with crisp ink outlines (burst outward during deathAnimT)
  ctx.fillStyle = '#E2E8F0';
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1.2;
  const papers = [
    { px: -24, py: 9, rot: -0.35 },
    { px: 20, py: -12, rot: 0.42 },
    { px: 15, py: 15, rot: -0.2 }
  ];
  for (const p of papers) {
    ctx.save();
    ctx.translate(p.px * easeOut, p.py * easeOut - Math.sin(dt * Math.PI) * 10);
    ctx.rotate(p.rot + (1 - easeOut) * 1.6);
    ctx.fillRect(-5.5, -6.5, 11, 13);
    ctx.strokeRect(-5.5, -6.5, 11, 13);
    ctx.fillStyle = '#94A3B8';
    ctx.fillRect(-3.5, -3, 7, 1.4);
    ctx.fillRect(-3.5, 0.5, 5.5, 1.4);
    ctx.fillStyle = '#E2E8F0';
    ctx.restore();
  }

  // Tipped-over chassis with bold cartoon outline
  ctx.rotate(tilt);
  ctx.fillStyle = profile.chassisColor;
  ctx.strokeStyle = '#0B0F19';
  ctx.lineWidth = 3.6;
  ctx.beginPath();
  ctx.roundRect(-16, -15, 32, 30, 9);
  ctx.fill();
  ctx.stroke();

  // Brief white impact hit-flash when freshly downed
  if (dt < 0.24) {
    ctx.save();
    ctx.globalAlpha = (1 - dt / 0.24) * 0.78;
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.roundRect(-17, -16, 34, 32, 10);
    ctx.fill();
    ctx.restore();
  }

  // Crimson cracked X_X visor
  ctx.fillStyle = '#0B1220';
  ctx.beginPath();
  ctx.roundRect(-11, -8, 22, 13, 4);
  ctx.fill();

  ctx.strokeStyle = '#F43F5E';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-7, -4);
  ctx.lineTo(-2.5, 0.5);
  ctx.moveTo(-2.5, -4);
  ctx.lineTo(-7, 0.5);
  ctx.moveTo(2.5, -4);
  ctx.lineTo(7, 0.5);
  ctx.moveTo(7, -4);
  ctx.lineTo(2.5, 0.5);
  ctx.stroke();

  // Subtle crack line across glass
  ctx.strokeStyle = 'rgba(226, 232, 240, 0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, -8);
  ctx.lineTo(2, -3);
  ctx.lineTo(-1, 5);
  ctx.stroke();

  // Occasional animated short-circuit cyan/amber spark
  const sparkPhase = (timeSec * 2.4 + (x + y) * 0.01) % 2.2;
  if (sparkPhase < 0.28) {
    const st = sparkPhase / 0.28;
    ctx.strokeStyle = '#FACC15';
    ctx.lineWidth = 1.8;
    ctx.globalAlpha = 1 - st;
    ctx.beginPath();
    ctx.moveTo(-12, -14);
    ctx.lineTo(-17 - st * 6, -19 - st * 5);
    ctx.moveTo(-11, -15);
    ctx.lineTo(-14 - st * 4, -22 - st * 6);
    ctx.stroke();
  }

  ctx.restore();
}
