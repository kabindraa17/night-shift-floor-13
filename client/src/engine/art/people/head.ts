import { HAIR, drawLocks, Skull } from './hair';
import { drawHeadwear } from './headwear';
import { FLOOR_Y, HEAD_R, mix, shade, type Rig } from './rig';
import type { FaceExtra, Mood, PersonPose } from './types';

const EYE = '#1B1411';
/** How far in front of the middle of the head the eyes sit. */
const EYE_F = HEAD_R * 0.7;

function has(rig: Rig, extra: FaceExtra): boolean {
  return rig.look.face.includes(extra);
}

/** The part of the head that is face rather than hair, as an ellipse. Null from behind. */
function faceWindow(skull: Skull): { x: number; y: number; rx: number; ry: number } | null {
  const { rig, cx, cy } = skull;
  if (rig.fy < -0.8) return null;
  const { fringe, sides } = HAIR[rig.look.hair];
  // Straight on, the face fills most of the head; from the side only the front half is left
  const turn = Math.max(0, Math.min(1, (rig.fy + 0.8) / 1.5));
  const rx = HEAD_R * (0.14 + 0.78 * Math.min(1, turn * 1.15)) - sides * turn;
  return {
    x: cx + rig.fx * (HEAD_R + 0.8 - rx * 0.86),
    y: cy + 1.8 + Math.abs(rig.fy) + fringe * 0.5,
    rx,
    ry: HEAD_R * 0.86 - fringe * 0.5
  };
}

function eyes(skull: Skull, mood: Mood, blink: boolean): void {
  const { rig } = skull;
  const { ctx } = rig;
  ctx.lineCap = 'round';
  for (const side of [-1, 1] as const) {
    const near = rig.near(side * 3.2, EYE_F);
    if (near < 0.2) continue;
    const [x, y0] = skull.at(side * 3.2, EYE_F, 0.2);
    const y = y0 - rig.fy * 0.3;
    // An eye turning away gets narrower
    const thin = 0.55 + 0.45 * Math.min(1, near / 6);
    const inward = Math.sign(skull.cx + rig.fx * 7 - x) || -side;
    ctx.beginPath();
    if (mood === 'out' || mood === 'pain' || blink) {
      const squeeze = mood === 'pain' ? 0.9 : 0;
      ctx.moveTo(x - 1.5, y - squeeze * -inward);
      ctx.quadraticCurveTo(x, y + (mood === 'pain' ? 0 : 0.9), x + 1.5, y - squeeze * inward);
      rig.line(EYE, 1);
    } else if (mood === 'shock') {
      ctx.ellipse(x, y, 1.9 * thin, 2.3, 0, 0, Math.PI * 2);
      rig.fill('#FFFFFF');
      rig.dot(x, y, 0.85, EYE);
    } else {
      ctx.ellipse(x, y, 1.15 * thin, 1.55, 0, 0, Math.PI * 2);
      rig.fill(EYE);
      rig.dot(x - 0.35, y - 0.55, 0.42, '#FFFFFF');
    }
    // Brows carry most of the expression at this size
    const lift = mood === 'shock' ? 4.4 : mood === 'menace' ? 2.2 : 3;
    const slope = mood === 'menace' ? 1.1 : mood === 'pain' || mood === 'shock' ? -0.8 : 0;
    ctx.beginPath();
    ctx.moveTo(x - 1.5 * thin, y - lift - slope * -inward * 0.8);
    ctx.lineTo(x + 1.5 * thin, y - lift + slope * inward * 0.8);
    rig.line(shade(rig.look.hairColor === '#E5E7EB' ? '#94A3B8' : rig.look.hairColor), 0.95);
  }
}

function mouth(skull: Skull, mood: Mood): void {
  const { rig } = skull;
  if (rig.fy < -0.25) return;
  const { ctx } = rig;
  const [x, y0] = skull.at(0, HEAD_R * 0.84, -3.3);
  const y = y0 - rig.fy * 0.7;
  const w = 1.7 * Math.max(0.5, Math.abs(rig.fy));
  ctx.beginPath();
  if (mood === 'shock') {
    ctx.ellipse(x, y + 0.4, 1.1, 1.5, 0, 0, Math.PI * 2);
    rig.fill('#4A1D1D');
    return;
  }
  const bend = mood === 'calm' ? 1 : mood === 'menace' ? 0.7 : -0.9;
  ctx.moveTo(x - w, y);
  ctx.quadraticCurveTo(x + (mood === 'menace' ? 1 : 0), y + bend, x + w, y - (mood === 'menace' ? 0.7 : 0));
  rig.line(mix(rig.look.skin, '#3B0D0D', 0.66), 0.95);
}

function nose(skull: Skull): void {
  const { rig } = skull;
  if (rig.fy < -0.3) return;
  const [x, y] = skull.at(0, HEAD_R * 1.02, -1.3);
  rig.blob(x, y - rig.fy * 0.9, 1.15, 0.95);
  rig.fill(mix(rig.look.skin, '#7A3B22', 0.32));
}

