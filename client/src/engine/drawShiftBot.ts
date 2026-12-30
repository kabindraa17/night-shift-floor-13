import { PLAYER_RADIUS, type ShiftBotId } from '@ns13/shared';
import { isReducedMotion } from '../settings/settings';
import {
  drawCameraTablet,
  drawLocalRing,
  drawMedicShield,
  drawNamePill,
  drawSpawnShield,
  drawStrike,
  drawSweat,
  drawTaskReadout
} from './art/people/overlays';
import { drawDowned } from './art/people/downed';
import { drawFaded, drawPerson } from './art/people/person';
import { reachTo, uprightPose, workingHands } from './art/people/pose';
import type { Ctx, Rig } from './art/people/rig';
import type { PersonPose } from './art/people/types';
import type { RenderedPlayer } from './Interpolator';

export interface DrawShiftBotOptions {
  player: RenderedPlayer;
  timeSec: number;
  shieldedForViewer?: boolean;
  hideNamePill?: boolean;
  alertActive?: boolean;
  /** 0..1 normalized progress of a world-space killer/stunner strike swing animation. */
  attackPoseT?: number;
  attackAccent?: string;
}

/** Steps per second times PI, matched to how far one stride covers at walking speed. */
const WALK_RATE = 12;
const BLINK_EVERY_SEC = 4.2;

/** Gives each person their own timing, so a room full of people does not breathe in step. */
function hashPhase(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) {
    h = (h * 31 + id.charCodeAt(i)) | 0;
  }
  return Math.abs(h % 100) / 100;
}

/**
 * People face where they aim, since that is where their torch points. Anyone reading a screen is
 * turned part of the way back to us, so the screen and their hands can be seen.
 */
function facingAngle(player: RenderedPlayer): number {
  if (!player.watchingCctv) return player.aimAngle;
  return Math.PI / 2 - (Math.cos(player.aimAngle) >= -0.05 ? 0.35 : -0.35);
}

/** Draws one player and everything attached to them: shadow, shields, held screens and name. */
export function drawShiftBot(ctx: CanvasRenderingContext2D, opts: DrawShiftBotOptions): void {
  const {
    player,
    timeSec,
    shieldedForViewer = false,
    hideNamePill = false,
    alertActive = false,
    attackPoseT,
    attackAccent = '#F43F5E'
  } = opts;
  const botId: ShiftBotId = player.disguisedAsBotId ?? player.botId;
  const calm = isReducedMotion();
  const ghost = !player.alive;
  const watching = player.watchingCctv && !ghost;
  const walking = !ghost && Math.hypot(player.vx, player.vy) > 10 && !player.watchingCctv && !player.workingTask;
  const angle = facingAngle(player);
  const side = Math.cos(player.aimAngle) >= -0.05 ? 1 : -1;
  const phase = hashPhase(player.id);

  // With reduced motion a walker holds one mid-stride pose instead of cycling
  const walk = walking ? (calm ? 0.9 : timeSec * WALK_RATE + phase * 6.28) : null;
  const breath = calm || walking ? 0 : Math.sin(timeSec * 2.6 + phase * 6.28);
  const lift = ghost
    ? calm ? 6 : Math.sin(timeSec * 3.8) * 3.5 + 6
    : walking && !calm ? Math.abs(Math.sin(walk ?? 0)) * 1.8 : 0;
  const blink = !ghost && !calm && (timeSec + phase * BLINK_EVERY_SEC) % BLINK_EVERY_SEC > BLINK_EVERY_SEC - 0.14;
  const striking = attackPoseT !== undefined && attackPoseT >= 0 && attackPoseT <= 1 && !ghost && !watching && !player.workingTask;
  const strikeAngle = striking ? player.aimAngle - 1.15 + attackPoseT * 2.3 : 0;

  const pose = (rig: Rig): PersonPose => {
    const p = uprightPose(rig, angle, walk, breath);
    p.blink = blink;
    if (ghost) {
      p.mistPhase = calm ? 0.8 : timeSec * 5;
      p.torch = false;
    }
    if (watching) return { ...p, ...workingHands(rig, 0) };
    if (player.workingTask) return { ...p, ...workingHands(rig, calm ? 0 : Math.sin(timeSec * 20) * 1.6) };
    if (striking) return { ...p, torch: false, mood: 'menace', rightHand: reachTo(rig, p, strikeAngle, 14, 6) };
    return p;
  };

  ctx.save();
  ctx.translate(player.x, player.y);

  // The shadow shrinks a little as they leave the floor
  const spread = Math.max(0.8, 1 - lift * 0.025);
  ctx.fillStyle = ghost ? 'rgba(34, 211, 238, 0.24)' : 'rgba(2, 6, 23, 0.52)';
  ctx.beginPath();
  ctx.ellipse(0, PLAYER_RADIUS - 2, PLAYER_RADIUS * 0.84 * spread, 6.4 * spread, 0, 0, Math.PI * 2);
  ctx.fill();
  if (player.isLocal && !hideNamePill) drawLocalRing(ctx, PLAYER_RADIUS - 2, ghost);

  ctx.save();
  ctx.translate(0, -lift);
  if (walking && !calm) ctx.rotate(Math.cos(angle) * 0.05 + Math.sin(walk ?? 0) * 0.02);

  if (player.spawnProtected && !ghost) drawSpawnShield(ctx, calm ? 0.5 : 0.5 + 0.5 * Math.sin(timeSec * 8));
  if (shieldedForViewer && !ghost) drawMedicShield(ctx, calm ? 0.5 : 0.5 + 0.5 * Math.sin(timeSec * 5));

  const figure = (layer: Ctx) => drawPerson(layer, botId, { angle, breath, tint: ghost ? 'ghost' : 'none' }, pose);
  const alpha = ghost ? 0.6 : player.connected ? 1 : 0.45;
  // Also flattens a figure that is already fading, such as someone climbing into a vent
  if (alpha < 1 || ctx.globalAlpha < 1) drawFaded(ctx, alpha, figure);
  else figure(ctx);

  if (alertActive && !ghost && !hideNamePill) drawSweat(ctx, -side, calm ? 0.4 : (timeSec * 1.5) % 1);
  if (watching) drawCameraTablet(ctx, Math.cos(angle) * 10, 2);
  else if (player.workingTask) drawTaskReadout(ctx, side, timeSec, alertActive, calm);
  if (striking) drawStrike(ctx, strikeAngle, attackPoseT, attackAccent);
  ctx.restore();

  if (!hideNamePill) drawNamePill(ctx, player);
  ctx.restore();
}

/** Someone who has been taken down, lying where they fell. */
export function drawDownedBot(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  botId: ShiftBotId,
  timeSec = 0,
  deathAnimT = 1,
  knockAngle = -0.3
): void {
  ctx.save();
  ctx.translate(x, y);
  drawDowned(ctx, botId, timeSec, deathAnimT, knockAngle);
  ctx.restore();
}
