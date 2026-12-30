import { FLOOR_Y, shade, type Rig } from './rig';
import type { BodyPoint, PropKind } from './types';

type Hold = 'hang' | 'chest' | 'ahead' | 'pole';

const HOLDS: Record<PropKind, Hold> = {
  clipboard: 'chest',
  laptop: 'chest',
  cable: 'hang',
  radio: 'ahead',
  coffee: 'ahead',
  watering_can: 'hang',
  microphone: 'ahead',
  wrench: 'hang',
  suitcase: 'hang',
  squeegee: 'pole',
  parcel: 'chest',
  ladle: 'ahead',
  extinguisher: 'hang',
  mop: 'pole',
  lantern: 'hang',
  files: 'chest',
  toolbox: 'hang',
  towels: 'chest'
};

/** Where the left hand goes to carry this person's prop. `swing` follows the walk, -1 to 1. */
export function carryHand(rig: Rig, prop: PropKind, swing: number): BodyPoint {
  const { look, hipH } = rig;
  const out = look.shoulders;
  switch (HOLDS[prop]) {
    case 'hang':
      return [-(out + 3), swing * 2.4, hipH + 1.4];
    case 'chest':
      return [-3.6, 8.6, hipH + 3.6 + swing * 0.3];
    case 'ahead':
      return [-(out - 1), 6.6 + swing, hipH + 5.2];
    case 'pole':
      return [-(out + 4.6), 2.6 + swing * 0.8, hipH + 6];
  }
}

/** A flat card or box whose width follows the way they face. */
function box(rig: Rig, x: number, y: number, w: number, h: number, hex: string, r = 1): void {
  rig.ctx.beginPath();
  rig.ctx.roundRect(x - w / 2, y - h / 2, w, h, r);
  rig.inked(hex, 1.2);
}

function bar(rig: Rig, x: number, y: number, w: number, h: number, hex: string): void {
  rig.ctx.beginPath();
  rig.ctx.rect(x - w / 2, y - h / 2, w, h);
  rig.fill(hex);
}

function pole(rig: Rig, x: number, bottom: number, top: number, hex: string): void {
  rig.ctx.beginPath();
  rig.ctx.moveTo(x, bottom);
  rig.ctx.lineTo(x, top);
  rig.limb(hex, 1.9, 1.1);
}

type Draw = (rig: Rig, x: number, y: number, hand: BodyPoint) => void;

