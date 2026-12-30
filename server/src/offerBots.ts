import { OFFER_RULES, PLAYER_SPEED, SHIFT_CLOCK_CONSTANTS, type Vec2, type WallSegment } from '@ns13/shared';
import { findRoute } from './botNav.js';
import {
  answerPhone,
  dealSpot,
  elevatorPos,
  isAtElevator,
  latestDeal,
  mindOf,
  replyToOffer,
  type OfferState
} from './OfferEngine.js';
import { chance, cryptoRandomInt } from './rng.js';
import type { ManagedRoom, ServerPlayer } from './serverTypes.js';
import { cancelTask } from './TaskEngine.js';

/** How bots play The Offer. They fill seats; they are not meant to bluff like people do. */

const ANSWER_CHANCE = 0.5;
const ACCEPT_CHANCE = 0.45;
/** Walks take longer than the straight line, and bots do not run flat out. */
const DETOUR = 1.6;
const BOT_PACE = PLAYER_SPEED * 0.72;
/** Bots are on their way this long before they have to be. */
const MARGIN_SEC = 6;

const gap = (a: Vec2, b: Vec2): number => Math.hypot(a.x - b.x, a.y - b.y);

function stand(bot: ServerPlayer): void {
  bot.moveX = 0;
  bot.moveY = 0;
  if (bot.brain) {
    bot.brain.route = [];
    bot.brain.stuckSec = 0;
    bot.brain.travelSec = 0;
  }
}

function secondsToSix(room: ManagedRoom): number {
  const c = room.clock;
  if (!c) return Infinity;
  const blackout = c.thirteenthHourDone ? 0 : SHIFT_CLOCK_CONSTANTS.THIRTEENTH_HOUR_SEC;
  return SHIFT_CLOCK_CONSTANTS.HOURS * c.hourSec - c.sec + blackout;
}

function wantsElevator(room: ManagedRoom, o: OfferState, bot: ServerPlayer): boolean {
  const travelSec = (gap(bot, elevatorPos(room)) * DETOUR) / BOT_PACE;
  if (secondsToSix(room) <= travelSec + MARGIN_SEC) return true;
  if (o.boardingUntilSec === null) return false;
  const deal = latestDeal(o, bot.id);
  return !(deal?.kind === 'miss_stop' && deal.status === 'open');
}

/** Where the mode wants this bot to be, and how close is close enough. Null when it has no business. */
function errand(room: ManagedRoom, o: OfferState, bot: ServerPlayer): { to: Vec2; reach: number; urgent: boolean } | null {
  if (wantsElevator(room, o, bot)) return { to: elevatorPos(room), reach: OFFER_RULES.ELEVATOR_RADIUS * 0.6, urgent: true };

  const deal = latestDeal(o, bot.id);
  if (deal?.status === 'open') {
    if (deal.kind === 'lights_out') {
      const to = dealSpot(room, deal);
      if (to) return { to, reach: 40, urgent: false };
    }
    const target = deal.kind === 'point_out' && deal.targetId ? room.players.get(deal.targetId) : undefined;
    if (target?.alive) return { to: { x: target.x, y: target.y }, reach: 90, urgent: false };
  }

  const ring = o.ring;
  const mind = mindOf(o, bot.id);
  if (!ring) {
    mind.answering = false;
    return null;
  }
  if (mind.ringConsidered !== o.ringCount && gap(bot, ring.phone) <= OFFER_RULES.RING_HEAR_RADIUS) {
    mind.ringConsidered = o.ringCount;
    mind.answering = chance(ANSWER_CHANCE);
  }
  return mind.answering ? { to: ring.phone, reach: OFFER_RULES.PHONE_RADIUS - 25, urgent: false } : null;
}

