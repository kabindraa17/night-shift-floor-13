import type { ShiftBotId } from '@ns13/shared';
import { isReducedMotion } from '../../../settings/settings';
import { drawLooseHeadwear } from './head';
import { drawPerson } from './person';
import { sprawledPose } from './pose';
import { drawDroppedProp } from './props';
import { Rig, type Ctx } from './rig';

const FRONT = Math.PI / 2;
const LYING = Math.PI / 2 - 0.15;

const PAPERS = [
  { x: -27, y: 8, rot: -0.35 },
  { x: 23, y: -17, rot: 0.42 },
  { x: -4, y: 21, rot: -0.2 }
] as const;

function drawPapers(ctx: Ctx, spread: number, hop: number): void {
  for (const p of PAPERS) {
    ctx.save();
    ctx.translate(p.x * spread, p.y * spread - hop * 10);
    ctx.rotate(p.rot + (1 - spread) * 1.6);
    ctx.fillStyle = '#CBD5E1';
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.2;
    ctx.fillRect(-4.5, -5.5, 9, 11);
    ctx.strokeRect(-4.5, -5.5, 9, 11);
    ctx.fillStyle = '#94A3B8';
    ctx.fillRect(-3, -2.6, 6, 1.2);
    ctx.fillRect(-3, 0.4, 4.4, 1.2);
    ctx.restore();
  }
}

/** A torch lying at the canvas origin, still on, so a body can be spotted from across a dark room. */
export function drawFallenTorch(ctx: Ctx, timeSec: number): void {
  // Now and then the battery stutters
  const dim = !isReducedMotion() && (timeSec * 0.7) % 3 < 0.09 ? 0.35 : 1;
  ctx.save();
  ctx.rotate(0.12);
  ctx.fillStyle = `rgba(254, 243, 199, ${0.13 * dim})`;
  for (const [length, spread] of [[34, 13], [25, 9], [15, 5.5]] as const) {
    ctx.beginPath();
    ctx.moveTo(4, -1.6);
    ctx.lineTo(length, -spread);
    ctx.quadraticCurveTo(length + spread * 0.7, 0, length, spread);
    ctx.lineTo(4, 1.6);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#334155';
  ctx.strokeStyle = '#0B0F19';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-6, -2, 10, 4, 1.4);
  ctx.stroke();
  ctx.fill();
  ctx.fillStyle = dim < 1 ? '#A8A29E' : '#FEF3C7';
  ctx.beginPath();
  ctx.ellipse(4.4, 0, 1.4, 2.6, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fill();
  ctx.restore();
}

/**
 * Someone lying on the floor with their eyes shut inside a chalk outline. No wounds: the outline,
 * the lost hat and the torch left on say what happened. `fall` runs from 0 to 1 as they go down.
 */
export function drawDowned(ctx: Ctx, botId: ShiftBotId, timeSec: number, fall: number, knockAngle: number): void {
  const t = isReducedMotion() ? 1 : Math.max(0, Math.min(1, fall));
  const eased = 1 - (1 - t) ** 3;
  const hop = Math.sin(t * Math.PI);
  const slide = (1 - eased) * -22;

  ctx.save();
  ctx.translate(Math.cos(knockAngle) * slide, Math.sin(knockAngle) * slide);

  ctx.fillStyle = 'rgba(2, 6, 23, 0.5)';
  ctx.beginPath();
  ctx.ellipse(0, 5, 31 * (0.6 + 0.4 * eased), 14 * (0.7 + 0.3 * eased), 0, 0, Math.PI * 2);
  ctx.fill();
  drawPapers(ctx, eased, hop);

  const lie = (tint: 'none' | 'chalk' | 'gap' | 'flash', trace = 0) => {
    ctx.save();
    ctx.translate(0, -hop * 18);
    ctx.rotate(eased * LYING);
    drawPerson(ctx, botId, { angle: FRONT, tint, trace }, sprawledPose);
    ctx.restore();
  };
  if (t >= 1) {
    lie('chalk', 7.5);
    lie('gap', 4.4);
  }
  lie(t < 0.24 ? 'flash' : 'none');

  const rig = new Rig(ctx, botId, FRONT, 0);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (rig.look.headwear !== 'none' && rig.look.headwear !== 'hood') {
    ctx.save();
    ctx.translate(30 * eased, -12 * eased - hop * 16);
    ctx.rotate(0.5 * eased);
    drawLooseHeadwear(rig);
    ctx.restore();
  }
  ctx.save();
  if (rig.look.prop === 'mop' || rig.look.prop === 'squeegee') {
    // Long poles fall flat above the body
    ctx.translate(-26 * eased, -19 * eased - hop * 12);
    ctx.rotate(1.42 * eased);
  } else {
    ctx.translate(-20 * eased, -15 * eased - hop * 12);
    ctx.rotate(-0.4 * eased);
  }
  drawDroppedProp(rig);
  ctx.restore();
  if (t > 0.5) {
    // Clear of the outstretched hand
    ctx.translate(17, 20);
    drawFallenTorch(ctx, timeSec);
  }
  ctx.restore();
}