const DRAW: Record<PropKind, Draw> = {
  clipboard(rig, x, y) {
    const w = rig.span(8.6, 2.6);
    box(rig, x, y - 1.6, w, 11, '#A16207');
    bar(rig, x, y - 1.2, w * 0.8, 8.4, '#F8FAFC');
    if (w < 5) return;
    for (const dy of [-3.4, -1.2, 1]) bar(rig, x - w * 0.06, y + dy, w * 0.52, 0.8, '#94A3B8');
    bar(rig, x, y - 6.6, w * 0.4, 1.8, '#CBD5E1');
  },
  laptop(rig, x, y) {
    const w = rig.span(11.5, 3);
    box(rig, x, y - 0.6, w, 8, '#475569', 1.4);
    if (w > 6) rig.dot(x, y - 0.8, 1.1, '#E2E8F0');
  },
  cable(rig, x, y) {
    const { ctx } = rig;
    const rx = rig.span(3.2, 5);
    ctx.beginPath();
    ctx.ellipse(x, y + 4.4, rx, 5, 0, 0, Math.PI * 2);
    rig.limb('#EF4444', 3, 1.2);
    ctx.beginPath();
    ctx.ellipse(x, y + 4.4, rx, 5, 0, 0, Math.PI * 2);
    rig.line('#7F1D1D', 0.8);
  },
  radio(rig, x, y) {
    pole(rig, x + 1.4, y - 4, y - 9.4, '#475569');
    box(rig, x, y - 1.6, 5, 7.4, '#1F2937', 1.2);
    bar(rig, x, y - 3.2, 3, 1.5, '#86EFAC');
  },
  coffee(rig, x, y) {
    const { ctx } = rig;
    ctx.beginPath();
    ctx.moveTo(x - 2.8, y - 5.4);
    ctx.lineTo(x + 2.8, y - 5.4);
    ctx.lineTo(x + 2.1, y + 2.4);
    ctx.lineTo(x - 2.1, y + 2.4);
    ctx.closePath();
    rig.inked('#F8FAFC', 1.2);
    bar(rig, x, y - 1.6, 4.8, 3, '#B45309');
    box(rig, x, y - 6, 6.4, 1.5, '#78350F', 0.7);
  },
  watering_can(rig, x, y) {
    const { ctx } = rig;
    const dir = Math.abs(rig.fx) > 0.3 ? Math.sign(rig.fx) : 1;
    ctx.beginPath();
    ctx.moveTo(x + dir * 3, y + 9);
    ctx.lineTo(x + dir * 9.6, y + 2.6);
    rig.limb('#94A3B8', 1.8, 1.2);
    rig.blob(x + dir * 10, y + 2.2, 1.6, 2.2, dir * 0.7);
    rig.inked('#CBD5E1', 1);
    ctx.beginPath();
    ctx.arc(x, y + 4, 3.6, Math.PI, Math.PI * 2);
    rig.limb('#94A3B8', 1.4, 1);
    box(rig, x, y + 7.6, 8.4, 7, '#94A3B8', 1.6);
    bar(rig, x - 2.4, y + 7.6, 1.4, 5, '#CBD5E1');
  },
  microphone(rig, x, y) {
    pole(rig, x, y + 2, y - 5, '#334155');
    rig.dot(x, y - 6.4, 4, '#0B0F19');
    rig.dot(x, y - 6.4, 2.8, '#CBD5E1');
    rig.dot(x - 0.8, y - 7.2, 0.9, '#FFFFFF');
  },
  wrench(rig, x, y) {
    const { ctx } = rig;
    pole(rig, x, y - 4, y + 7, '#94A3B8');
    ctx.beginPath();
    ctx.arc(x, y + 9, 3, Math.PI * 0.78, Math.PI * 2.22);
    rig.limb('#CBD5E1', 2.2, 1.2);
  },
  suitcase(rig, x, y) {
    const { ctx } = rig;
    const w = rig.span(4.4, 11.5);
    ctx.beginPath();
    ctx.arc(x, y + 1.6, 2, Math.PI, Math.PI * 2);
    rig.limb('#78350F', 1.4, 1);
    box(rig, x, y + 6.4, Math.max(6, w), 8.6, '#B7793F', 1.4);
    if (w > 6) for (const side of [-1, 1]) bar(rig, x + side * w * 0.3, y + 6.4, 1.3, 8.4, '#78350F');
    bar(rig, x, y + 4.4, 1.8, 1.4, '#FBBF24');
  },
  squeegee(rig, x, _y, hand) {
    const floor = rig.y(hand[0], hand[1], 0);
    pole(rig, x, floor - 1, floor - 38, '#CBD5E1');
    box(rig, x, floor - 39, rig.span(11, 4), 2.6, '#FDE047', 0.8);
    bar(rig, x, floor - 41, rig.span(10, 3), 1.4, '#1F2937');
  },
  parcel(rig, x, y) {
    const { ctx } = rig;
    const w = rig.span(13, 9.6);
    ctx.beginPath();
    ctx.rect(x - w / 2, y - 7, w, 3.4);
    rig.inked('#E3B778', 1.2);
    ctx.beginPath();
    ctx.rect(x - w / 2, y - 3.6, w, 7.4);
    rig.inked('#C08A4A', 1.2);
    bar(rig, x, y - 1.6, 2.2, 10.8, '#F5DEB3');
    bar(rig, x - w * 0.28, y + 1.4, 3, 2.2, '#F8FAFC');
  },
  ladle(rig, x, y) {
    pole(rig, x, y + 3, y - 9, '#CBD5E1');
    rig.blob(x + 0.6, y - 11, 3.6, 2.8);
    rig.inked('#E2E8F0', 1.2);
    rig.blob(x + 0.8, y - 11.4, 2.3, 1.5);
    rig.fill('#64748B');
  },
  extinguisher(rig, x, y) {
    const { ctx } = rig;
    ctx.beginPath();
    ctx.moveTo(x + 1, y + 1);
    ctx.quadraticCurveTo(x + 6.4, y + 2, x + 4.4, y + 9);
    rig.limb('#1F2937', 1.4, 0.8);
    box(rig, x, y + 7, 6, 11, '#EF4444', 2.6);
    bar(rig, x, y + 7.4, 5.2, 3, '#F8FAFC');
    box(rig, x, y + 0.6, 4.2, 2, '#334155', 0.8);
  },
  mop(rig, x, _y, hand) {
    const { ctx } = rig;
    const floor = rig.y(hand[0], hand[1], 0);
    pole(rig, x, floor - 5, floor - 39, '#D6A35C');
    ctx.beginPath();
    ctx.moveTo(x - 1.8, floor - 7);
    ctx.quadraticCurveTo(x - 6, floor - 3, x - 5.6, floor + 1.4);
    ctx.quadraticCurveTo(x, floor + 3, x + 5.6, floor + 1.4);
    ctx.quadraticCurveTo(x + 6, floor - 3, x + 1.8, floor - 7);
    ctx.closePath();
    rig.inked('#F1F5F9', 1.2);
    ctx.beginPath();
    for (const dx of [-2.6, 0, 2.6]) {
      ctx.moveTo(x + dx * 0.4, floor - 5);
      ctx.lineTo(x + dx, floor + 1.4);
    }
    rig.line('#94A3B8', 0.9);
  },
  lantern(rig, x, y) {
    const { ctx } = rig;
    ctx.beginPath();
    ctx.arc(x, y + 3.4, 2.8, Math.PI, Math.PI * 2);
    rig.limb('#64748B', 1.2, 0.9);
    box(rig, x, y + 4, 5.6, 2, '#475569', 0.8);
    box(rig, x, y + 8, 5.4, 6, '#FEF3C7', 1.4);
    rig.blob(x, y + 8.2, 1.4, 2);
    rig.fill('#F59E0B');
    box(rig, x, y + 11.6, 6.6, 2, '#475569', 0.8);
  },
  files(rig, x, y) {
    const w = rig.span(10.5, 7);
    const colors = ['#FCA5A5', '#F8FAFC', '#93C5FD', '#FCD34D'];
    colors.forEach((hex, i) => box(rig, x + (i % 2 ? 0.7 : -0.4), y + 2.4 - i * 2.7, w, 2.7, hex, 0.6));
  },
  toolbox(rig, x, y) {
    const { ctx } = rig;
    const w = Math.max(8, rig.span(6, 13));
    ctx.beginPath();
    ctx.moveTo(x - w * 0.24, y + 3);
    ctx.lineTo(x - w * 0.2, y + 0.4);
    ctx.lineTo(x + w * 0.2, y + 0.4);
    ctx.lineTo(x + w * 0.24, y + 3);
    rig.limb('#CBD5E1', 1.3, 0.9);
    box(rig, x, y + 7, w, 7.4, '#2563EB', 1);
    bar(rig, x, y + 4.8, w, 1.4, '#1E3A8A');
    bar(rig, x, y + 5.6, 2, 2.4, '#FDE047');
  },
  towels(rig, x, y) {
    const w = rig.span(12, 8);
    const colors = ['#F8FAFC', shade('#7DD3FC'), '#F8FAFC'];
    colors.forEach((hex, i) => box(rig, x, y + 1.8 - i * 3.5, w - i * 0.5, 3.6, hex, 1.7));
  }
};

