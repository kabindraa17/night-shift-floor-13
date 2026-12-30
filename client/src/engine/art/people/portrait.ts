import type { ShiftBotId } from '@ns13/shared';
import { drawFaded, drawPerson } from './person';
import { uprightPose } from './pose';
import { Rig, type Ctx } from './rig';

/** Turned slightly to one side, which shows the face and the outline of the hair or hat. */
const ANGLE = 1.12;
/** From this size down the picture is cropped to face and shoulders. */
const BUST_PX = 44;
/** From this size up the whole body fits. */
const FULL_PX = 72;

/** Draws a character into a square. Small pictures move in on the face so it stays readable. */
export function drawPortrait(ctx: Ctx, botId: ShiftBotId, size: number, dead: boolean): void {
  const full = Math.max(0, Math.min(1, (size - BUST_PX) / (FULL_PX - BUST_PX)));
  const rig = new Rig(ctx, botId, ANGLE, 0);
  const headY = 16 - rig.headH;
  const units = 33 + (56 - 33) * full;
  const middle = headY + (-7.5 - headY) * full;
  const scale = size / units;
  ctx.save();
  ctx.translate(size / 2, size / 2);
  ctx.scale(scale, scale);
  ctx.translate(-0.6, -middle);
  const figure = (layer: Ctx) =>
    drawPerson(layer, botId, { angle: ANGLE, tint: dead ? 'ghost' : 'none' }, r => ({
      ...uprightPose(r, ANGLE, null, 0),
      torch: false,
      rightHand: [r.look.shoulders + 1.4, 1.2, r.hipH + 0.6],
      mistPhase: dead ? 0.8 : null
    }));
  if (dead) drawFaded(ctx, 0.74, figure);
  else figure(ctx);
  ctx.restore();
}
