import {
  NIGHT_CONSTANTS,
  PLAYER_RADIUS,
  SERVER_TICK_MS,
  resolveCirclePropCollisions,
  resolveCircleWallCollisions,
  stepCircleMovement,
  type PunishmentKind,
  type PunishmentView,
  type Vec2,
  type WallSegment
} from '@ns13/shared';
import { findRoute } from './botNav.js';
import { cryptoRandomInt } from './rng.js';
import type { ManagedRoom, ServerPlayer } from './serverTypes.js';
import { couldSee } from './Visibility.js';

const TICK_SEC = SERVER_TICK_MS / 1000;
const LENGTH = NIGHT_CONSTANTS.CUFF_LENGTH;
/** A partner busy with a task or CCTV holds the other in place for this long, then is pulled off it. */
const BUSY_HOLD_SEC = 6;
/** Moving further than this in one tick is a teleport, not walking or a takedown lunge. */
const TELEPORT_PX = 150;
/** A human who has not moved for this long no longer keeps a cuffed bot waiting. */
const IDLE_SEC = 8;
/** Mildest first. */
const SEVERITY: readonly PunishmentKind[] = ['suspend', 'handcuff', 'eject'];

export interface CuffState {
  ids: [string, string];
  /** Where each of them stood after the last tick. */
  last: [Vec2, Vec2] | null;
  busyPullSec: number;
  idleSec: [number, number];
}

export interface PunishState {
  suspendedId: string | null;
  cuffs: CuffState | null;
}

export function createPunishState(): PunishState {
  return { suspendedId: null, cuffs: null };
}

export function onMeetingStart(room: ManagedRoom): void {
  room.night.punish = createPunishState();
}

/** Punishments chosen in the vote stay; cuffed players are moved together in `placeCuffedPair`. */
export function onMeetingEnd(_room: ManagedRoom): void {}

export function onPlayerGone(room: ManagedRoom, playerId: string): void {
  const state = room.night.punish;
  if (state.suspendedId === playerId) state.suspendedId = null;
  if (state.cuffs?.ids.includes(playerId)) releaseCuffs(room);
}

function releaseCuffs(room: ManagedRoom): void {
  for (const id of room.night.punish.cuffs?.ids ?? []) {
    const p = room.players.get(id);
    if (p) p.privateDirty = true;
  }
  room.night.punish.cuffs = null;
}

function livingCount(room: ManagedRoom): number {
  let n = 0;
  for (const p of room.players.values()) if (p.alive) n += 1;
  return n;
}

/** Both cuffed players, or null once either has died or left. */
function cuffedPair(room: ManagedRoom): [ServerPlayer, ServerPlayer] | null {
  const cuffs = room.night.punish.cuffs;
  if (!cuffs) return null;
  const a = room.players.get(cuffs.ids[0]);
  const b = room.players.get(cuffs.ids[1]);
  return a?.alive && b?.alive ? [a, b] : null;
}

export function cuffPartner(room: ManagedRoom, playerId: string): ServerPlayer | null {
  const pair = cuffedPair(room);
  if (!pair) return null;
  if (pair[0].id === playerId) return pair[1];
  return pair[1].id === playerId ? pair[0] : null;
}

export function isSuspended(room: ManagedRoom, playerId: string): boolean {
  return room.night.punish.suspendedId === playerId;
}

export function cuffedToName(room: ManagedRoom, playerId: string): string | null {
  return cuffPartner(room, playerId)?.name ?? null;
}

// ---------------------------------------------------------------------------
// Vote result
// ---------------------------------------------------------------------------

export function countPunishments(
  votes: ReadonlyMap<string, string>,
  punishments: ReadonlyMap<string, PunishmentKind>,
  targetId: string
): Record<PunishmentKind, number> {
  const counts: Record<PunishmentKind, number> = { eject: 0, suspend: 0, handcuff: 0 };
  for (const [voterId, votedFor] of votes) {
    if (votedFor === targetId) counts[punishments.get(voterId) ?? 'eject'] += 1;
  }
  return counts;
}

/** The most common choice; a tie goes to the mildest. */
export function pickPunishment(counts: Readonly<Record<PunishmentKind, number>>): PunishmentKind {
  return SEVERITY.reduce((best, kind) => (counts[kind] > counts[best] ? kind : best));
}

