import type { ArenaBlueprint, Vec2 } from '@ns13/shared';

/** How closely a push must point at a linked vent, as a cosine: about 80 degrees either side. */
const MIN_ALIGNMENT = 0.17;

const CARDINALS = [
  { glyph: '↑', x: 0, y: -1 },
  { glyph: '↓', x: 0, y: 1 },
  { glyph: '←', x: -1, y: 0 },
  { glyph: '→', x: 1, y: 0 }
] as const;

function alignment(from: Vec2, to: Vec2, push: Vec2): number {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.hypot(dx, dy) * Math.hypot(push.x, push.y);
  return len === 0 ? -1 : (dx * push.x + dy * push.y) / len;
}

/** The linked vent that lies closest to the direction pushed, or null if none lies that way. */
export function ventInDirection(shafts: ArenaBlueprint['shafts'], fromId: string, push: Vec2): string | null {
  const from = shafts.find(s => s.id === fromId);
  if (!from) return null;
  let best: string | null = null;
  let bestAlignment = MIN_ALIGNMENT;
  for (const id of from.linksTo) {
    const to = shafts.find(s => s.id === id);
    if (!to) continue;
    const a = alignment(from, to, push);
    if (a > bestAlignment) {
      bestAlignment = a;
      best = id;
    }
  }
  return best;
}

/** The arrow to show beside a linked vent: the plainest direction that really leads there. */
export function ventArrow(shafts: ArenaBlueprint['shafts'], fromId: string, toId: string): string {
  const from = shafts.find(s => s.id === fromId);
  const to = shafts.find(s => s.id === toId);
  if (!from || !to) return '';
  const leading = CARDINALS.filter(c => ventInDirection(shafts, fromId, c) === toId);
  leading.sort((a, b) => alignment(from, to, b) - alignment(from, to, a));
  return leading[0]?.glyph ?? '';
}
