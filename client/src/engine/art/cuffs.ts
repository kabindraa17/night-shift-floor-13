import { NIGHT_CONSTANTS, type PunishmentView, type Vec2 } from '@ns13/shared';
import type { RenderedPlayer } from '../Interpolator';

const LINK_PX = 9;
/** Hand height above a player's position. */
const HAND_Y = -4;

/** The server's end points lag what is drawn, so each end sticks to the player standing there. */
function anchorAt(end: Vec2, players: readonly RenderedPlayer[], taken: RenderedPlayer | null) {
  let best: RenderedPlayer | null = null;
  let bestDist = 45;
  for (const p of players) {
    if (!p.alive || p.inShaft || p === taken) continue;
    const d = Math.hypot(p.x - end.x, p.y - end.y);
    if (d < bestDist) {
      bestDist = d;
      best = p;
    }
  }
  return { player: best, x: best?.x ?? end.x, y: (best?.y ?? end.y) + HAND_Y };
}

/** Chain between two handcuffed players: it sags when slack and pulls straight when taut. */
export function drawCuffs(
  ctx: CanvasRenderingContext2D,
  link: PunishmentView['cuffLink'],
  players: readonly RenderedPlayer[]
): void {
  if (!link) return;
  const a = anchorAt(link.a, players, null);
  const b = anchorAt(link.b, players, a.player);
  const dist = Math.hypot(b.x - a.x, b.y - a.y);
  if (dist < 6) return;
  const sag = Math.max(0, 1 - dist / NIGHT_CONSTANTS.CUFF_LENGTH) * 26;
  const at = (t: number): Vec2 => ({
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t + 4 * sag * t * (1 - t)
  });

  ctx.save();
  const count = Math.max(2, Math.round((dist + sag) / LINK_PX));
  for (let i = 0; i < count; i++) {
    const from = at(i / count);
    const to = at((i + 1) / count);
    ctx.save();
    ctx.translate((from.x + to.x) / 2, (from.y + to.y) / 2);
    ctx.rotate(Math.atan2(to.y - from.y, to.x - from.x));
    // Every other link is seen from its side
    const height = i % 2 === 0 ? 3.2 : 1.1;
    for (const [color, width] of [['#0B0F19', 4.2], ['#CBD5E1', 1.9]] as const) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.ellipse(0, 0, LINK_PX * 0.62, height, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }
  for (const end of [a, b]) {
    if (!end.player) continue;
    for (const [color, width] of [['#0B0F19', 5.4], ['#FBBF24', 2.6]] as const) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.arc(end.x, end.y, 6.5, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.restore();
}
