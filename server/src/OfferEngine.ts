import {
  OFFER_RULES,
  SHIFT_CLOCK_CONSTANTS,
  baseSeats,
  hasLineOfSight,
  seatsFor,
  shiftHourAt,
  type ActionAck,
  type ArenaBlueprint,
  type CallLogEntry,
  type DealKind,
  type DealStatus,
  type MatchWinner,
  type MeetingResult,
  type MeetingVoteTally,
  type OfferFate,
  type OfferMeetingView,
  type OfferRecap,
  type OfferView,
  type PhoneView,
  type Vec2
} from '@ns13/shared';
import { toReachable } from './botNav.js';
import { logEvent, statsFor } from './MatchLog.js';
import { startMeeting } from './MeetingEngine.js';
import { callManagerTo, managerNoise } from './NightManagerEngine.js';
import { canPunishMildly, handcuffPlayer, isSuspended } from './PunishmentEngine.js';
import { cryptoRandomInt, shuffle } from './rng.js';
import { hasShiftEnded, shiftTimeLabel } from './ShiftClock.js';
import { findRoomIdAt, getRoomSafeCandidates } from './SpawnResolver.js';
import type { ManagedRoom, ServerPlayer } from './serverTypes.js';
import { computeTaskBar } from './TaskEngine.js';
import { couldSee } from './Visibility.js';

/** The Offer: phones, deals, elevator stops and seats. The rules are in docs/THE_OFFER.md. */

export interface Phone extends Vec2 {
  id: string;
  roomId: string;
  roomName: string;
}

export interface Deal {
  playerId: string;
  kind: DealKind;
  /** The room to darken. */
  roomId: string | null;
  /** The player to point out. */
  targetId: string | null;
  terms: string;
  status: DealStatus;
  progressSec: number;
  safePassage: boolean;
  /** When and where it was made, for the recap. */
  clockLabel: string;
  roomName: string;
}

interface Call {
  playerId: string;
  phone: Phone;
  /** Null when there is nothing on offer. */
  deal: Deal | null;
  line: string;
  untilSec: number;
}

/** What one bot makes of the mode. */
export interface OfferBotMind {
  /** The last ring it decided about, so each bot rolls once per ring. */
  ringConsidered: number;
  answering: boolean;
  decideAtSec: number;
  nextAimAtSec: number;
  sawOnPhone: Array<{ playerId: string; roomName: string }>;
}

export interface OfferState {
  startedWith: number;
  phones: Phone[];
  /** The floor the phones were placed on. Moving doors make a new one. */
  phonesOn: ArenaBlueprint;
  ring: { phone: Phone; untilSec: number } | null;
  ringCount: number;
  nextRingAtSec: number;
  call: Call | null;
  deals: Deal[];
  refused: Map<string, number>;
  /** Since the last stop. */
  callLog: CallLogEntry[];
  cutRoomIds: Set<string>;
  litUntilSec: Map<string, number>;
  pointedOut: { playerId: string; untilSec: number; nextCallSec: number } | null;
  boardingUntilSec: number | null;
  stopsDone: number;
  /** Votes each player starts the 6 AM vote with. */
  marks: Map<string, number>;
  mustStay: number;
  /** Set once the last doors have closed and any vote is over. */
  fates: Map<string, OfferFate> | null;
  minds: Map<string, OfferBotMind>;
}

/** One phone per room, away from the consoles so the interact key never has two meanings there. */
function placePhones(arena: ArenaBlueprint): Phone[] {
  const hub = arena.bellPos;
  const busy: Vec2[] = [...arena.taskNodes, ...(hub ? [hub] : []), ...(arena.cctvDeskPos ? [arena.cctvDeskPos] : [])];
  const phones: Phone[] = [];
  for (const r of arena.rooms) {
    if (r.kind === 'corridor' || (hub && findRoomIdAt(arena, hub.x, hub.y) === r.id)) continue;
    let best: Vec2 | null = null;
    let bestGap = -1;
    for (const spot of getRoomSafeCandidates(arena, r)) {
      const gap = Math.min(...busy.map(b => Math.hypot(b.x - spot.x, b.y - spot.y)));
      if (gap > bestGap) {
        bestGap = gap;
        best = spot;
      }
    }
    if (best) phones.push({ id: `phone_${r.id}`, roomId: r.id, roomName: r.name, x: Math.round(best.x), y: Math.round(best.y) });
  }
  return phones;
}

