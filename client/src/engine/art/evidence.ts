import type { EvidenceKind, EvidencePickupView } from '@ns13/shared';
import { isReducedMotion } from '../../settings/settings';

type Ctx = CanvasRenderingContext2D;

export const EVIDENCE_COLORS: Record<EvidenceKind, string> = {
  badge_log: '#FCD34D',
  cctv_still: '#67E8F9',
  footprint_cast: '#FDBA74'
};

function drawGlyph(ctx: Ctx, kind: EvidenceKind): void {
  ctx.fillStyle = '#0B0F19';
  if (kind === 'badge_log') {
    ctx.fillRect(-6, -5, 5, 6);
    ctx.fillRect(1, -5, 5, 1.8);
    ctx.fillRect(1, -1.5, 5, 1.8);
    ctx.fillRect(-6, 3.4, 12, 1.8);
  } else if (kind === 'cctv_still') {
    ctx.fillRect(-7, -5, 14, 8);
    ctx.fillStyle = '#E2E8F0';
    ctx.beginPath();
    ctx.arc(0, -1, 2.6, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.ellipse(-3, 2, 2.2, 4, -0.2, 0, Math.PI * 2);
    ctx.ellipse(3, -2, 2.2, 4, 0.2, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Glowing evidence on the floor. Drawn under the darkness mask, so it never shows through the dark. */
export function drawEvidence(ctx: Ctx, items: readonly EvidencePickupView[], timeSec: number): void {
  const calm = isReducedMotion();
  for (const item of items) {
    const color = EVIDENCE_COLORS[item.kind];
    const wave = calm ? 0.5 : 0.5 + 0.5 * Math.sin(timeSec * 3.2 + item.x);
    ctx.save();
    ctx.translate(item.x, item.y);
    const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 30);
    glow.addColorStop(0, color);
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.globalAlpha = 0.3 + 0.25 * wave;
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, 30, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalAlpha = 1;
    ctx.translate(0, calm ? 0 : -2 * wave);
    ctx.fillStyle = color;
    ctx.strokeStyle = '#0B0F19';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-11, -9, 22, 18, 3);
    ctx.fill();
    ctx.stroke();
    drawGlyph(ctx, item.kind);
    ctx.restore();
  }
}
