import type { ShiftBotId } from '@ns13/shared';
import { drawArm, drawLegs, drawMist, drawTorso } from './body';
import { drawBehindHead, drawHead } from './head';
import { drawHeldProp, drawTorch } from './props';
import { Rig, type Ctx } from './rig';
import type { PersonPose, TintKind } from './types';

export interface PersonOptions {
  angle: number;
  breath?: number;
  tint?: TintKind;
  trace?: number;
}

/**
 * Draws one person around the canvas origin, which is the middle of their collision circle.
 * `pose` gets the rig so that hands can be placed for this body's size.
 */
export function drawPerson(ctx: Ctx, botId: ShiftBotId, opts: PersonOptions, pose: (rig: Rig) => PersonPose): void {
  const rig = new Rig(ctx, botId, opts.angle, opts.breath ?? 0, opts.tint, opts.trace);
  const p = pose(rig);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const arm = (side: 1 | -1) => () => {
    const hand = side > 0 ? p.rightHand : p.leftHand;
    if (side < 0 && p.prop) drawHeldProp(rig, hand);
    // Pointed at us, the lens is in front of the fingers
    const torch = side > 0 && p.torch;
    if (torch && rig.fy <= 0.3) drawTorch(rig, hand);
    drawArm(rig, side, hand);
    if (torch && rig.fy > 0.3) drawTorch(rig, hand);
  };
  const arms = ([-1, 1] as const).map(side => {
    const hand = side > 0 ? p.rightHand : p.leftHand;
    const near = rig.near(side * rig.look.shoulders * 0.5 + hand[0] * 0.5, hand[1]);
    return { near, high: hand[2] > rig.shoulderH, draw: arm(side) };
  });
  arms.sort((a, b) => a.near - b.near);

  for (const a of arms) if (a.near < -1.5) a.draw();
  drawBehindHead(rig, p);
  if (p.mistPhase === null) drawLegs(rig, p);
  else drawMist(rig, p.mistPhase);
  drawTorso(rig, p);
  for (const a of arms) if (a.near >= -1.5 && !a.high) a.draw();
  drawHead(rig, p);
  for (const a of arms) if (a.near >= -1.5 && a.high) a.draw();
  ctx.restore();
}

const BOX = 128;
let scratch: HTMLCanvasElement | null = null;

/**
 * Draws a see-through figure as one flat layer. Drawing the parts straight on with a low alpha
 * would show the legs through the coat and the skull through the hat.
 */
export function drawFaded(ctx: Ctx, alpha: number, draw: (ctx: Ctx) => void): void {
  const m = ctx.getTransform();
  const scale = Math.max(1, Math.hypot(m.a, m.b));
  const px = Math.ceil(BOX * scale);
  scratch ??= document.createElement('canvas');
  if (scratch.width < px) scratch.width = scratch.height = px;
  const layer = scratch.getContext('2d');
  if (!layer) return;
  layer.setTransform(1, 0, 0, 1, 0, 0);
  layer.clearRect(0, 0, px, px);
  layer.setTransform(scale, 0, 0, scale, px / 2, px / 2);
  draw(layer);
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.drawImage(scratch, 0, 0, px, px, -px / scale / 2, -px / scale / 2, px / scale, px / scale);
  ctx.restore();
}