export function createOfferState(room: ManagedRoom): OfferState {
  return {
    startedWith: room.players.size,
    phones: placePhones(room.arena),
    phonesOn: room.arena,
    ring: null,
    ringCount: 0,
    nextRingAtSec: OFFER_RULES.FIRST_RING_SEC,
    call: null,
    deals: [],
    refused: new Map(),
    callLog: [],
    cutRoomIds: new Set(),
    litUntilSec: new Map(),
    pointedOut: null,
    boardingUntilSec: null,
    stopsDone: 0,
    marks: new Map(),
    mustStay: 0,
    fates: null,
    minds: new Map()
  };
}

// ---------------------------------------------------------------------------
// Questions the rest of the server asks
// ---------------------------------------------------------------------------

export function latestDeal(o: OfferState, playerId: string): Deal | null {
  return o.deals.filter(d => d.playerId === playerId).pop() ?? null;
}

const hasSeat = (o: OfferState, playerId: string): boolean =>
  o.deals.some(d => d.playerId === playerId && d.status === 'paid');

const owes = (o: OfferState, playerId: string): boolean =>
  o.deals.some(d => d.playerId === playerId && d.status === 'open');

export function hasSafePassage(room: ManagedRoom, playerId: string): boolean {
  return room.offer?.deals.some(d => d.playerId === playerId && d.status === 'paid' && d.safePassage) ?? false;
}

export function seatsNow(room: ManagedRoom, o: OfferState): number {
  return seatsFor(o.startedWith, computeTaskBar(room).pct);
}

export function elevatorPos(room: ManagedRoom): Vec2 {
  return room.arena.bellPos ?? room.arena.spawnPoints[0];
}

export function isAtElevator(room: ManagedRoom, p: ServerPlayer): boolean {
  const at = elevatorPos(room);
  return (
    Math.hypot(p.x - at.x, p.y - at.y) <= OFFER_RULES.ELEVATOR_RADIUS &&
    hasLineOfSight(p.x, p.y, at.x, at.y, room.arena.walls)
  );
}

function hourNow(room: ManagedRoom): number {
  return room.clock ? shiftHourAt(room.clock.sec, room.clock.hourSec) : 0;
}

/** Changes which rooms are dark, on top of the lights failing by themselves. */
export function adjustDarkRooms(room: ManagedRoom, dark: readonly string[]): string[] {
  const o = room.offer;
  if (!o) return [...dark];
  return [...new Set([...dark, ...o.cutRoomIds])].filter(id => (o.litUntilSec.get(id) ?? 0) <= room.elapsedSec);
}

// ---------------------------------------------------------------------------
// Deals
// ---------------------------------------------------------------------------

function livingDeals(room: ManagedRoom, o: OfferState): Deal[] {
  return o.deals.filter(d => d.status !== 'broken' && room.players.get(d.playerId)?.alive);
}