/** Returns true when the bot should stay where it is this tick. */
export function tickOfferBot(room: ManagedRoom, bot: ServerPlayer, walls: readonly WallSegment[]): boolean {
  const o = room.offer;
  const brain = bot.brain;
  if (!o || !brain) return false;
  const mind = mindOf(o, bot.id);
  const now = room.elapsedSec;

  if (o.call?.playerId === bot.id) {
    stand(bot);
    if (now >= mind.decideAtSec) replyToOffer(room, bot, chance(ACCEPT_CHANCE));
    return true;
  }

  const job = errand(room, o, bot);
  if (!job) return false;
  if (bot.activeTask) {
    // Only the elevator is worth dropping work for.
    if (!job.urgent) return false;
    cancelTask(bot);
  }
  if (gap(bot, job.to) <= job.reach && (!job.urgent || isAtElevator(room, bot))) {
    stand(bot);
    brain.goal = null;
    if (o.ring && mind.answering && gap(bot, o.ring.phone) <= OFFER_RULES.PHONE_RADIUS) {
      mind.answering = false;
      mind.decideAtSec = now + 2 + Math.random() * 4;
      answerPhone(room, bot);
    }
    return true;
  }
  // Now and then rather than every tick, so the usual unsticking gets a chance to work.
  if (now >= mind.nextAimAtSec) {
    mind.nextAimAtSec = now + 1.5;
    brain.goal = { kind: 'spot', x: job.to.x, y: job.to.y };
    brain.route = findRoute(room.arena, walls, { x: bot.x, y: bot.y }, job.to);
    brain.pauseSec = 0;
  }
  return false;
}

const pick = <T>(list: readonly T[]): T => list[cryptoRandomInt(list.length)];

/** The person this bot has the most reason to doubt, from what it saw itself. */
function seenOnPhone(room: ManagedRoom, o: OfferState, bot: ServerPlayer): { player: ServerPlayer; roomName: string } | null {
  const seen = mindOf(o, bot.id).sawOnPhone;
  for (let i = seen.length - 1; i >= 0; i--) {
    const player = room.players.get(seen[i].playerId);
    if (player?.alive) return { player, roomName: seen[i].roomName };
  }
  return null;
}

export function composeOfferChat(room: ManagedRoom, bot: ServerPlayer): string {
  const o = room.offer;
  const m = room.meeting;
  if (!o || !m) return 'Anyone have info?';

  const seen = seenOnPhone(room, o, bot);
  if (seen) {
    m.claims.push({ speakerId: bot.id, kind: 'accuse', targetId: seen.player.id, roomName: seen.roomName, hardProof: true });
    return `I saw ${seen.player.name} pick up the phone in ${seen.roomName}.`;
  }
  const absent = [...room.players.values()].filter(p => p.alive && !m.attendees?.has(p.id));
  if (m.kind === 'elevator' && absent.length > 0 && chance(0.4)) {
    const p = pick(absent);
    m.claims.push({ speakerId: bot.id, kind: 'accuse', targetId: p.id, hardProof: false });
    return `Why is ${p.name} not here?`;
  }
  const answered = o.callLog.filter(c => c.answered);
  if (answered.length > 0 && chance(0.6)) return `Someone answered in ${pick(answered).roomName}. Who was it?`;
  return pick(
    m.kind === 'last_elevator'
      ? ['Someone has to stay. Who answered the phones?', 'I did my jobs. I am not staying.', 'Who would the Night Manager want to keep?']
      : ['I kept my head down and worked.', 'Did anyone hear a phone near them?', 'We need more power, or most of us are staying.']
  );
}

export function composeOfferDefense(room: ManagedRoom, bot: ServerPlayer, accuserName: string): string {
  const picked = room.offer?.deals.some(d => d.playerId === bot.id) || (room.offer?.refused.get(bot.id) ?? 0) > 0;
  // The same words whether or not they are true.
  return picked
    ? pick([`I picked up and I said no, ${accuserName}.`, 'I only answered so it would stop ringing.'])
    : pick([`That was not me, ${accuserName}.`, 'I never touched a phone.']);
}

export function decideOfferVote(room: ManagedRoom, bot: ServerPlayer): string {
  const o = room.offer;
  const m = room.meeting;
  if (!o || !m) return 'skip';
  const last = m.kind === 'last_elevator';
  const scores = new Map<string, number>();
  for (const p of room.players.values()) {
    if (p.alive && p.id !== bot.id && (!last || m.attendees?.has(p.id))) scores.set(p.id, Math.random());
  }
  const add = (id: string | undefined, by: number) => {
    if (id !== undefined && scores.has(id)) scores.set(id, (scores.get(id) ?? 0) + by);
  };
  for (const s of mindOf(o, bot.id).sawOnPhone) add(s.playerId, 2.5);
  for (const c of m.claims) if (c.kind === 'accuse' && c.speakerId !== bot.id) add(c.targetId, c.hardProof ? 1.5 : 0.7);
  for (const [id, count] of o.marks) add(id, count * 0.5);

  let best: string | null = null;
  for (const [id, score] of scores) if (best === null || score > (scores.get(best) ?? 0)) best = id;
  if (best === null) return 'skip';
  return last || (scores.get(best) ?? 0) >= 2 ? best : 'skip';
}
