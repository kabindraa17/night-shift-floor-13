import type { ShiftBotId } from '@ns13/shared';
import { drawFallenTorch } from './downed';
import { drawLooseHeadwear } from './head';
import { drawFaded, drawPerson } from './person';
import { sprawledPose, uprightPose } from './pose';
import { FLOOR_Y, Rig, type Ctx } from './rig';
import type { BodyPoint, Mood, PersonPose, TintKind } from './types';

/** How much bigger people are in a cutscene than on the map. */
const ACTOR_SCALE = 2.6;
/** Side on, but turned a little towards us so the face shows. */
const TURN = 0.42;

export interface ActorOptions {
  botId: ShiftBotId;
  /** Middle of the body, the same point as a player position on the map. */
  x: number;
  y: number;
  /** Where `y` would be if they stood on the floor, so a jump leaves the shadow behind. */
  floorY: number;
  rotation?: number;
  facing: 1 | -1;
  mood: Mood;
  /** Right hand as forward reach and height over the hips. Left out, it holds their torch. */
  hand?: { forward: number; up: number };
  /** What the right hand holds while `hand` is set. */
  held?: 'torch' | 'baton' | 'nothing';
  /** Their hat has come off. */
  bareHead?: boolean;
  /** 0 to 1: a white flash over the whole figure on impact. */
  flash?: number;
  /** Only a dark shape, as if the light behind them jumped. */
  silhouette?: boolean;
}

function standing(rig: Rig, opts: ActorOptions, angle: number): PersonPose {
  const pose = uprightPose(rig, angle, null, 0);
  pose.mood = opts.mood;
  if (opts.bareHead) pose.headwear = rig.look.headwear === 'hood';
  if (opts.hand) {
    pose.rightHand = [2.4, opts.hand.forward, rig.hipH + opts.hand.up];
    pose.torch = opts.held === 'torch';
  }
  if (opts.mood === 'shock' || opts.mood === 'pain') {
    // Hands fly up, and whatever they were holding is gone
    const up = opts.mood === 'shock' ? 17 : 11;
    pose.leftHand = [-(rig.look.shoulders + 2), 7, rig.hipH + up];
    pose.rightHand = [rig.look.shoulders + 2, 7, rig.hipH + up - 2];
    pose.torch = pose.prop = false;
  }
  return pose;
}

function drawBaton(ctx: Ctx, rig: Rig, hand: BodyPoint, up: number): void {
  // Upright over the head, level at the end of the swing
  const tilt = Math.max(0, Math.min(1, (up - 6) / 18));
  const tip: BodyPoint = [hand[0], hand[1] + 15 * (1 - tilt), hand[2] + 15 * tilt];
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(rig.x(hand[0], hand[1]), rig.y(...hand));
  ctx.lineTo(rig.x(tip[0], tip[1]), rig.y(...tip));
  rig.limb('#475569', 2.6, 1.2);
  rig.dot(rig.x(tip[0], tip[1]), rig.y(...tip), 2, '#E0F2FE');
}

/** One character on the cutscene stage, drawn by the same code as on the map. */
export function drawActor(ctx: Ctx, opts: ActorOptions): void {
  const { botId, x, y, floorY, rotation = 0, facing, mood, flash = 0, silhouette = false } = opts;
  const down = mood === 'out';
  const angle = down ? Math.PI / 2 : facing > 0 ? TURN : Math.PI - TURN;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(ACTOR_SCALE, ACTOR_SCALE);
  if (Math.abs(rotation) < 0.7) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.beginPath();
    ctx.ellipse(0, FLOOR_Y + 1 + (floorY - y) / ACTOR_SCALE, 15, 4.4, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.rotate(rotation);
  const pose = (rig: Rig) => (down ? sprawledPose(rig) : standing(rig, opts, angle));
  const paint = (layer: Ctx, tint: TintKind) => drawPerson(layer, botId, { angle, tint }, pose);
  if (opts.held === 'baton' && opts.hand) {
    const rig = new Rig(ctx, botId, angle, 0);
    drawBaton(ctx, rig, standing(rig, opts, angle).rightHand, opts.hand.up);
  }
  paint(ctx, silhouette ? 'shadow' : 'none');
  if (flash > 0.02) drawFaded(ctx, Math.min(1, flash), layer => paint(layer, 'flash'));
  ctx.restore();
}

/** Where a standing actor's right hand is, as an offset from their position. `reach` goes past the fingers. */
export function handOffset(
  ctx: Ctx,
  botId: ShiftBotId,
  facing: 1 | -1,
  hand: { forward: number; up: number },
  reach = 0
): { x: number; y: number } {
  const angle = facing > 0 ? TURN : Math.PI - TURN;
  const rig = new Rig(ctx, botId, angle, 0);
  const at: BodyPoint = [2.4, hand.forward + reach, rig.hipH + hand.up];
  return { x: rig.x(at[0], at[1]) * ACTOR_SCALE, y: rig.y(...at) * ACTOR_SCALE };
}

/** Where the victim's things land, as sideways offsets from where they were hit. */
export interface Landing {
  torch: number;
  hat: number;
}

/** The victim's hat and torch after they let go. `drop` runs from 0 at the hit to 1 on the floor. */
export function drawLostThings(ctx: Ctx, botId: ShiftBotId, x: number, floorY: number, land: Landing, drop: number, timeSec: number): void {
  const rig = new Rig(ctx, botId, Math.PI / 2, 0);
  const arc = Math.sin(drop * Math.PI) * 46;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.save();
  ctx.translate(x + land.torch * drop, floorY + 4 + 44 * drop - arc * 0.6);
  ctx.rotate(drop * Math.PI * 2);
  ctx.scale(ACTOR_SCALE * 0.8, ACTOR_SCALE * 0.8);
  drawFallenTorch(ctx, timeSec);
  ctx.restore();
  if (rig.look.headwear !== 'none' && rig.look.headwear !== 'hood') {
    ctx.translate(x + land.hat * drop, floorY - 44 + 84 * drop - arc);
    ctx.rotate(Math.sign(land.hat) * drop * 6.1);
    ctx.scale(ACTOR_SCALE, ACTOR_SCALE);
    drawLooseHeadwear(rig);
  }
  ctx.restore();
}
