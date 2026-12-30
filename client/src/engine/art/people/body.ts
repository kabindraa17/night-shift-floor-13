import { DETAILS } from './outfits';
import { FLOOR_Y, shade, type Rig } from './rig';
import { CUTS, Torso } from './torso';
import type { BodyPoint, PersonPose } from './types';

const SIDES = [-1, 1] as const;
type Side = (typeof SIDES)[number];

/** Outfits whose legs are the wearer's own skin rather than trousers. */
const BARE_LEGS = new Set(['dress']);
/** Work boots reach further up than shoes. */
const BOOTS = new Set(['fire_coat', 'raincoat', 'work_jacket', 'overalls']);

export function walkFoot(rig: Rig, side: Side, walk: number | null): BodyPoint {
  const stand = rig.look.shoulders * 0.42;
  if (walk === null) return [side * stand, 0, 0];
  const phase = walk + (side > 0 ? 0 : Math.PI);
  return [side * stand * 0.85, Math.sin(phase) * 6.4, Math.max(0, Math.cos(phase)) * 3.2];
}

export function drawLegs(rig: Rig, pose: PersonPose): void {
  const { ctx, look } = rig;
  const feet = { left: pose.feet?.left ?? walkFoot(rig, -1, pose.walk), right: pose.feet?.right ?? walkFoot(rig, 1, pose.walk) };
  const legs = SIDES.map(side => ({ side, foot: side > 0 ? feet.right : feet.left }));
  legs.sort((a, b) => rig.near(a.foot[0], a.foot[1]) - rig.near(b.foot[0], b.foot[1]));
  const bare = BARE_LEGS.has(look.outfit);
  const width = bare ? 3.6 : 5.4 + look.belly * 0.25;
  for (const { side, foot } of legs) {
    const [s, f, h] = foot;
    const hipS = side * look.shoulders * 0.36;
    const hx = rig.x(hipS, 0);
    const hy = rig.y(hipS, 0, rig.hipH);
    const ax = rig.x(s, f);
    const ay = rig.y(s, f, h + 3);
    // The knee leads the ankle when the foot is behind or lifted
    const kf = f * 0.5 + h * 0.8 + 0.6;
    const kx = rig.x((hipS + s) / 2, kf);
    const ky = rig.y((hipS + s) / 2, kf, (rig.hipH + h + 3) / 2);
    ctx.beginPath();
    ctx.ellipse(rig.x(s, f + 1.5), rig.y(s, f + 1.5, h + 1.2), rig.span(2.9, 4.6), 2.5 + Math.abs(rig.fy) * 0.7, 0, 0, Math.PI * 2);
    rig.inked(look.shoes, 1.3);
    ctx.beginPath();
    ctx.moveTo(hx, hy);
    ctx.quadraticCurveTo(kx, ky, ax, ay);
    rig.limb(look.legs, width, 1.3);
    if (BOOTS.has(look.outfit)) {
      ctx.beginPath();
      ctx.moveTo((kx + ax * 2) / 3, (ky + ay * 2) / 3);
      ctx.lineTo(ax, ay + 0.6);
      rig.line(look.shoes, width);
    }
  }
}

export function drawTorso(rig: Rig, pose: PersonPose): void {
  const { ctx, look, main } = rig;
  const cut = CUTS[look.outfit];
  const sway = pose.walk === null ? 0 : Math.sin(pose.walk) * 0.5;
  const torso = new Torso(rig, cut, sway);
  torso.path();
  rig.inked(main, 1.5);
  ctx.save();
  torso.path();
  ctx.clip();
  torso.shading();
  // Side views show both the edge of the chest and the edge of the back
  DETAILS[look.outfit](torso, { front: rig.fy > -0.25, back: rig.fy < -0.25 });
  ctx.restore();
}

/** Where an arm leaves the shoulder. */
function shoulder(rig: Rig, side: Side): BodyPoint {
  const cut = CUTS[rig.look.outfit];
  return [side * (rig.look.shoulders + cut.padding - 1.7), 0, rig.shoulderH - 3.6];
}

export function drawArm(rig: Rig, side: Side, hand: BodyPoint): void {
  const { ctx, look, main } = rig;
  const cut = CUTS[look.outfit];
  const from = shoulder(rig, side);
  const [s, f, h] = hand;
  const sx = rig.x(from[0], from[1]);
  const sy = FLOOR_Y - from[2];
  const hx = rig.x(s, f);
  const hy = rig.y(s, f, h);
  // Elbows bend outwards and hang below a straight line, more so the closer the hand is
  const slack = Math.max(0.6, 5.4 - Math.hypot(hx - sx, hy - sy) * 0.3);
  const es = (from[0] + s) / 2 + side * slack * 0.7;
  const ef = f / 2 - slack * 0.5;
  const ex = rig.x(es, ef);
  const ey = rig.y(es, ef, (from[2] + h) / 2 - slack * 0.5);
  const cloth = cut.sleeve === 'under' ? look.under : main;
  const width = 4.6 + cut.padding * 0.9;
  // The far side of the body gets less light
  const sleeve = sx > 0 ? shade(cloth) : cloth;

  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.lineTo(ex, ey);
  ctx.lineTo(hx, hy);
  if (cut.sleeves === 'long') {
    rig.limb(sleeve, width);
  } else {
    rig.limb(look.skin, 3.7);
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + (ex - sx) * 0.75, sy + (ey - sy) * 0.75);
    rig.limb(sleeve, width, 1);
  }
  rig.blob(hx, hy, 2.3, 2.3);
  rig.inked(look.skin, 1.2);
}

/** Below the waist a ghost thins out into drifting mist instead of legs. */
export function drawMist(rig: Rig, phase: number): void {
  const { ctx, main } = rig;
  const top = FLOOR_Y - rig.hipH;
  const w = rig.span(rig.look.shoulders * 0.8 + rig.look.belly, 5);
  const sway = Math.sin(phase) * 2.6;
  ctx.beginPath();
  ctx.moveTo(-w, top - 2);
  ctx.quadraticCurveTo(-w * 0.9 + sway, top + 8, -w * 0.5 + sway, top + 11);
  ctx.quadraticCurveTo(-w * 0.2, top + 6, sway * 0.6, top + 14);
  ctx.quadraticCurveTo(w * 0.3, top + 6, w * 0.6 + sway * 0.8, top + 10);
  ctx.quadraticCurveTo(w * 0.95, top + 6, w, top - 2);
  ctx.closePath();
  rig.inked(main, 1.4);
}