function draftDeal(room: ManagedRoom, o: OfferState, actor: ServerPlayer, phone: Phone): Deal | null {
  const dark = new Set(adjustDarkRooms(room, []));
  const rooms = o.phones.filter(p => p.roomId !== phone.roomId && !dark.has(p.roomId));
  const people = [...room.players.values()].filter(p => p.id !== actor.id && p.alive && !hasSafePassage(room, p.id));
  const kinds: DealKind[] = [];
  if (rooms.length > 0) kinds.push('lights_out');
  if (people.length > 0) kinds.push('point_out');
  if (o.stopsDone < OFFER_RULES.STOP_HOURS.length && o.boardingUntilSec === null) kinds.push('miss_stop');
  if (kinds.length === 0) return null;

  const kind = kinds[cryptoRandomInt(kinds.length)];
  const base = {
    playerId: actor.id,
    kind,
    roomId: null,
    targetId: null,
    status: 'open' as const,
    progressSec: 0,
    safePassage: hourNow(room) >= OFFER_RULES.SAFE_PASSAGE_HOUR,
    clockLabel: shiftTimeLabel(room) ?? '',
    roomName: phone.roomName
  };
  if (kind === 'lights_out') {
    const target = rooms[cryptoRandomInt(rooms.length)];
    return {
      ...base,
      roomId: target.roomId,
      terms: `Stand still in ${target.roomName} for ${OFFER_RULES.LIGHTS_OUT_SEC} seconds. Its lights will fail.`
    };
  }
  if (kind === 'point_out') {
    const target = people[cryptoRandomInt(people.length)];
    return {
      ...base,
      targetId: target.id,
      terms: `Stay close to ${target.name} for ${OFFER_RULES.POINT_OUT_SEC} seconds. I will come for them.`
    };
  }
  return { ...base, terms: `Do not be in the elevator at ${OFFER_RULES.STOP_HOURS[o.stopsDone]} AM.` };
}

function settleDeal(room: ManagedRoom, deal: Deal, status: 'paid' | 'broken'): void {
  deal.status = status;
  const p = room.players.get(deal.playerId);
  if (!p) return;
  p.privateDirty = true;
  logEvent(room, 'deal', status === 'paid' ? `${p.name} kept their side of the deal.` : `${p.name} broke their deal.`, {
    actorId: p.id
  });
}

function tickDeals(room: ManagedRoom, o: OfferState, dtSec: number): void {
  for (const deal of o.deals) {
    if (deal.status !== 'open') continue;
    const p = room.players.get(deal.playerId);
    if (!p?.alive) continue;

    if (deal.kind === 'lights_out' && deal.roomId) {
      if (findRoomIdAt(room.arena, p.x, p.y) !== deal.roomId || Math.hypot(p.vx, p.vy) >= 1) continue;
      deal.progressSec += dtSec;
      if (deal.progressSec < OFFER_RULES.LIGHTS_OUT_SEC) continue;
      o.cutRoomIds.add(deal.roomId);
      o.litUntilSec.delete(deal.roomId);
      settleDeal(room, deal, 'paid');
    } else if (deal.kind === 'point_out') {
      const target = deal.targetId ? room.players.get(deal.targetId) : undefined;
      if (!target?.alive) {
        // Something else got there first, which suits the Night Manager just as well.
        settleDeal(room, deal, 'paid');
        continue;
      }
      if (
        Math.hypot(p.x - target.x, p.y - target.y) > OFFER_RULES.POINT_OUT_RADIUS ||
        !hasLineOfSight(p.x, p.y, target.x, target.y, room.arena.walls)
      ) continue;
      deal.progressSec += dtSec;
      if (deal.progressSec < OFFER_RULES.POINT_OUT_SEC) continue;
      o.pointedOut = { playerId: target.id, untilSec: room.elapsedSec + OFFER_RULES.POINTED_OUT_SEC, nextCallSec: 0 };
      settleDeal(room, deal, 'paid');
    }
  }

  const hunted = o.pointedOut;
  if (!hunted) return;
  const prey = room.players.get(hunted.playerId);
  if (!prey?.alive || room.elapsedSec >= hunted.untilSec) {
    o.pointedOut = null;
  } else if (room.elapsedSec >= hunted.nextCallSec) {
    hunted.nextCallSec = room.elapsedSec + 1;
    callManagerTo(room, prey);
  }
}

