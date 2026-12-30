import { mix, shade, type Rig } from './rig';
import type { HairKind } from './types';

/** The middle of the head on the canvas, and points on or around the skull. */
export class Skull {
  readonly cx: number;
  readonly cy: number;

  constructor(readonly rig: Rig, floorY: number) {
    this.cx = rig.x(0, 1);
    this.cy = floorY - rig.headH + rig.near(0, 1) * 0.4;
  }

  at(s: number, f: number, h: number): [x: number, y: number] {
    return [this.cx + this.rig.x(s, f), this.cy + this.rig.near(s, f) * 0.4 - h];
  }
}

interface Lock {
  at: readonly [side: number, forward: number, height: number];
  rx: number;
  ry: number;
}

interface HairStyle {
  /** How far the hairline comes down over the forehead. */
  fringe: number;
  /** How much of each cheek the hair covers. */
  sides: number;
  /** Volume outside the skull. Each lump is drawn behind or in front of the head as it turns. */
  locks: readonly Lock[];
}

const RING = (count: number, radius: number, h: number, r: number, from = 0.5): Lock[] =>
  Array.from({ length: count }, (_, i) => {
    // Spread around the back half of the head, from ear to ear
    const a = Math.PI * (from + ((2 - from * 2) * i) / (count - 1));
    return { at: [Math.sin(a) * radius, Math.cos(a) * radius, h] as const, rx: r, ry: r };
  });

export const HAIR: Record<HairKind, HairStyle> = {
  short: { fringe: 0, sides: 0, locks: [] },
  pixie: {
    fringe: 1.8, sides: 0.8,
    locks: [{ at: [4.4, 1.4, 6.6], rx: 4, ry: 3 }, { at: [-2.4, 0.6, 7.8], rx: 4.6, ry: 2.8 }, { at: [0, -3.4, 1], rx: 7.2, ry: 7 }]
  },
  swept: { fringe: -0.6, sides: 0, locks: [{ at: [2.4, 2.4, 7.2], rx: 5.2, ry: 2.8 }, { at: [-2.4, 0, 7.2], rx: 4.6, ry: 2.4 }] },
  bun: { fringe: 0.2, sides: 0.4, locks: [{ at: [0, -5.6, 7.4], rx: 4.5, ry: 4.2 }] },
  bob: {
    fringe: 2.4, sides: 1.2,
    locks: [{ at: [6.4, -0.6, -3], rx: 3.2, ry: 6 }, { at: [-6.4, -0.6, -3], rx: 3.2, ry: 6 }, { at: [0, -4.4, -2.4], rx: 7, ry: 7.2 }]
  },
  long: {
    fringe: 0.6, sides: 1.3,
    locks: [{ at: [6.2, -1.4, -6], rx: 3, ry: 8.4 }, { at: [-6.2, -1.4, -6], rx: 3, ry: 8.4 }, { at: [0, -4.6, -5], rx: 7, ry: 9.4 }]
  },
  braid: { fringe: 0.4, sides: 0.7, locks: [{ at: [0, -6.6, -2], rx: 3.3, ry: 3.4 }, { at: [0.6, -7.8, -6.4], rx: 3, ry: 3.2 }, { at: [1.2, -8.2, -10.6], rx: 2.7, ry: 3 }, { at: [1.6, -8.2, -14.2], rx: 2, ry: 2.8 }] },
  ponytail: { fringe: 0.8, sides: 0.5, locks: [{ at: [0, -7.6, 5.4], rx: 3.4, ry: 3 }, { at: [0, -10.6, 1.6], rx: 3.2, ry: 5 }, { at: [0, -11.4, -3.6], rx: 2.2, ry: 4.2 }] },
  curly: { fringe: 1.2, sides: 0.9, locks: [...RING(6, 7, 0.4, 3.1, 0.42), ...RING(5, 6.4, -3.6, 2.8, 0.55)] },
  afro: { fringe: 0.4, sides: 0.6, locks: [{ at: [0, -2.4, 4.6], rx: 12, ry: 10.8 }] },
  locs: { fringe: 0.6, sides: 0.9, locks: [...RING(7, 6.8, -5, 1.9, 0.5), ...RING(7, 7, -8.6, 1.8, 0.5), ...RING(5, 6, -12, 1.7, 0.66)] },
  balding: { fringe: -3, sides: 0.3, locks: [{ at: [6.8, -1.6, -1.4], rx: 2.4, ry: 3.4 }, { at: [-6.8, -1.6, -1.4], rx: 2.4, ry: 3.4 }] }
};

/**
 * Hair outside the skull. The parts on the near side are outlined before the head is drawn and
 * filled after it, so the outline follows the whole hairdo and never cuts across the head.
 */
export function drawLocks(skull: Skull, part: 'behind' | 'outline' | 'front'): void {
  const { rig } = skull;
  const { ctx } = rig;
  const color = rig.look.hairColor;
  const shown = HAIR[rig.look.hair].locks.filter(l => rig.near(l.at[0], l.at[1]) > 0.8 === (part !== 'behind'));
  if (!shown.length) return;
  const trace = (grow: number) => {
    ctx.beginPath();
    for (const { at, rx, ry } of shown) {
      const [x, y] = skull.at(...at);
      ctx.moveTo(x + rx + grow, y);
      ctx.ellipse(x, y, rx + grow, ry + grow, 0, 0, Math.PI * 2);
    }
  };
  trace(0);
  if (part !== 'front') {
    rig.outline(1.4);
    rig.fill(mix(color, '#0B1020', 0.14));
    return;
  }
  // A thin darker edge separates a bun or a braid from the hair under it
  rig.fill(shade(color));
  trace(-0.7);
  rig.fill(color);
}
