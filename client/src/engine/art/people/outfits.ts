import { shade } from './rig';
import type { Torso } from './torso';
import type { OutfitKind } from './types';

/** Details painted onto the chest and back. The torso is already filled and set as the clip. */
type Detail = (t: Torso, facing: { front: boolean; back: boolean }) => void;

const REFLECT = '#E5E7EB';

/** V of shirt showing under a collar. */
function collar(t: Torso, hex: string, width: number, drop: number): void {
  t.patch([[-width, t.top + 1.5], [0, t.top - drop], [width, t.top + 1.5]], hex);
}

function belt(t: Torso, hex: string, buckle: string, front: boolean): void {
  t.band(t.waist - 2.4, hex, 2.4);
  if (front) t.button(0, t.waist - 2.6, 1.2, buckle);
}

export const DETAILS: Record<OutfitKind, Detail> = {
  scrubs(t, { front }) {
    const { look, main } = t.rig;
    if (!front) return;
    collar(t, look.skin, 3.4, 5);
    // Stethoscope
    t.seam([[-3.6, t.top + 1], [-3.2, t.top - 4], [-1.6, t.top - 8]], '#334155', 1.2);
    t.seam([[3.6, t.top + 1], [3.4, t.top - 6]], '#334155', 1.2);
    t.button(-1.4, t.top - 8.6, 1.5, look.accent);
    t.seam([[2, t.waist + 0.8], [5.4, t.waist + 0.8]], shade(shade(main)), 1);
  },
  hoodie(t, { front, back }) {
    const { look, main } = t.rig;
    if (back) {
      t.patch([[-6, t.top + 2], [-5, t.top - 5], [0, t.top - 7.5], [5, t.top - 5], [6, t.top + 2]], shade(main), -1);
      return;
    }
    if (!front) return;
    t.patch([[-4.6, t.top + 1.5], [0, t.top - 3.4], [4.6, t.top + 1.5]], look.under);
    t.seam([[-1.9, t.top - 1.6], [-2.1, t.top - 6]], look.accent, 0.9);
    t.seam([[1.9, t.top - 1.6], [2.1, t.top - 6.6]], look.accent, 0.9);
    t.patch([[-4.6, t.hem + 2], [-3.4, t.waist + 1.4], [3.4, t.waist + 1.4], [4.6, t.hem + 2]], shade(main));
  },
  work_jacket(t, { front, back }) {
    const { look, main } = t.rig;
    if (front) {
      collar(t, look.under, 3, 5);
      t.seam([[0, t.top - 5], [0, t.hem - 3]], shade(shade(main)), 1);
      t.patch([[2, t.top - 6], [5.4, t.top - 6], [5.4, t.top - 9], [2, t.top - 9]], shade(main));
    }
    if (back) t.seam([[-6, t.top - 4.5], [6, t.top - 4.5]], shade(main), 1.2, -1);
    t.band(t.hem + 0.6, '#78350F', 2.6);
    if (front) t.button(0, t.hem + 0.2, 1.3, look.accent);
  },
  uniform(t, { front, back }) {
    const { look, main } = t.rig;
    if (front) {
      collar(t, '#DBEAFE', 3, 3.4);
      t.seam([[0, t.top - 1.5], [0, t.waist - 1]], look.under, 2.2);
      t.button(4.2, t.top - 5.6, 1.7, look.accent);
      t.patch([[-6, t.top - 5], [-3, t.top - 5], [-3, t.top - 7.8], [-6, t.top - 7.8]], shade(main));
    }
    if (back) t.seam([[0, t.top - 3], [0, t.waist]], shade(main), 1, -1);
    belt(t, '#0F172A', look.accent, front);
  },
  blazer(t, { front, back }) {
    const { look, main } = t.rig;
    if (front) {
      collar(t, look.under, 4, 9);
      t.seam([[-4.2, t.top + 1], [0, t.top - 9], [0, t.hem - 3]], shade(shade(main)), 1.1);
      t.seam([[4.2, t.top + 1], [0, t.top - 9]], shade(shade(main)), 1.1);
      t.button(4.2, t.top - 6, 1.2, look.accent);
    }
    if (back) t.seam([[0, t.waist], [0, t.hem - 3]], shade(shade(main)), 1, -1);
  },
  overalls(t, { front, back }) {
    const { look, main } = t.rig;
    // Everything above the bib is the shirt
    const side: 1 | -1 = back ? -1 : 1;
    const bib = t.top - (back ? 6 : 4.4);
    t.patch([[-14, t.top + 3], [-14, bib - 4], [-5, bib - 3], [-4.4, bib], [4.4, bib], [5, bib - 3], [14, bib - 4], [14, t.top + 3]], look.under, side);
    for (const s of [-1, 1]) t.seam([[s * 3.8, bib - 1], [s * 4.4, t.top + 2]], main, 2.4, side);
    if (front) {
      t.button(-3.8, bib - 0.8, 1, look.accent);
      t.button(3.8, bib - 0.8, 1, look.accent);
      t.patch([[-2.8, bib - 2.6], [2.8, bib - 2.6], [2.4, bib - 6], [-2.4, bib - 6]], shade(main));
    }
  },
  dress(t, { front }) {
    const { look, main } = t.rig;
    if (front) {
      collar(t, look.skin, 4, 5);
      t.seam([[-4.4, t.top + 1], [2.4, t.waist]], shade(main), 1.1);
    }
    t.band(t.waist - 0.5, look.accent, 1.9);
    for (const s of [-4, 1, 5]) t.seam([[s * 0.7, t.waist - 3], [s * 1.5, t.hem - 3]], shade(main), 1);
  },
  coveralls(t, { front, back }) {
    const { look, main } = t.rig;
    if (front) {
      collar(t, look.under, 3, 3.6);
      t.seam([[0, t.top - 3.6], [0, t.hem - 3]], '#CBD5E1', 1.1);
      t.patch([[2.6, t.top - 5], [6.4, t.top - 5], [6.4, t.top - 7.6], [2.6, t.top - 7.6]], look.accent);
    }
    if (back) t.seam([[-6, t.top - 5], [6, t.top - 5]], shade(main), 1.2, -1);
    t.band(t.waist - 1.6, shade(shade(main)), 1.5);
  },
  bellhop(t, { front }) {
    const { look } = t.rig;
    if (front) {
      t.seam([[-3.4, t.top + 0.8], [0, t.top - 1], [3.4, t.top + 0.8]], look.accent, 1.8);
      for (const h of [4, 7.2, 10.4]) {
        t.button(-2.9 + h * 0.08, t.top - h, 1.05, look.accent);
        t.button(2.9 - h * 0.08, t.top - h, 1.05, look.accent);
      }
    }
    t.band(t.hem + 0.4, look.accent, 1.5);
  },
  puffer(t, { front }) {
    const { look, main } = t.rig;
    for (let h = t.top - 4; h > t.hem; h -= 3.4) t.band(h, shade(main), 1.1);
    if (!front) return;
    t.seam([[0, t.top + 1], [0, t.hem - 3]], look.under, 1.3);
    // Strap of the delivery bag, on the chest only
    t.seam([[-6.5, t.top], [6.5, t.waist - 1]], look.under, 2);
  },
  chef_jacket(t, { front, back }) {
    const { look, main } = t.rig;
    if (front) {
      t.patch([[-3.8, t.top + 1.6], [0, t.top - 4.2], [3.8, t.top + 1.6]], look.accent);
      t.seam([[-3.6, t.top - 1], [-3.2, t.waist - 1]], shade(main), 1);
      for (const h of [5, 8.2, 11.2]) {
        t.button(-1.9, t.top - h, 0.95, look.under);
        t.button(1.9, t.top - h, 0.95, look.under);
      }
    }
    if (back) t.seam([[0, t.top - 1], [0, t.waist]], shade(main), 1, -1);
    t.band(t.waist - 2, look.under, 1.7);
  },
  fire_coat(t, { front }) {
    const { look } = t.rig;
    for (const h of [t.top - 8.4, t.hem + 2.6]) {
      t.band(h, look.accent, 3);
      t.band(h, REFLECT, 1.1);
    }
    if (front) {
      t.seam([[0, t.top + 1], [0, t.hem - 3]], look.under, 1.3);
      t.seam([[-4, t.top + 0.6], [0, t.top - 1.4], [4, t.top + 0.6]], look.under, 2);
    }
  },
  tabard(t, { front }) {
    const { look, main } = t.rig;
    if (front) {
      collar(t, look.skin, 3, 2.6);
      t.patch([[-5, t.waist - 2], [5, t.waist - 2], [4.4, t.hem + 0.6], [-4.4, t.hem + 0.6]], look.under);
      t.seam([[0, t.waist - 2], [0, t.hem + 0.6]], shade(main), 1);
    }
    t.band(t.waist, look.accent, 1.8);
  },
  raincoat(t, { front, back }) {
    const { look, main } = t.rig;
    if (front) {
      t.seam([[0, t.top + 1], [0, t.hem - 3]], shade(shade(main)), 1.1);
      for (const h of [5, 10, 15]) {
        t.seam([[-1.8, t.top - h], [1.8, t.top - h]], look.accent, 1.3);
      }
      for (const s of [-1, 1]) t.seam([[s * 4, t.waist - 3], [s * 7.4, t.waist - 3]], shade(shade(main)), 1.1);
    }
    if (back) t.seam([[-8, t.top - 6], [0, t.top - 7.5], [8, t.top - 6]], shade(shade(main)), 1.1, -1);
  },
  cardigan(t, { front }) {
    const { look } = t.rig;
    if (front) {
      t.patch([[-3.4, t.top + 1.5], [-2.2, t.waist], [-2.4, t.hem - 4], [2.4, t.hem - 4], [2.2, t.waist], [3.4, t.top + 1.5]], look.under);
    }
    // Scarf
    t.band(t.top - 0.8, look.accent, 3);
    if (front) t.seam([[-2.6, t.top - 1], [-3, t.waist + 1]], look.accent, 2.4);
  },
  apron_dress(t, { front, back }) {
    const { look } = t.rig;
    if (front) {
      collar(t, look.under, 3.6, 2.4);
      t.patch(
        [[-3, t.top - 4], [3, t.top - 4], [3.4, t.waist], [6, t.waist - 1], [6.4, t.hem + 1.4], [-6.4, t.hem + 1.4], [-6, t.waist - 1], [-3.4, t.waist]],
        look.under
      );
    }
    t.band(t.waist - 0.4, look.under, 1.7);
    if (back) {
      t.seam([[-3.4, t.waist - 3], [0, t.waist], [3.4, t.waist - 3]], look.under, 1.8, -1);
    }
  }
};