/** Finished jobs bring a room's lights back for a while, loudly. */
export function onJobDone(room: ManagedRoom, player: ServerPlayer): void {
  const o = room.offer;
  if (!o || !player.alive) return;
  managerNoise(room, player, OFFER_RULES.JOB_NOISE);
  const roomId = findRoomIdAt(room.arena, player.x, player.y);
  if (roomId) o.litUntilSec.set(roomId, room.elapsedSec + OFFER_RULES.JOB_LIGHT_SEC);
}

// ---------------------------------------------------------------------------
// Phones
// ---------------------------------------------------------------------------

function recordCall(room: ManagedRoom, o: OfferState, phone: Phone, answered: boolean): void {
  o.callLog.push({ clockLabel: shiftTimeLabel(room) ?? '', roomName: phone.roomName, answered });
}

function endCall(room: ManagedRoom, o: OfferState): void {
  const call = o.call;
  if (!call) return;
  const p = room.players.get(call.playerId);
  if (p) p.privateDirty = true;
  o.call = null;
  o.nextRingAtSec = room.elapsedSec + OFFER_RULES.RING_GAP_SEC;
}

function refuse(room: ManagedRoom, o: OfferState, call: Call): void {
  const p = room.players.get(call.playerId);
  if (p && call.deal) {
    o.refused.set(p.id, (o.refused.get(p.id) ?? 0) + 1);
    logEvent(room, 'phone', `${p.name} turned down an offer in ${call.phone.roomName}.`, {
      actorId: p.id,
      roomName: call.phone.roomName
    });
  }
  endCall(room, o);
}

function tickPhones(room: ManagedRoom, o: OfferState): void {
  if (o.phonesOn !== room.arena) {
    o.phones = placePhones(room.arena);
    o.phonesOn = room.arena;
    o.ring = null;
  }
  const now = room.elapsedSec;

  if (o.call) {
    const p = room.players.get(o.call.playerId);
    const gone = !p?.alive || Math.hypot(p.x - o.call.phone.x, p.y - o.call.phone.y) > OFFER_RULES.PHONE_RADIUS + 15;
    if (gone || now >= o.call.untilSec) refuse(room, o, o.call);
    return;
  }
  if (o.ring) {
    if (now < o.ring.untilSec) return;
    recordCall(room, o, o.ring.phone, false);
    callManagerTo(room, o.ring.phone);
    o.ring = null;
    o.nextRingAtSec = now + OFFER_RULES.RING_GAP_SEC;
    return;
  }
  if (now < o.nextRingAtSec || o.phones.length === 0) return;
  const phone = o.phones[cryptoRandomInt(o.phones.length)];
  o.ring = { phone, untilSec: now + OFFER_RULES.RING_SEC };
  o.ringCount += 1;
}

export function answerPhone(room: ManagedRoom, actor: ServerPlayer): ActionAck {
  const o = room.offer;
  if (!o || room.phase !== 'playing') return { ok: false, error: 'Shift is not active.' };
  if (!actor.alive) return { ok: false, error: 'Nobody can hear you on the line.' };
  if (actor.watchingCctv) return { ok: false, error: 'Close CCTV first.' };
  if (isSuspended(room, actor.id)) return { ok: false, error: 'You are suspended this round.' };
  const phone = o.ring?.phone;
  if (!phone) return { ok: false, error: 'No phone is ringing.' };
  if (Math.hypot(actor.x - phone.x, actor.y - phone.y) > OFFER_RULES.PHONE_RADIUS) {
    return { ok: false, error: 'Move closer to the phone.' };
  }

  actor.activeTask = null;
  actor.privateDirty = true;
  o.ring = null;
  recordCall(room, o, phone, true);

  let deal: Deal | null = null;
  let line = 'Good evening. I can keep a seat for you.';
  if (owes(o, actor.id)) line = 'You still owe me a favor.';
  else if (hasSeat(o, actor.id)) line = 'Your seat is waiting. Hang up.';
  else if (livingDeals(room, o).length >= baseSeats(o.startedWith)) line = 'Every seat I had is sold.';
  else {
    deal = draftDeal(room, o, actor, phone);
    if (!deal) line = 'Nothing but static.';
  }
  o.call = { playerId: actor.id, phone, deal, line, untilSec: room.elapsedSec + OFFER_RULES.CALL_SEC };

  for (const p of room.players.values()) {
    if (!p.isBot || p.id === actor.id || !p.alive) continue;
    if (Math.hypot(p.x - phone.x, p.y - phone.y) > 420 || !hasLineOfSight(p.x, p.y, phone.x, phone.y, room.arena.walls)) continue;
    mindOf(o, p.id).sawOnPhone.push({ playerId: actor.id, roomName: phone.roomName });
  }
  return { ok: true };
}

