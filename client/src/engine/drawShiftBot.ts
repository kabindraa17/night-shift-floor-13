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
 * Modular 7-layer Shift-Bot renderer:
 * 1) Ground shadow -> 2) Oscillating feet -> 3) Bouncing/tilting rounded-cube chassis
 * -> 4) Aim-parallax visor screen & unique glyph -> 5) Top silhouette accessory
 * -> 6) Rotating flashlight hand OR glowing blue CCTV tablet -> 7) Overhead name pill.
 */
export function drawShiftBot(ctx: CanvasRenderingContext2D, opts: DrawShiftBotOptions): void {
  const { player, timeSec, shieldedForViewer = false, hideNamePill = false } = opts;
  const effectiveBotId: ShiftBotId = player.disguisedAsBotId ?? player.botId;
  const effectiveName = player.disguisedName ?? player.name;
  const profile = SHIFT_BOT_MAP[effectiveBotId];

  const isGhost = !player.alive;
  const speed = Math.hypot(player.vx, player.vy);
  const walking = speed > 10 && !player.watchingCctv;
  const walkCycle = timeSec * 12;
  const bob = isGhost
    ? Math.sin(timeSec * 3.8) * 4.5 + 5
    : walking
      ? Math.abs(Math.sin(walkCycle)) * 4.2
      : Math.sin(timeSec * 2.4) * 0.8;
  const tilt = walking && !isGhost ? Math.sin(walkCycle) * 0.08 : 0;
  const squashX = walking && !isGhost ? 1 + Math.sin(walkCycle * 2) * 0.045 : 1;
  const squashY = walking && !isGhost ? 1 - Math.sin(walkCycle * 2) * 0.045 : 1;
  const footOffset = walking ? Math.sin(walkCycle) * 5.2 : 0;
  const aimX = Math.cos(player.aimAngle);
  const aimY = Math.sin(player.aimAngle);

  ctx.save();
  ctx.translate(player.x, player.y);

  if (isGhost) {
    ctx.globalAlpha = 0.48;
  } else if (!player.connected) {
    ctx.globalAlpha = 0.45;
  }

  // Layer 1: Ground shadow
  ctx.fillStyle = isGhost ? 'rgba(34, 211, 238, 0.22)' : 'rgba(0, 0, 0, 0.45)';
  ctx.beginPath();
  ctx.ellipse(0, PLAYER_RADIUS - 1, PLAYER_RADIUS * 0.92, 6.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Layer 2: Oscillating feet (omitted for hovering Ghosts)
  if (!isGhost) {
    ctx.fillStyle = '#0B0F19';
    ctx.beginPath();
    ctx.roundRect(-11, 10 + footOffset * 0.55, 8, 7.5, 3);
    ctx.roundRect(3, 10 - footOffset * 0.55, 8, 7.5, 3);
    ctx.fill();
  }

  // Subtle local player ground beacon ring so you never lose yourself in crowds
  if (player.isLocal && !hideNamePill) {
    ctx.strokeStyle = isGhost ? 'rgba(34, 211, 238, 0.5)' : 'rgba(6, 182, 212, 0.42)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, PLAYER_RADIUS - 1, 21, 9, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.save();
  ctx.translate(0, -bob);
  ctx.rotate(tilt);
  ctx.scale(squashX, squashY);

  // Optional Medic Shield emerald rim pulse (visible only to Medic)
  if (shieldedForViewer && !isGhost) {
    const pulse = 0.5 + 0.5 * Math.sin(timeSec * 5);
    ctx.strokeStyle = `rgba(16, 185, 129, ${(0.45 + pulse * 0.45).toFixed(2)})`;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.roundRect(-21, -23, 42, 40, 12);
    ctx.stroke();
  }

  // Layer 3: Rounded-cube Shift-Bot chassis
  ctx.fillStyle = isGhost ? '#22D3EE' : profile.chassisColor;
  ctx.strokeStyle = '#0B0F19';
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.roundRect(-16, -18, 32, 30, 9);
  ctx.fill();
  ctx.stroke();

  // Subtle top bevel sheen
  ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.beginPath();
  ctx.roundRect(-13, -15, 26, 6, 4);
  ctx.fill();

  // Layer 4: Aim-parallax visor screen & unique mascot glyph
  const vx = aimX * 2.8;
  const vy = aimY * 2.0;
  ctx.fillStyle = '#0B1220';
  ctx.beginPath();
  ctx.roundRect(-11.5 + vx, -11.5 + vy, 23, 14, 4.5);
  ctx.fill();

  // Visor glass top reflection
  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.beginPath();
  ctx.roundRect(-9.5 + vx, -10.2 + vy, 16, 3.2, 2);
  ctx.fill();

  drawVisorGlyph(ctx, profile.visorGlyph, vx, -4.5 + vy);

  // Layer 5: Top silhouette accessory
  drawAccessory(ctx, profile.accessory, timeSec);

  // Layer 6: Glowing blue CCTV tablet when watching cameras OR rotating flashlight hand
  if (player.watchingCctv && !isGhost) {
    ctx.save();
    ctx.fillStyle = '#0EA5E9';
    ctx.shadowColor = '#38BDF8';
    ctx.shadowBlur = 12;
    ctx.strokeStyle = '#0B0F19';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-9, 3, 18, 12, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#E0F2FE';
    ctx.fillRect(-6, 6, 12, 6);
    ctx.restore();
  } else if (!isGhost) {
    const hx = aimX * 19;
    const hy = aimY * 14;
    ctx.fillStyle = '#CBD5E1';
    ctx.strokeStyle = '#0B0F19';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(hx, hy, 4.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();

  // Layer 7: Overhead name pill
  if (!hideNamePill) {
    ctx.font = '700 11px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    const label = player.isHost && !player.disguisedName ? `★ ${effectiveName}` : effectiveName;
    const tw = ctx.measureText(label).width;
    const isAlly = player.allyForViewer;
    ctx.fillStyle = isAlly
      ? 'rgba(244, 63, 94, 0.28)'
      : player.isLocal
        ? 'rgba(6, 182, 212, 0.28)'
        : 'rgba(11, 15, 25, 0.8)';
    ctx.strokeStyle = isAlly
      ? '#F43F5E'
      : player.isLocal
        ? 'rgba(6, 182, 212, 0.85)'
        : 'rgba(148, 163, 184, 0.28)';
    ctx.lineWidth = isAlly ? 1.5 : 1;
    ctx.beginPath();
    ctx.roundRect(-tw / 2 - 7, -47, tw + 14, 17, 6);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = isGhost
      ? '#A5F3FC'
      : isAlly
        ? '#FDA4AF'
        : player.isLocal
          ? '#ECFEFF'
          : '#E2E8F0';
    ctx.fillText(label, 0, -35);
  }

  ctx.restore();
}

/**
 * Tipped-over downed Shift-Bot with scattered office papers and crimson X_X visor.
 */
export function drawDownedBot(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  botId: ShiftBotId
): void {
  const profile = SHIFT_BOT_MAP[botId];
  ctx.save();
  ctx.translate(x, y);

  // Scattered white office papers
  ctx.fillStyle = '#E2E8F0';
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 1;
  const papers = [
    { px: -22, py: 8, rot: -0.35 },
    { px: 19, py: -11, rot: 0.42 },
    { px: 14, py: 14, rot: -0.2 }
  ];
  for (const p of papers) {
    ctx.save();
    ctx.translate(p.px, p.py);
    ctx.rotate(p.rot);
    ctx.fillRect(-5, -6, 10, 12);
    ctx.strokeRect(-5, -6, 10, 12);
    ctx.restore();
  }

  // Tipped-over chassis
  ctx.rotate(Math.PI / 2 - 0.15);
  ctx.fillStyle = profile.chassisColor;
  ctx.strokeStyle = '#0B0F19';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.roundRect(-16, -15, 32, 30, 9);
  ctx.fill();
  ctx.stroke();

  // Crimson X_X visor
  ctx.fillStyle = '#0B1220';
  ctx.beginPath();
  ctx.roundRect(-11, -8, 22, 13, 4);
  ctx.fill();

  ctx.strokeStyle = '#F43F5E';
  ctx.lineWidth = 2;
  ctx.beginPath();
  // Left X
  ctx.moveTo(-7, -4);
  ctx.lineTo(-2.5, 0.5);
  ctx.moveTo(-2.5, -4);
  ctx.lineTo(-7, 0.5);
  // Right X
  ctx.moveTo(2.5, -4);
  ctx.lineTo(7, 0.5);
  ctx.moveTo(7, -4);
  ctx.lineTo(2.5, 0.5);
  ctx.stroke();

  ctx.restore();
}