function facialHair(skull: Skull, face: { x: number; y: number; rx: number; ry: number }): void {
  const { rig, cy } = skull;
  const { ctx } = rig;
  if (has(rig, 'beard') || has(rig, 'stubble')) {
    const full = has(rig, 'beard');
    ctx.save();
    ctx.beginPath();
    ctx.rect(face.x - 12, cy + 1.8 + rig.fy, 24, 14);
    ctx.clip();
    rig.blob(face.x, face.y, face.rx + (full ? 0.6 : 0), face.ry + (full ? 1 : 0));
    rig.fill(full ? rig.look.hairColor : mix(rig.look.skin, rig.look.hairColor, 0.34));
    // Room for the mouth and cheeks
    rig.blob(face.x + rig.fx * 1.4, cy + 2.2 + rig.fy, face.rx * 0.76, 2.5);
    rig.fill(rig.look.skin);
    ctx.restore();
  }
  if (has(rig, 'moustache') && rig.fy > -0.25) {
    const [x, y] = skull.at(0, HEAD_R * 0.92, -2.6);
    const w = 3.4 * Math.max(0.55, Math.abs(rig.fy));
    ctx.beginPath();
    ctx.moveTo(x - w, y + 0.2 - rig.fy);
    ctx.quadraticCurveTo(x, y - 2 - rig.fy, x + w, y + 0.2 - rig.fy);
    rig.line(rig.look.hairColor, 2);
  }
}

function glasses(skull: Skull): void {
  const { rig } = skull;
  const { ctx } = rig;
  ctx.beginPath();
  for (const side of [-1, 1] as const) {
    if (rig.near(side * 3.2, EYE_F) < 0.2) continue;
    const [x, y0] = skull.at(side * 3.3, EYE_F, 0.1);
    const rx = 2.5 * (0.5 + 0.5 * Math.abs(rig.fy));
    const y = y0 - rig.fy * 0.3;
    ctx.moveTo(x + rx, y);
    ctx.ellipse(x, y, rx, 2.4, 0, 0, Math.PI * 2);
    // Arm of the glasses, back to the ear
    const ear = skull.at(side * HEAD_R, 0, 0.6);
    if (rig.near(side * HEAD_R, 0) > -2) {
      ctx.moveTo(x + Math.sign(ear[0] - x) * rx, y);
      ctx.lineTo(...ear);
    }
  }
  rig.line('#1F2937', 0.95);
}

function ears(skull: Skull): void {
  const { rig } = skull;
  if (HAIR[rig.look.hair].sides > 0.85 || rig.look.headwear === 'hood' || rig.look.headwear === 'headphones') return;
  for (const side of [-1, 1] as const) {
    const near = rig.near(side * HEAD_R, -0.8);
    if (near < -3) continue;
    const [x, y] = skull.at(side * (HEAD_R + 0.8), -0.8, -1);
    rig.blob(x, y, 1.7, 2.2);
    if (near < 3) rig.outline(1.2);
    rig.fill(shade(rig.look.skin));
    rig.blob(x, y, 1.1, 1.6);
    rig.fill(rig.look.skin);
  }
}

function isHooded(rig: Rig, pose: PersonPose): boolean {
  return rig.look.headwear === 'hood' && pose.headwear;
}

/** Hair and hat parts on the far side of the head, which hang down behind the shoulders. */
export function drawBehindHead(rig: Rig, pose: PersonPose): void {
  const skull = new Skull(rig, FLOOR_Y);
  if (pose.headwear) drawHeadwear(skull, 'behind');
  if (!isHooded(rig, pose)) drawLocks(skull, 'behind');
}

/** Head, hair, face and hat. */
export function drawHead(rig: Rig, pose: PersonPose): void {
  const { ctx, look } = rig;
  const skull = new Skull(rig, FLOOR_Y);
  const { cx, cy } = skull;
  const hooded = isHooded(rig, pose);
  if (!hooded) drawLocks(skull, 'outline');

  // Seen from the front or the back, ears only show past the edge of the head
  const edgeOn = rig.fy > 0.5 || rig.fy < -0.85;
  if (edgeOn) ears(skull);
  if (!hooded) {
    rig.blob(cx, cy, HEAD_R, HEAD_R * 1.05);
    rig.inked(look.hairColor, 1.5);
  } else {
    rig.blob(cx - rig.fx * 0.8, cy, HEAD_R + 0.9, HEAD_R * 1.1);
    rig.fill(rig.main);
  }

  const face = faceWindow(skull);
  ctx.save();
  rig.blob(cx, cy, HEAD_R, HEAD_R * 1.05);
  ctx.clip();
  if (look.hair === 'balding') {
    rig.blob(cx, cy - 4.4, HEAD_R * 1.05, HEAD_R * 0.72);
    rig.fill(look.skin);
  }
  if (face) {
    rig.blob(face.x, face.y, face.rx, face.ry);
    if (hooded) rig.outline(1);
    rig.fill(look.skin);
    if (rig.fy > 0.4) {
      // Cheek on the side away from the light
      rig.blob(face.x + face.rx * 0.95 + 1.6, face.y + 1, face.rx * 0.5, face.ry);
      rig.fill(mix(look.skin, '#5B2C1A', 0.2));
    }
    facialHair(skull, face);
  }
  if (look.hair !== 'balding' && !hooded) {
    // Sheen that follows the curve of the skull
    ctx.beginPath();
    ctx.ellipse(cx - 1.5, cy - 0.5, HEAD_R * 0.72, HEAD_R * 0.76, 0, Math.PI * 1.15, Math.PI * 1.62);
    rig.line(mix(look.hairColor, '#FFFFFF', 0.22), 1.3);
  }
  ctx.restore();

  if (!edgeOn) ears(skull);
  if (face) {
    eyes(skull, pose.mood, pose.blink);
    nose(skull);
    if (!has(rig, 'moustache') || pose.mood === 'shock') mouth(skull, pose.mood);
    if (has(rig, 'glasses')) glasses(skull);
  }
  if (!hooded) drawLocks(skull, 'front');
  if (pose.headwear) drawHeadwear(skull, 'front');
}

/** A hat lying on its own at the canvas origin, for when someone has fallen. */
export function drawLooseHeadwear(rig: Rig): void {
  const skull = new Skull(rig, rig.headH);
  drawHeadwear(skull, 'behind');
  drawHeadwear(skull, 'front');
}