export function replyToOffer(room: ManagedRoom, actor: ServerPlayer, accept: boolean): ActionAck {
  const o = room.offer;
  if (!o || room.phase !== 'playing') return { ok: false, error: 'Shift is not active.' };
  const call = o.call;
  if (!call || call.playerId !== actor.id) return { ok: false, error: 'You are not on the phone.' };
  if (!accept || !call.deal) {
    refuse(room, o, call);
    return { ok: true };
  }
  o.deals.push(call.deal);
  logEvent(room, 'deal', `${actor.name} took a deal in ${call.phone.roomName}: ${call.deal.terms}`, {
    actorId: actor.id,
    targetId: call.deal.targetId,
    roomName: call.phone.roomName
  });
  endCall(room, o);
  return { ok: true };
}

export function mindOf(o: OfferState, botId: string): OfferBotMind {
  let mind = o.minds.get(botId);
  if (!mind) {
    mind = { ringConsidered: 0, answering: false, decideAtSec: 0, nextAimAtSec: 0, sawOnPhone: [] };
    o.minds.set(botId, mind);
  }
  return mind;
}

// ---------------------------------------------------------------------------
// The elevator
// ---------------------------------------------------------------------------

function tickElevator(room: ManagedRoom, o: OfferState): void {
  if (o.boardingUntilSec === null) {
    const stopHour = OFFER_RULES.STOP_HOURS[o.stopsDone];
    if (stopHour === undefined || hourNow(room) < stopHour) return;
    o.boardingUntilSec = room.elapsedSec + OFFER_RULES.BOARDING_SEC;
    room.outbox.notices.push({
      kind: 'warn',
      message: `🛗 The elevator is here. The doors close in ${OFFER_RULES.BOARDING_SEC}s.`
    });
    return;
  }
  if (room.elapsedSec < o.boardingUntilSec) return;

  o.boardingUntilSec = null;
  o.stopsDone += 1;
  const aboard = [...room.players.values()].filter(p => p.alive && isAtElevator(room, p));
  for (const deal of o.deals) {
    if (deal.kind !== 'miss_stop' || deal.status !== 'open' || !room.players.get(deal.playerId)?.alive) continue;
    settleDeal(room, deal, aboard.some(p => p.id === deal.playerId) ? 'broken' : 'paid');
  }
  if (aboard.length >= 2) {
    interruptPhones(room, o);
    startMeeting(room, 'elevator', null, null, aboard);
  } else {
    room.outbox.notices.push({ kind: 'info', message: '🛗 The elevator left with nobody to talk to.' });
  }
}

function interruptPhones(room: ManagedRoom, o: OfferState): void {
  if (o.call) refuse(room, o, o.call);
  o.ring = null;
  o.nextRingAtSec = room.elapsedSec + OFFER_RULES.RING_GAP_SEC;
}

