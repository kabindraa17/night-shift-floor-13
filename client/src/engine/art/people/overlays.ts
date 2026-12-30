import type { RenderedPlayer } from '../../Interpolator';
import type { Ctx } from './rig';

/** Loose capsule around a whole person, used by both kinds of shield. */
function capsule(ctx: Ctx, grow: number): void {
  ctx.beginPath();
  ctx.ellipse(0, -6, 20 + grow, 29 + grow, 0, 0, Math.PI * 2);
}

/** Short protection after spawning. Everyone sees it. */
export function drawSpawnShield(ctx: Ctx, pulse: number): void {
  ctx.save();
  ctx.strokeStyle = `rgba(56, 189, 248, ${(0.5 + pulse * 0.4).toFixed(2)})`;
  ctx.fillStyle = `rgba(56, 189, 248, ${(0.08 + pulse * 0.08).toFixed(2)})`;
  ctx.lineWidth = 2.4;
  ctx.setLineDash([6, 4]);
  capsule(ctx, 3);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/** The Medic's shield. Only the Medic sees it. */
export function drawMedicShield(ctx: Ctx, pulse: number): void {
  ctx.strokeStyle = `rgba(16, 185, 129, ${(0.45 + pulse * 0.45).toFixed(2)})`;
  ctx.lineWidth = 3.4;
  capsule(ctx, 0);
  ctx.stroke();
}

/** Marks the local player on the floor, so nobody loses themselves in a crowd. */
export function drawLocalRing(ctx: Ctx, y: number, ghost: boolean): void {
  ctx.strokeStyle = ghost ? 'rgba(34, 211, 238, 0.52)' : 'rgba(6, 182, 212, 0.55)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.ellipse(0, y, 22, 9.5, 0, 0, Math.PI * 2);
  ctx.stroke();
}

/** Bead of sweat while a meltdown or blackout is on. */
export function drawSweat(ctx: Ctx, side: number, drop: number): void {
  ctx.fillStyle = '#38BDF8';
  ctx.strokeStyle = '#0B0F19';
  ctx.lineWidth = 1.2;
  const x = side * 12;
  const y = -22 + drop * 8;
  ctx.beginPath();
  ctx.moveTo(x, y - 3.6);
  ctx.quadraticCurveTo(x + 2.8, y, x, y + 2);
  ctx.quadraticCurveTo(x - 2.8, y, x, y - 3.6);
  ctx.fill();
  ctx.stroke();
}

/** Small readout beside someone working at a console. Amber while repairing sabotage. */
export function drawTaskReadout(ctx: Ctx, side: number, timeSec: number, repair: boolean, calm: boolean): void {
  const t = calm ? 0 : timeSec;
  const x = side * 25;
  const y = -4 + Math.sin(t * 6.5) * 1.2;
  ctx.save();
  ctx.fillStyle = repair ? 'rgba(245, 158, 11, 0.2)' : 'rgba(34, 211, 238, 0.2)';
  ctx.beginPath();
  ctx.moveTo(side * 11, 2);
  ctx.lineTo(x - side * 8, y - 8);
  ctx.lineTo(x - side * 8, y + 6);
  ctx.closePath();
  ctx.fill();
  ctx.translate(x, y);
  ctx.fillStyle = repair ? 'rgba(69, 26, 3, 0.9)' : 'rgba(8, 47, 73, 0.9)';
  ctx.strokeStyle = repair ? '#F59E0B' : '#22D3EE';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(-10, -9, 20, 15, 2.5);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = repair ? '#FDE68A' : '#A5F3FC';
  ctx.fillRect(-7, -6, 6 + (Math.sin(t * 8.2) + 1) * 4, 2);
  ctx.fillRect(-7, -2.4, 5 + (Math.cos(t * 6.4) + 1) * 4.4, 2);
  ctx.fillStyle = '#10B981';
  ctx.fillRect(-7, 1.4, calm ? 9 : (timeSec * 13) % 14, 2.2);
  ctx.restore();
}

/** Tablet held up in both hands while watching the cameras. */
export function drawCameraTablet(ctx: Ctx, x: number, y: number): void {
  ctx.fillStyle = 'rgba(56, 189, 248, 0.22)';
  ctx.beginPath();
  ctx.ellipse(x, y - 3, 15, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#0EA5E9';
  ctx.strokeStyle = '#0B0F19';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x - 8.5, y - 6, 17, 11, 2);
  ctx.stroke();
  ctx.fill();
  ctx.fillStyle = '#E0F2FE';
  ctx.fillRect(x - 6.3, y - 4, 12.6, 7);
}

/** Bright sweep of a takedown or a stun. `t` is 0 to 1. */
export function drawStrike(ctx: Ctx, angle: number, t: number, accent: string): void {
  ctx.save();
  ctx.rotate(angle);
  ctx.globalAlpha *= Math.max(0, 1 - Math.max(0, t - 0.55) / 0.45);
  ctx.fillStyle = accent;
  ctx.shadowColor = accent;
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

export function drawNamePill(ctx: Ctx, player: RenderedPlayer): void {
  const ghost = !player.alive;
  const ally = player.allyForViewer;
  const name = player.disguisedName ?? player.name;
  const label = player.isHost && !player.disguisedName ? `★ ${name}` : name;
  ctx.font = '800 11px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  const width = ctx.measureText(label).width + 14;
  ctx.fillStyle = ally ? 'rgba(244, 63, 94, 0.32)' : player.isLocal ? 'rgba(6, 182, 212, 0.3)' : 'rgba(11, 15, 25, 0.84)';
  ctx.strokeStyle = ally ? '#F43F5E' : player.isLocal ? 'rgba(6, 182, 212, 0.88)' : 'rgba(148, 163, 184, 0.32)';
  ctx.lineWidth = ally ? 1.6 : 1.1;
  ctx.beginPath();
  ctx.roundRect(-width / 2, -48, width, 17, 6);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = ghost ? '#A5F3FC' : ally ? '#FDA4AF' : player.isLocal ? '#ECFEFF' : '#E2E8F0';
  ctx.fillText(label, 0, -36);
}
