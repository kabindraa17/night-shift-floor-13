import type { ArenaBlueprint, GhostWord, MapProp, WhiteboardWordView } from '@ns13/shared';
import { isReducedMotion } from '../../settings/settings';
import { hash, hashString } from './palette';

type Ctx = CanvasRenderingContext2D;

const KNOCK_MS = 900;
const KNOCK_GAP_MS = 240;

/** A wiped white panel standing up from the board, with the word scrawled in red marker. */
function drawWord(ctx: Ctx, board: MapProp, word: GhostWord): void {
  const seed = hashString(board.id + word);
  ctx.save();
  ctx.translate(board.x + board.width / 2, board.y + board.height / 2 - 12);
  ctx.font = '900 19px "Marker Felt", "Comic Sans MS", "Segoe Print", cursive';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const letters = [...word];
  const widths = letters.map(l => ctx.measureText(l).width + 1.5);
  const textW = widths.reduce((a, b) => a + b, 0);
  const w = Math.max(textW + 20, Math.min(board.width, 120));

  ctx.fillStyle = '#F1F5F9';
  ctx.strokeStyle = '#98A3B3';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(-w / 2, -16, w, 32, 4);
  ctx.fill();
  ctx.stroke();
  // Smears left by whatever was wiped off
  ctx.fillStyle = 'rgba(100, 116, 139, 0.14)';
  ctx.fillRect(-w / 2 + 6, -9, w * 0.6, 5);
  ctx.fillRect(-w / 2 + w * 0.3, 5, w * 0.55, 4);

  ctx.fillStyle = '#B91C1C';
  let x = -textW / 2;
  letters.forEach((letter, i) => {
    ctx.save();
    ctx.translate(x + widths[i] / 2, (hash(seed + i) - 0.5) * 5);
    ctx.rotate((hash(seed + i * 7 + 3) - 0.5) * 0.3);
    ctx.fillText(letter, 0, 0);
    ctx.restore();
    x += widths[i];
  });
  // Marker drips
  ctx.strokeStyle = 'rgba(185, 28, 28, 0.7)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (let i = 0; i < 2; i++) {
    const dx = (hash(seed + 40 + i) - 0.5) * textW * 0.8;
    ctx.moveTo(dx, 7);
    ctx.lineTo(dx, 10 + hash(seed + 50 + i) * 4);
  }
  ctx.stroke();
  ctx.restore();
}

/** Draw entries for the depth-sorted layer, each just in front of its whiteboard. */
export function whiteboardWords(
  ctx: Ctx,
  arena: ArenaBlueprint,
  words: readonly WhiteboardWordView[]
): Array<{ sortY: number; draw: () => void }> {
  return words.flatMap(({ propId, word }) => {
    const board = arena.props.find(p => p.id === propId);
    return board ? [{ sortY: board.y + board.height + 0.1, draw: () => drawWord(ctx, board, word) }] : [];
  });
}

/** One pale ripple per rap, spreading from the doorway. */
export function drawKnock(ctx: Ctx, x: number, y: number, ageMs: number): void {
  if (ageMs < 0 || ageMs >= KNOCK_MS) return;
  ctx.save();
  ctx.lineWidth = 3;
  if (isReducedMotion()) {
    ctx.strokeStyle = `rgba(199, 210, 254, ${(0.6 * (1 - ageMs / KNOCK_MS)).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(x, y, 34, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    for (let i = 0; i < 3; i++) {
      const t = (ageMs - i * KNOCK_GAP_MS) / (KNOCK_MS - 2 * KNOCK_GAP_MS);
      if (t < 0 || t >= 1) continue;
      ctx.strokeStyle = `rgba(199, 210, 254, ${(0.75 * (1 - t)).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(x, y, 12 + t * 46, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.restore();
}