/** 6 AM. Whoever is still in the building stays there. */
function closeLastDoors(room: ManagedRoom, o: OfferState): void {
  interruptPhones(room, o);
  const living = [...room.players.values()].filter(p => p.alive);
  const aboard = living.filter(p => isAtElevator(room, p));
  const debtors = aboard.filter(p => owes(o, p.id));
  const riders = aboard.filter(p => !debtors.includes(p));

  const fates = new Map<string, OfferFate>();
  for (const p of room.players.values()) {
    fates.set(p.id, !p.alive ? 'caught' : debtors.includes(p) ? 'collected' : aboard.includes(p) ? 'escaped' : 'missed');
  }
  for (const p of debtors) {
    logEvent(room, 'elevator', `${p.name} still owed a favor. The Night Manager kept them.`, { targetId: p.id });
  }
  if (debtors.length > 0) {
    room.outbox.notices.push({
      kind: 'error',
      message: `📞 ${debtors.map(p => p.name).join(' and ')} owed the Night Manager a favor and never paid.`
    });
  }

  o.fates = fates;
  o.mustStay = Math.max(0, riders.length - seatsNow(room, o));
  if (o.mustStay > 0) startMeeting(room, 'last_elevator', null, null, riders);
}

export function tickOffer(room: ManagedRoom, dtSec: number): void {
  const o = room.offer;
  if (!o || o.fates) return;
  if (hasShiftEnded(room)) {
    closeLastDoors(room, o);
    return;
  }
  tickDeals(room, o, dtSec);
  tickPhones(room, o);
  tickElevator(room, o);
}

/** After a stop, everything overheard before it has been talked about. */
export function onMeetingEnd(room: ManagedRoom): void {
  const o = room.offer;
  if (!o) return;
  o.callLog = [];
  for (const mind of o.minds.values()) mind.answering = false;
}

// ---------------------------------------------------------------------------
// Votes
// ---------------------------------------------------------------------------

const NO_RESULT = { ejectedId: null, ejectedName: null, ejectedBotId: null, punishmentVotes: null } as const;

function resolveStopVote(room: ManagedRoom, o: OfferState, tallies: MeetingVoteTally[]): MeetingResult {
  const top = tallies[0];
  const tied = tallies.filter(t => t.count === top?.count).length > 1;
  const target = top && !tied ? room.players.get(top.targetId) : undefined;
  if (!target?.alive) {
    const reason = !top ? 'no_votes' : tied ? 'tie' : 'skipped';
    const why = tied ? 'The vote is a tie.' : 'Nobody was named.';
    logEvent(room, 'no_eject', why);
    return { ...NO_RESULT, reason, punishedNames: [], revealText: `${why} The doors open again.`, tallies };
  }

  o.marks.set(target.id, (o.marks.get(target.id) ?? 0) + 1);
  const partner = canPunishMildly(room) ? handcuffPlayer(room, target, tallies) : null;
  const text = partner
    ? `${target.name} starts the 6 AM vote with one vote against them, cuffed to ${partner.name} until the next stop.`
    : `${target.name} starts the 6 AM vote with one vote against them.`;
  logEvent(room, partner ? 'handcuffed' : 'elevator', text, { targetId: target.id });
  return {
    ...NO_RESULT,
    reason: partner ? 'handcuffed' : 'marked',
    punishedNames: partner ? [target.name, partner.name] : [target.name],
    revealText: text,
    tallies
  };
}

const listNames = (people: readonly ServerPlayer[]): string => {
  const names = people.map(p => p.name);
  return names.length <= 1 ? (names[0] ?? 'Nobody') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
};

