import { EMOTES, SOCIAL_CONSTANTS, type EmoteId } from '@ns13/shared';
import { isReducedMotion } from '../../settings/settings';
import { hash } from './palette';

type Ctx = CanvasRenderingContext2D;

const GLYPHS = new Map(EMOTES.map(e => [e.id, e.glyph]));
const POP_MS = 220;
export const HAUNT_MS = SOCIAL_CONSTANTS.HAUNT_FLICKER_SEC * 1000;

/** Speech bubble above a player. `ageMs` drives the pop-in and the fade at the end. */
export function drawEmoteBubble(ctx: Ctx, x: number, y: number, emote: EmoteId, ageMs: number): void {
  const glyph = GLYPHS.get(emote);
  if (!glyph) return;
  const u = Math.min(1, ageMs / POP_MS) - 1;
  // Overshoots slightly, then settles at 1
  const scale = Math.max(0.01, 1 + 2.7 * u ** 3 + 1.7 * u ** 2);
  const leftMs = SOCIAL_CONSTANTS.EMOTE_DURATION_SEC * 1000 - ageMs;
  ctx.save();
  ctx.globalAlpha = Math.max(0.25, Math.min(1, leftMs / 250));
  ctx.translate(x, y - 56 + Math.sin(ageMs / 320) * 1.5);
  ctx.scale(scale, scale);
  ctx.fillStyle = '#F8FAFC';
  ctx.strokeStyle = '#0B0F19';
  ctx.lineWidth = 2.6;
  ctx.lineJoin = 'round';
  // Circle with a small tail pointing at the speaker
  ctx.beginPath();
  ctx.arc(0, -19, 17, Math.PI * 0.62, Math.PI * 2.38);
  ctx.lineTo(0, 5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.font = '20px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#0B0F19';
  ctx.fillText(glyph, 0, -18);
  ctx.restore();
}

/**
 * Cold light bursting and stuttering where a ghost haunts. It only adds light on top of the
 * finished frame, so it can never uncover anything the darkness mask is hiding.
 */
export function drawHaunt(ctx: Ctx, x: number, y: number, ageMs: number): void {
  const t = ageMs / HAUNT_MS;
  if (t < 0 || t >= 1) return;
  // Reduced motion gets one soft glow that fades, with no flashing
  const stutter = isReducedMotion() ? 0.5 : hash(Math.floor(ageMs / 70)) > 0.4 ? 1 : 0.25;
  const a = (1 - t) * stutter;
  const r = SOCIAL_CONSTANTS.HAUNT_RADIUS;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(196, 230, 255, ${(0.42 * a).toFixed(3)})`);
  g.addColorStop(0.35, `rgba(129, 140, 248, ${(0.18 * a).toFixed(3)})`);
  g.addColorStop(1, 'rgba(99, 102, 241, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);

  // Wisps spiralling up and out
  ctx.lineCap = 'round';
  ctx.strokeStyle = `rgba(199, 210, 254, ${(0.6 * (1 - t)).toFixed(3)})`;
  ctx.lineWidth = 3.4 * (1 - t) + 0.6;
  for (let i = 0; i < 7; i++) {
    const base = (i / 7) * Math.PI * 2 + t * 2.4;
    ctx.beginPath();
    for (let k = 0; k <= 6; k++) {
      const d = (18 + t * 78) * (0.45 + k * 0.11);
      ctx.lineTo(x + Math.cos(base + k * 0.17) * d, y + Math.sin(base + k * 0.17) * d * 0.7 - t * 34);
    }
    ctx.stroke();
  }
  ctx.restore();
}