/**
 * With three or fewer alive, one more takedown ends the match, so there may never be another meeting
 * to follow up a mild punishment, and cuffs would leave nobody free for the second meltdown panel.
 */
export function canPunishMildly(room: ManagedRoom): boolean {
  return livingCount(room) >= NIGHT_CONSTANTS.PUNISH_MIN_LIVING;
}

export function suspendPlayer(room: ManagedRoom, target: ServerPlayer): void {
  room.night.punish = { suspendedId: target.id, cuffs: null };
  target.privateDirty = true;
}

/** Cuffs the target to the runner-up in the vote, or to a random other living player. */
export function handcuffPlayer(
  room: ManagedRoom,
  target: ServerPlayer,
  tallies: ReadonlyArray<{ targetId: string; count: number }>
): ServerPlayer | null {
  const others = [...room.players.values()].filter(p => p.alive && p.id !== target.id);
  if (others.length === 0) return null;
  const votesFor = (p: ServerPlayer) => tallies.find(t => t.targetId === p.id)?.count ?? 0;
  const most = Math.max(...others.map(votesFor));
  let pool = others.filter(p => votesFor(p) === most);
  if (most === 0 && pool.some(p => p.connected)) pool = pool.filter(p => p.connected);
  const partner = pool[cryptoRandomInt(pool.length)];
  room.night.punish = {
    suspendedId: null,
    cuffs: { ids: [target.id, partner.id], last: null, busyPullSec: 0, idleSec: [0, 0] }
  };
  target.privateDirty = true;
  partner.privateDirty = true;
  return partner;
}

// ---------------------------------------------------------------------------
// Tether
// ---------------------------------------------------------------------------

function wallsNow(room: ManagedRoom): readonly WallSegment[] {
  return room.lockdownWalls.length > 0 ? [...room.arena.walls, ...room.lockdownWalls] : room.arena.walls;
}

/** How far the collision rules would push someone standing here. */
function overlap(room: ManagedRoom, walls: readonly WallSegment[], p: Vec2): number {
  const { width, height, props } = room.arena;
  const w = resolveCircleWallCollisions(p.x, p.y, PLAYER_RADIUS, walls, width, height);
  const q = resolveCirclePropCollisions(p.x, p.y, PLAYER_RADIUS, props);
  return Math.max(gap(p, w), gap(p, q));
}

function isFree(room: ManagedRoom, walls: readonly WallSegment[], p: Vec2): boolean {
  return overlap(room, walls, p) <= 0.5;
}

/** A free spot next to `anchor` that can be walked to in a straight line. */
function spotBeside(room: ManagedRoom, anchor: ServerPlayer, moverId: string): Vec2 {
  const walls = wallsNow(room);
  const others = [...room.players.values()].filter(p => p.alive && p.id !== anchor.id && p.id !== moverId);
  let crowded: Vec2 | null = null;
  for (const radius of [56, 72, 42]) {
    for (let i = 0; i < 16; i++) {
      const angle = (i / 16) * Math.PI * 2;
      const at = (r: number): Vec2 => ({ x: anchor.x + Math.cos(angle) * r, y: anchor.y + Math.sin(angle) * r });
      let clear = true;
      for (let r = 8; r < radius + 8 && clear; r += 8) clear = isFree(room, walls, at(Math.min(r, radius)));
      if (!clear) continue;
      const spot = at(radius);
      if (others.every(o => Math.hypot(o.x - spot.x, o.y - spot.y) >= 40)) return spot;
      crowded ??= spot;
    }
  }
  return crowded ?? { x: anchor.x, y: anchor.y };
}

function placeBeside(room: ManagedRoom, mover: ServerPlayer, anchor: ServerPlayer): void {
  const spot = spotBeside(room, anchor, mover.id);
  mover.x = spot.x;
  mover.y = spot.y;
  mover.lastFootprintX = spot.x;
  mover.lastFootprintY = spot.y;
  if (mover.brain) {
    mover.brain.lastX = spot.x;
    mover.brain.lastY = spot.y;
    mover.brain.route = [];
  }
}

/** Runs once the living have their new spawn points after a meeting. */
export function placeCuffedPair(room: ManagedRoom): void {
  const cuffs = room.night.punish.cuffs;
  const pair = cuffedPair(room);
  if (!cuffs || !pair) return;
  placeBeside(room, pair[1], pair[0]);
  cuffs.last = null;
}