function resolveLastVote(room: ManagedRoom, o: OfferState, tallies: MeetingVoteTally[]): MeetingResult {
  const against = (p: ServerPlayer): number =>
    (tallies.find(t => t.targetId === p.id)?.count ?? 0) + (o.marks.get(p.id) ?? 0);
  const riders = [...(room.meeting?.attendees ?? [])]
    .map(id => room.players.get(id))
    .filter((p): p is ServerPlayer => p !== undefined);
  // Shuffled first, so the stable sort breaks ties at random.
  const ranked = shuffle(riders).sort((a, b) => against(b) - against(a));
  const mustStay = Math.max(0, riders.length - seatsNow(room, o));
  const stay = ranked.filter(p => !hasSeat(o, p.id)).slice(0, mustStay);
  const last = stay[stay.length - 1];
  const spared = last ? ranked.filter(p => hasSeat(o, p.id) && against(p) > against(last)) : [];

  for (const p of stay) o.fates?.set(p.id, 'voted_off');
  room.stats.ejectedNames.push(...stay.map(p => p.name));
  const lines = [`${listNames(stay)} ${stay.length === 1 ? 'stays' : 'stay'} behind.`];
  if (spared.length > 0) {
    lines.unshift(`The doors will not close on ${listNames(spared)}. That seat was already paid for.`);
  }
  const text = lines.join(' ');
  logEvent(room, 'elevator', text);
  return { ...NO_RESULT, reason: 'left_behind', punishedNames: stay.map(p => p.name), revealText: text, tallies };
}

/** Counts the votes of a meeting only this mode has, or returns null for any other. */
export function resolveOfferVote(room: ManagedRoom): MeetingResult | null {
  const o = room.offer;
  const m = room.meeting;
  if (!o || !m || (m.kind !== 'elevator' && m.kind !== 'last_elevator')) return null;
  const byTarget = new Map<string, string[]>();
  for (const [voterId, targetId] of m.votes) {
    if (targetId !== 'skip') {
      const stats = statsFor(room, voterId);
      stats.votesCast += 1;
      if (o.deals.some(d => d.playerId === targetId)) stats.correctVotes += 1;
    }
    byTarget.set(targetId, [...(byTarget.get(targetId) ?? []), voterId]);
  }
  const tallies = [...byTarget]
    .map(([targetId, voterIds]) => ({
      targetId,
      count: voterIds.length,
      voterIds: room.settings.anonymousVoting ? [] : voterIds
    }))
    .sort((a, b) => b.count - a.count);
  return m.kind === 'elevator' ? resolveStopVote(room, o, tallies) : resolveLastVote(room, o, tallies);
}

export function offerMeetingView(room: ManagedRoom, viewer: ServerPlayer): OfferMeetingView | null {
  const o = room.offer;
  const m = room.meeting;
  if (!o || !m) return null;
  const attending = m.attendees?.has(viewer.id) ?? viewer.alive;
  const informed = attending || !viewer.alive;
  return {
    attending,
    attendeeIds: [...(m.attendees ?? [])],
    callLog: informed ? [...o.callLog] : [],
    marks: [...o.marks].map(([playerId, count]) => ({ playerId, count })),
    seats: seatsNow(room, o),
    mustStay: m.kind === 'last_elevator' ? o.mustStay : 0
  };
}

// ---------------------------------------------------------------------------
// The end
// ---------------------------------------------------------------------------

export function offerEnding(room: ManagedRoom): { winner: MatchWinner; reason: string; winnerIds: string[] } | null {
  const o = room.offer;
  if (!o) return null;
  const people = [...room.players.values()];
  if (!people.some(p => p.alive)) {
    return { winner: 'night_manager', reason: 'The Night Manager caught everyone.', winnerIds: [] };
  }
  if (!o.fates) return null;
  const out = people.filter(p => o.fates?.get(p.id) === 'escaped');
  return out.length > 0
    ? { winner: 'survivors', reason: `6 AM. ${listNames(out)} made it out.`, winnerIds: out.map(p => p.id) }
    : { winner: 'night_manager', reason: '6 AM. The elevator left empty.', winnerIds: [] };
}

