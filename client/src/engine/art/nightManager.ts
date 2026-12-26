import type { ManagerMode, NightManagerView } from '@ns13/shared';
import { isReducedMotion } from '../../settings/settings';

type Ctx = CanvasRenderingContext2D;

const FADE_MS = 420;
/** Further than this between two snapshots is a new appearance, not a step. */
const JUMP_PX = 160;
export const LURE_MS = 1000;

const GLOW: Record<ManagerMode, string> = {
  dormant: '148, 163, 184',
  roam: '148, 163, 184',
  investigate: '251, 191, 36',
  hunt: '244, 63, 94'
};

/** A tall suit with nothing where the face should be. The origin is on the floor between its feet. */
function drawFigure(ctx: Ctx, mode: ManagerMode, facing: number, timeSec: number, stride: number): void {
  const calm = isReducedMotion();
  const hunting = mode === 'hunt';
  const sway = calm ? 0 : Math.sin(timeSec * 1.3) * 1.6;
  const jitter = hunting && !calm ? Math.sin(timeSec * 47) * 1.1 : 0;
  const step = calm ? 0 : Math.sin(stride) * 5;
  const lean = Math.cos(facing) * (hunting ? 9 : 3);
  const headTilt = mode === 'investigate' ? 0.32 * (calm ? 1 : Math.sin(timeSec * 1.7)) : hunting ? 0 : 0.12;

  const glow = ctx.createRadialGradient(0, -44, 6, 0, -44, 74);
  glow.addColorStop(0, `rgba(${GLOW[mode]}, ${hunting ? 0.34 : 0.16})`);
  glow.addColorStop(1, `rgba(${GLOW[mode]}, 0)`);
  ctx.fillStyle = glow;
  ctx.fillRect(-76, -120, 152, 152);

  ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
  ctx.beginPath();
  ctx.ellipse(0, 0, 22, 8, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Legs, far too long
  ctx.strokeStyle = '#090C14';
  ctx.lineWidth = 7;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 4, -44);
    ctx.lineTo(side * 6 + step * side, -1);
    ctx.stroke();
  }

  const shoulder = { x: lean * 0.7 + sway + jitter, y: -84 };

  // Arms reach forward on the hunt, and otherwise hang past the knees
  ctx.strokeStyle = '#0B0F1A';
  ctx.lineWidth = 6;
  for (const side of [-1, 1]) {
    const hand = hunting
      ? {
          x: shoulder.x + Math.cos(facing) * 34 + side * 7,
          y: shoulder.y + 20 + Math.sin(facing) * 16 + (calm ? 0 : Math.sin(timeSec * 9 + side) * 3)
        }
      : { x: side * 17 + sway, y: -26 - step * side * 0.5 };
    ctx.beginPath();
    ctx.moveTo(shoulder.x + side * 12, shoulder.y + 4);
    ctx.quadraticCurveTo(side * 21 + lean, -56, hand.x, hand.y);
    ctx.stroke();
    ctx.save();
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 1.7;
    const reach = hunting ? facing : Math.PI / 2;
    for (let f = -1; f <= 1; f++) {
      ctx.beginPath();
      ctx.moveTo(hand.x, hand.y);
      ctx.lineTo(hand.x + Math.cos(reach + f * 0.35) * 10, hand.y + Math.sin(reach + f * 0.35) * 10);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Jacket
  ctx.fillStyle = '#111827';
  ctx.strokeStyle = '#030509';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(shoulder.x - 15, shoulder.y + 3);
  ctx.quadraticCurveTo(shoulder.x, shoulder.y - 7, shoulder.x + 15, shoulder.y + 3);
  ctx.lineTo(10, -38);
  ctx.lineTo(-10, -38);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Shirt and tie
  ctx.fillStyle = '#E2E8F0';
  ctx.beginPath();
  ctx.moveTo(shoulder.x - 5, shoulder.y - 1);
  ctx.lineTo(shoulder.x + 5, shoulder.y - 1);
  ctx.lineTo(shoulder.x * 0.6, -60);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = hunting ? '#F43F5E' : '#7F1D1D';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(shoulder.x, shoulder.y);
  ctx.lineTo(shoulder.x * 0.5, -58);
  ctx.stroke();

  // Head: smooth and blank
  ctx.save();
  ctx.translate(shoulder.x + lean * 0.3, shoulder.y - 6);
  ctx.rotate(headTilt);
  const face = ctx.createLinearGradient(-9, 0, 9, 0);
  face.addColorStop(0, '#94A3B8');
  face.addColorStop(0.5, '#F1F5F9');
  face.addColorStop(1, '#94A3B8');
  ctx.fillStyle = face;
  ctx.strokeStyle = '#030509';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.ellipse(0, -12, 9, hunting ? 14.5 : 12.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Two faint hollows where eyes might have been
  ctx.fillStyle = `rgba(15, 23, 42, ${hunting ? 0.42 : 0.16})`;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(side * 3.6 + Math.cos(facing) * 1.5, -13, 2, hunting ? 3.6 : 2.4, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** Eases the figure between snapshots and fades it in and out of view. */
export class NightManagerSprite {
  private shown: NightManagerView | null = null;
  private alpha = 0;
  private stride = 0;
  private lastMs = 0;

  items(ctx: Ctx, view: NightManagerView | null, nowMs: number): Array<{ sortY: number; draw: () => void }> {
    const dtMs = Math.max(0, Math.min(100, nowMs - this.lastMs));
    this.lastMs = nowMs;
    if (view) {
      const prev = this.shown;
      if (!prev || this.alpha <= 0 || Math.hypot(view.x - prev.x, view.y - prev.y) > JUMP_PX) {
        this.shown = { ...view };
      } else {
        const k = 1 - Math.exp(-dtMs / 70);
        const dx = (view.x - prev.x) * k;
        const dy = (view.y - prev.y) * k;
        this.stride += Math.hypot(dx, dy) * 0.09;
        const turn = Math.atan2(Math.sin(view.angle - prev.angle), Math.cos(view.angle - prev.angle));
        this.shown = { x: prev.x + dx, y: prev.y + dy, angle: prev.angle + turn * k, mode: view.mode };
      }
    }
    this.alpha = Math.max(0, Math.min(1, this.alpha + (view ? dtMs : -dtMs) / FADE_MS));
    const s = this.shown;
    if (!s || this.alpha <= 0) return [];
    return [
      {
        sortY: s.y + 14,
        draw: () => {
          ctx.save();
          ctx.globalAlpha = this.alpha;
          ctx.translate(s.x, s.y + 16);
          drawFigure(ctx, s.mode, s.angle, nowMs / 1000, this.stride);
          ctx.restore();
        }
      }
    ];
  }
}

/** Darkness closing in from the screen edges, beating with the heart. */
export function drawDreadEdge(ctx: Ctx, width: number, height: number, dread: number, nowMs: number): void {
  if (dread <= 0) return;
  const beat = isReducedMotion() ? 0.5 : Math.max(0, Math.sin((nowMs / heartbeatMs(dread)) * Math.PI * 2)) ** 3;
  const strength = dread * (0.72 + 0.28 * beat);
  ctx.save();
  const g = ctx.createRadialGradient(
    width / 2,
    height / 2,
    Math.min(width, height) * (0.5 - 0.24 * strength),
    width / 2,
    height / 2,
    Math.hypot(width, height) / 2
  );
  g.addColorStop(0, 'rgba(8, 2, 6, 0)');
  g.addColorStop(0.7, `rgba(16, 2, 8, ${(0.5 * strength).toFixed(3)})`);
  g.addColorStop(1, `rgba(4, 0, 3, ${(0.94 * strength).toFixed(3)})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();
}

/** Time between heartbeats: slow at the edge of hearing, racing up close. */
export function heartbeatMs(dread: number): number {
  return 1250 - 750 * dread;
}

/** Ripples of a ringing phone. It marks a sound, so it shows above the darkness. */
export function drawLure(ctx: Ctx, x: number, y: number, ageMs: number): void {
  if (ageMs < 0 || ageMs >= LURE_MS) return;
  const t = ageMs / LURE_MS;
  ctx.save();
  ctx.lineWidth = 3;
  for (let i = 0; i < 3; i++) {
    const r = isReducedMotion() ? 18 + i * 16 : 14 + ((t * 2 + i / 3) % 1) * 62;
    ctx.strokeStyle = `rgba(251, 191, 36, ${(0.7 * (1 - t) * (1 - r / 90)).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}
