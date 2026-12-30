import type { RoomZone, Vec2 } from '@ns13/shared';
import { isReducedMotion } from '../../settings/settings';

type Ctx = CanvasRenderingContext2D;

/** Proof that someone just developed a photo: the room turns red and the wet print hangs up to dry. */
export function drawDarkroomProof(ctx: Ctx, room: RoomZone, at: Vec2, timeSec: number): void {
  const calm = isReducedMotion();
  const pulse = calm ? 1 : 0.9 + Math.sin(timeSec * 2.2) * 0.1;
  const sway = calm ? 0 : Math.sin(timeSec * 2.6) * 0.07;

  ctx.save();
  ctx.beginPath();
  ctx.rect(room.x, room.y, room.width, room.height);
  ctx.clip();
  const reach = Math.hypot(room.width, room.height) * 0.85;
  const glow = ctx.createRadialGradient(at.x, at.y - 90, 10, at.x, at.y - 90, reach);
  glow.addColorStop(0, `rgba(255, 60, 40, ${(0.62 * pulse).toFixed(3)})`);
  glow.addColorStop(0.45, `rgba(200, 16, 24, ${(0.42 * pulse).toFixed(3)})`);
  glow.addColorStop(1, `rgba(140, 6, 18, ${(0.26 * pulse).toFixed(3)})`);
  ctx.fillStyle = glow;
  ctx.fillRect(room.x, room.y, room.width, room.height);
  ctx.restore();

  // Hung high enough to clear the name of whoever is standing at the console
  ctx.save();
  ctx.translate(at.x, at.y - 40);

  // Lamp
  ctx.fillStyle = '#1F2937';
  ctx.strokeStyle = '#0B0F19';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-9, -70, 18, 8, 3);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#FF4B3A';
  ctx.shadowColor = '#FF2A1A';
  ctx.shadowBlur = 22 * pulse;
  ctx.beginPath();
  ctx.arc(0, -58, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.shadowBlur = 0;

  // Drying line with two prints, so the proof does not rest on colour alone
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-44, -44);
  ctx.quadraticCurveTo(0, -36, 44, -44);
  ctx.stroke();
  for (const x of [-24, 24]) {
    ctx.save();
    ctx.translate(x, -41);
    ctx.rotate(sway * Math.sign(x));
    ctx.fillStyle = '#FFF7ED';
    ctx.strokeStyle = '#0B0F19';
    ctx.lineWidth = 1.5;
    ctx.fillRect(-11, 2, 22, 18);
    ctx.strokeRect(-11, 2, 22, 18);
    ctx.fillStyle = '#292524';
    ctx.fillRect(-8, 5, 16, 10);
    // The same faceless figure as in the photo
    ctx.fillStyle = '#FFF7ED';
    ctx.beginPath();
    ctx.ellipse(0, 9, 1.8, 2.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FBBF24';
    ctx.fillRect(-1.5, -2, 3, 6);
    ctx.restore();
  }
  ctx.restore();
}