export function offerRecap(room: ManagedRoom): OfferRecap | null {
  const o = room.offer;
  if (!o) return null;
  return {
    seats: seatsNow(room, o),
    people: [...room.players.values()].map(p => ({
      playerId: p.id,
      fate: o.fates?.get(p.id) ?? (p.alive ? 'missed' : 'caught'),
      refused: o.refused.get(p.id) ?? 0,
      deals: o.deals
        .filter(d => d.playerId === p.id)
        .map(d => ({ terms: d.terms, status: d.status, clockLabel: d.clockLabel, roomName: d.roomName }))
    }))
  };
}

// ---------------------------------------------------------------------------
// What each player is told
// ---------------------------------------------------------------------------

function phoneStateFor(room: ManagedRoom, o: OfferState, viewer: ServerPlayer, phone: Phone): PhoneView['state'] {
  if (o.ring?.phone.id === phone.id) {
    const near = Math.hypot(viewer.x - phone.x, viewer.y - phone.y) <= OFFER_RULES.RING_HEAR_RADIUS;
    return near ? 'ringing' : 'idle';
  }
  if (o.call?.phone.id === phone.id) {
    const walls = room.lockdownWalls.length > 0 ? [...room.arena.walls, ...room.lockdownWalls] : room.arena.walls;
    return o.call.playerId === viewer.id || couldSee(room, viewer, phone, walls) ? 'busy' : 'idle';
  }
  return 'idle';
}

export function offerViewFor(room: ManagedRoom, viewer: ServerPlayer): OfferView | null {
  const o = room.offer;
  if (!o) return null;
  const now = room.elapsedSec;
  const powerPct = Math.floor(computeTaskBar(room).pct);
  const phones = o.phones.map(p => ({
    id: p.id,
    x: p.x,
    y: p.y,
    roomName: p.roomName,
    state: phoneStateFor(room, o, viewer, p)
  }));
  const call = o.call?.playerId === viewer.id ? o.call : null;
  const deal = latestDeal(o, viewer.id);
  const need = deal?.kind === 'lights_out' ? OFFER_RULES.LIGHTS_OUT_SEC : OFFER_RULES.POINT_OUT_SEC;
  const stopHour = OFFER_RULES.STOP_HOURS[o.stopsDone];
  return {
    seats: seatsFor(o.startedWith, powerPct),
    powerPct,
    nextSeatAtPct: OFFER_RULES.POWER_STEPS.find(step => powerPct < step) ?? null,
    phones,
    ringSecondsLeft: phones.some(p => p.state === 'ringing') && o.ring ? Math.ceil(o.ring.untilSec - now) : null,
    call: call && {
      line: call.line,
      terms: call.deal?.terms ?? null,
      reward: call.deal
        ? call.deal.safePassage
          ? 'A seat nobody can vote away, and I will not touch you.'
          : 'A seat nobody can vote away.'
        : null,
      secondsLeft: Math.max(0, Math.ceil(call.untilSec - now))
    },
    debt: deal && {
      kind: deal.kind,
      terms: deal.terms,
      status: deal.status,
      progress: deal.status === 'paid' ? 1 : Math.min(1, Math.round((deal.progressSec / need) * 20) / 20),
      safePassage: deal.safePassage
    },
    elevator: {
      ...elevatorPos(room),
      radius: OFFER_RULES.ELEVATOR_RADIUS,
      boardingSec: o.boardingUntilSec === null ? null : Math.max(0, Math.ceil(o.boardingUntilSec - now)),
      nextStop: `${stopHour ?? SHIFT_CLOCK_CONSTANTS.HOURS} AM`,
      lastStop: stopHour === undefined,
      inside: viewer.alive && isAtElevator(room, viewer)
    }
  };
}

/** Where a bot should stand to do its side of a deal. */
export function dealSpot(room: ManagedRoom, deal: Deal): Vec2 | null {
  const r = room.arena.rooms.find(z => z.id === deal.roomId);
  return r ? toReachable(room.arena, { x: r.x + r.width / 2, y: r.y + r.height / 2 }) : null;
}