const isBusy = (p: ServerPlayer): boolean => Boolean(p.activeTask) || p.watchingCctv;
const isSteering = (p: ServerPlayer): boolean => !isBusy(p) && Math.hypot(p.moveX, p.moveY) > 0.05;
const gap = (a: Vec2, b: Vec2): number => Math.hypot(b.x - a.x, b.y - a.y);

function stopWork(p: ServerPlayer): void {
  if (p.activeTask) {
    p.activeTask = null;
    p.privateDirty = true;
  }
  // The room loop closes a feed that has run out, with its usual cooldown.
  if (p.watchingCctv) p.cctvRemainingSec = 0;
}

function pull(room: ManagedRoom, walls: readonly WallSegment[], p: ServerPlayer, toward: Vec2, dist: number): void {
  const { width, height, props } = room.arena;
  const step = (goal: Vec2): Vec2 => {
    const d = gap(p, goal);
    if (d < 1e-3) return { x: p.x, y: p.y };
    const move = Math.min(dist, d);
    return stepCircleMovement(
      p.x, p.y, (goal.x - p.x) / d, (goal.y - p.y) / d, 1, walls, width, height, move, undefined, props
    );
  };
  let next = step(toward);
  // Someone standing still cannot steer around a corner, so the chain leads them along a walkable path.
  if (!isSteering(p) && gap(p, toward) - gap(next, toward) < dist * 0.5) {
    const start = { x: p.x, y: p.y };
    const via = findRoute(room.arena, walls, start, toward).find(w => gap(start, w) > 2);
    if (via) next = step(via);
  }
  // Where furniture stands close to a wall, ordinary movement can squeeze into it. The chain must not.
  if (overlap(room, walls, next) > Math.max(0.5, overlap(room, walls, p))) return;
  p.x = next.x;
  p.y = next.y;
}

export function enforceCuffs(room: ManagedRoom): void {
  const cuffs = room.night.punish.cuffs;
  if (!cuffs) return;
  const pair = cuffedPair(room);
  // With three left a meltdown needs people at both panels at once.
  if (!pair || (room.sabotage.kind === 'meltdown' && !canPunishMildly(room))) {
    releaseCuffs(room);
    return;
  }

  const [a, b] = pair;
  const last = cuffs.last;
  pair.forEach((p, i) => {
    cuffs.idleSec[i] = isSteering(p) || isBusy(p) ? 0 : cuffs.idleSec[i] + TICK_SEC;
  });

  if (last && gap(a, b) > LENGTH) {
    if (gap(a, last[0]) > TELEPORT_PX) placeBeside(room, b, a);
    else if (gap(b, last[1]) > TELEPORT_PX) placeBeside(room, a, b);
  }
  if (gap(a, b) > LENGTH) tighten(room, cuffs, pair);
  else cuffs.busyPullSec = 0;
  cuffs.last = [{ x: a.x, y: a.y }, { x: b.x, y: b.y }];
}

function tighten(room: ManagedRoom, cuffs: CuffState, pair: readonly [ServerPlayer, ServerPlayer]): void {
  const [a, b] = pair;
  const walls = wallsNow(room);

  if ((isBusy(a) && isSteering(b)) || (isBusy(b) && isSteering(a))) {
    cuffs.busyPullSec += TICK_SEC;
    if (cuffs.busyPullSec >= BUSY_HOLD_SEC) {
      pair.filter(isBusy).forEach(stopWork);
      cuffs.busyPullSec = 0;
    }
  }

  // A busy partner is an anchor and an empty seat weighs nothing; otherwise both give way equally.
  const weight = (p: ServerPlayer): number => (isBusy(p) ? 0 : p.isBot || p.connected ? 1 : 1000);
  const total = weight(a) + weight(b);
  if (total === 0) return;

  const excess = Math.min(gap(a, b) - LENGTH, 60);
  const from = [{ x: a.x, y: a.y }, { x: b.x, y: b.y }];
  if (weight(a) > 0) pull(room, walls, a, from[1], (excess * weight(a)) / total);
  if (weight(b) > 0) pull(room, walls, b, from[0], (excess * weight(b)) / total);

  // If one is stuck, the other has to make up the difference.
  for (const [p, other] of [[a, b], [b, a]] as const) {
    const left = gap(a, b) - LENGTH;
    if (left > 0.01 && isSteering(p)) pull(room, walls, p, other, Math.min(left, 60));
  }

  // Both are caught on something: whoever is still pulling stays where they were.
  const last = cuffs.last;
  if (!last) return;
  pair.forEach((p, i) => {
    if (gap(a, b) > Math.max(LENGTH, gap(last[0], last[1])) + 0.01 && isSteering(p) && isFree(room, walls, last[i])) {
      p.x = last[i].x;
      p.y = last[i].y;
    }
  });

  // Sliding along furniture can leave two people who both pull further apart than they walked.
  const walked = gap(from[0], from[1]);
  if (!pair.every(isSteering) || gap(a, b) <= Math.max(LENGTH, walked)) return;
  const back = last.every(q => isFree(room, walls, q)) && gap(last[0], last[1]) <= walked ? last : from;
  pair.forEach((p, i) => {
    p.x = back[i].x;
    p.y = back[i].y;
  });
}