export function drawHeldProp(rig: Rig, hand: BodyPoint): void {
  DRAW[rig.look.prop](rig, rig.x(hand[0], hand[1]), rig.y(hand[0], hand[1], hand[2]), hand);
}

/** The prop lying where it was dropped. */
export function drawDroppedProp(rig: Rig): void {
  DRAW[rig.look.prop](rig, 0, 0, [0, 0, FLOOR_Y]);
}

/** Small torch pointing the way they face. */
export function drawTorch(rig: Rig, hand: BodyPoint): void {
  const { ctx } = rig;
  const [s, f, h] = hand;
  const x = rig.x(s, f);
  const y = rig.y(s, f, h);
  const tx = rig.x(s, f + 6.4);
  const ty = rig.y(s, f + 6.4, h) + rig.fy * 0.8;
  ctx.beginPath();
  ctx.moveTo(x - (tx - x) * 0.4, y - (ty - y) * 0.4);
  ctx.lineTo(tx, ty);
  rig.limb('#475569', 3, 1.2);
  // Seen from behind, the lens is hidden by the torch itself
  if (rig.fy < -0.5) return;
  rig.blob(tx, ty, rig.span(2.9, 1.3), 2.8);
  rig.inked('#475569', 1.1);
  rig.blob(tx, ty, rig.span(2, 0.9), 1.9);
  rig.fill('#FEF08A');
}