// ---------------------------------------------------------------------------
// Bots
// ---------------------------------------------------------------------------

/** The partner a cuffed bot should stay with right now, or null when the bot may do its own thing. */
export function cuffLeaderFor(room: ManagedRoom, bot: ServerPlayer): ServerPlayer | null {
  const cuffs = room.night.punish.cuffs;
  const partner = cuffPartner(room, bot.id);
  if (!cuffs || !partner) return null;
  const partnerIdx = cuffs.ids[0] === partner.id ? 0 : 1;

  if (!partner.isBot) {
    return partner.connected && cuffs.idleSec[partnerIdx] < IDLE_SEC ? partner : null;
  }
  // Two bots: the more urgent goal wins, otherwise they take turns.
  const urgency = (p: ServerPlayer): number => {
    if (isBusy(p)) return 3;
    if (p.brain?.goal?.kind === 'report') return 2;
    return p.brain?.goal?.kind === 'repair' ? 1 : 0;
  };
  const diff = urgency(partner) - urgency(bot);
  if (diff !== 0) return diff > 0 ? partner : null;
  return Math.floor(room.elapsedSec / 30) % 2 === partnerIdx ? partner : null;
}

// ---------------------------------------------------------------------------
// View
// ---------------------------------------------------------------------------

/** The part of the chain this viewer can see, so an end around a corner is not given away. */
function visibleLink(room: ManagedRoom, viewer: ServerPlayer, a: ServerPlayer, b: ServerPlayer): PunishmentView['cuffLink'] {
  const steps = 12;
  const at = (i: number): Vec2 => ({ x: a.x + ((b.x - a.x) * i) / steps, y: a.y + ((b.y - a.y) * i) / steps });
  let from = 0;
  let to = steps;
  // Players themselves always know where the other end of their own chain is.
  if (viewer.id !== a.id && viewer.alive) {
    const walls = wallsNow(room);
    const seesA = couldSee(room, viewer, a, walls);
    const seesB = couldSee(room, viewer, b, walls);
    if (!seesA && !seesB) return null;
    if (!seesB) {
      to = 0;
      while (couldSee(room, viewer, at(to + 1), walls)) to += 1;
    } else if (!seesA) {
      from = steps;
      while (couldSee(room, viewer, at(from - 1), walls)) from -= 1;
    }
  }
  const round = (p: Vec2): Vec2 => ({ x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10 });
  return { a: round(at(from)), b: round(at(to)) };
}

/** When the viewer is cuffed, `cuffLink.a` is always their own end. */
export function punishmentViewFor(room: ManagedRoom, viewer: ServerPlayer): PunishmentView {
  const view: PunishmentView = { suspended: null, cuffed: [], cuffLink: null };
  if (room.phase !== 'playing') return view;
  const { suspendedId } = room.night.punish;
  const suspended = suspendedId ? room.players.get(suspendedId) : undefined;
  if (suspended?.alive) view.suspended = { name: suspended.name, botId: suspended.botId };
  const pair = cuffedPair(room);
  if (pair) {
    const [a, b] = pair[1].id === viewer.id ? [pair[1], pair[0]] : pair;
    view.cuffed = pair.map(p => ({ name: p.name, botId: p.botId }));
    view.cuffLink = visibleLink(room, viewer, a, b);
  }
  return view;
}
