import {
  NIGHT_CONSTANTS,
  OFFER_RULES,
  PLAYER_RADIUS,
  PLAYER_SPEED,
  hasLineOfSight,
  roleCanTakedown,
  shiftHourAt,
  stepCircleMovement,
  type ActionAck,
  type ArenaBlueprint,
  type FxKind,
  type ManagerAggression,
  type ManagerMode,
  type NightManagerView,
  type Vec2,
  type WallSegment
} from '@ns13/shared';
import { findRoute, toReachable } from './botNav.js';
import { logEvent, roomNameAt } from './MatchLog.js';
import { downPlayer, pushIntel } from './PowerEngine.js';
import { isSuspended } from './PunishmentEngine.js';
import { cryptoRandomInt } from './rng.js';
import { buildShiftClockView, isThirteenthHour } from './ShiftClock.js';
import { findRoomIdAt } from './SpawnResolver.js';
import type { ManagedRoom, ServerPlayer } from './serverTypes.js';
import { hasSafePassage } from './OfferEngine.js';
import { couldSee } from './Visibility.js';

interface ManagerProfile {
  START_DELAY_SEC: number;
  POST_MEETING_DELAY_SEC: number;
  KILL_RETREAT_SEC: number;
  /** Play time after a kill before it comes back uncalled. Carries over meetings. */
  KILL_COOLDOWN_SEC: number;
  /** One more is allowed during The 13th Hour. */
  MAX_KILLS_PER_ROUND: number;
  HUNT_SPEED: number;
  /** Scales how far off it notices footsteps, failed tasks and lights. Lures are always heard. */
  SENSES: number;
  LOSE_INTEREST_SEC: number;
  /** Nobody is caught sooner than this after being alerted. */
  WARNING_SEC: number;
}

export const MANAGER_PROFILES: Readonly<Record<ManagerAggression, Readonly<ManagerProfile>>> = {
  calm: {
    START_DELAY_SEC: 35,
    POST_MEETING_DELAY_SEC: 30,
    KILL_RETREAT_SEC: 30,
    KILL_COOLDOWN_SEC: 150,
    MAX_KILLS_PER_ROUND: 1,
    HUNT_SPEED: 248,
    SENSES: 0.75,
    LOSE_INTEREST_SEC: 3,
    WARNING_SEC: 2
  },
  normal: {
    START_DELAY_SEC: 25,
    POST_MEETING_DELAY_SEC: 25,
    KILL_RETREAT_SEC: 25,
    KILL_COOLDOWN_SEC: 80,
    MAX_KILLS_PER_ROUND: 1,
    HUNT_SPEED: 252,
    SENSES: 0.95,
    LOSE_INTEREST_SEC: 3.5,
    WARNING_SEC: 1.5
  },
  relentless: {
    START_DELAY_SEC: 15,
    POST_MEETING_DELAY_SEC: 15,
    KILL_RETREAT_SEC: 20,
    KILL_COOLDOWN_SEC: 40,
    MAX_KILLS_PER_ROUND: 2,
    HUNT_SPEED: 270,
    SENSES: 1.15,
    LOSE_INTEREST_SEC: 6,
    WARNING_SEC: 1
  }
};

/** The rules on Normal. The other levels replace the profile part, see `managerRules`. */
export const MANAGER_RULES = {
  ...MANAGER_PROFILES.normal,
  /** After a badge shield throws it back. */
  SHIELD_RETREAT_SEC: 15,
  ROAM_SPEED: 150,
  INVESTIGATE_SPEED: 200,
  CATCH_RADIUS: PLAYER_RADIUS * 2,
  /** Someone still and unlit is only found if it stays on top of them, so it can brush past. */
  HIDDEN_TOUCH_SEC: 0.8,
  /** Heard at full walking speed. Slower walking carries less far. */
  WALK_NOISE: 330,
  FAIL_NOISE: 520,
  LURE_NOISE: 950,
  LIGHT_RANGE: 340,
  /** Footsteps behind a wall are quieter. */
  WALL_MUFFLE: 0.6,
  /** With nothing left to hear it stops this far short, so freezing in the dark works. */
  LISTEN_DISTANCE: 75,
  FAIL_COOLDOWN_SEC: 2,
  FIRST_LURE_SEC: 20,
  LURE_HEARD_RADIUS: 800,
  /** A lure that rings while it is away can still call it back for this long. */
  LURE_CALL_SEC: 15,
  DREAD_RADIUS: 620
} as const;

export type ManagerRules = Omit<typeof MANAGER_RULES, keyof ManagerProfile> & Readonly<ManagerProfile>;

const RULES_BY_LEVEL: Readonly<Record<ManagerAggression, ManagerRules>> = {
  calm: { ...MANAGER_RULES, ...MANAGER_PROFILES.calm },
  normal: MANAGER_RULES,
  relentless: { ...MANAGER_RULES, ...MANAGER_PROFILES.relentless }
};

const LEVELS: readonly ManagerAggression[] = ['calm', 'normal', 'relentless'];

export function managerRules(room: ManagedRoom): ManagerRules {
  const chosen = room.settings.managerAggression;
  if (!room.offer || !room.clock) return RULES_BY_LEVEL[chosen];
  // The only killer in The Offer, so it gets worse as the night goes on.
  const later = shiftHourAt(room.clock.sec, room.clock.hourSec) >= OFFER_RULES.MANAGER_WORSE_HOUR ? 1 : 0;
  const rules = RULES_BY_LEVEL[LEVELS[Math.min(LEVELS.length - 1, LEVELS.indexOf(chosen) + later)]];
  const fewer = Math.max(1, OFFER_RULES.MANAGER_TUNED_FOR / room.offer.startedWith);
  return { ...rules, KILL_COOLDOWN_SEC: rules.KILL_COOLDOWN_SEC * fewer };
}

/** The most a player may move and still be silent. A half-pushed touch stick counts as sneaking. */
const SILENT_SPEED = PLAYER_SPEED * NIGHT_CONSTANTS.SNEAK_SPEED_FACTOR + 1;
const SCORE_FADE_PER_SEC = 150;
const PREY_BONUS = 50;
const MAX_ERRAND_SEC = 12;
const ALERT_COOLDOWN_SEC = 6;
/** Prey that got away for this long is warned again before it can be caught. */
const WARNING_MEMORY_SEC = 3;
const MIN_SPAWN_DISTANCE = 200;

interface Noise extends Vec2 {
  radius: number;
}

interface Target extends Vec2 {
  /** How loud it was where the manager stood. Fades, so newer noises take over. */
  score: number;
  preyId: string | null;
}

/** How a bot that has noticed the manager is dealing with it. Two cuffed bots share one of these. */
export interface BotWariness {
  untilSec: number;
  seenAtSec: number;
  huntedAtSec: number;
  hidingSec: number;
  hidTickAtSec: number;
  fleeRoute: Vec2[];
  /** Whichever of a cuffed pair is running in front. */
  leadId: string;
  repathAtSec: number;
  nextNoticeSec: number;
  checkAtSec: number;
  checkFrom: Vec2;
}

export interface ManagerState {
  /** On the floor right now. */
  active: boolean;
  x: number;
  y: number;
  angle: number;
  mode: ManagerMode;
  dormantSec: number;
  killsThisRound: number;
  /** Left of the cooldown after its last kill. */
  cooldownSec: number;
  /** Everyone alerted to it lately, and when it last was after them. */
  warned: Map<string, { atSec: number; lastSec: number }>;
  target: Target | null;
  touching: { id: string; sec: number } | null;
  /** Time since the target was last heard or seen. */
  quietSec: number;
  /** Time spent on the current target, so an unreachable noise is given up on. */
  errandSec: number;
  roamTo: Vec2 | null;
  pauseSec: number;
  route: Vec2[];
  routeTo: Vec2 | null;
  repathSec: number;
  progressSec: number;
  progressFrom: Vec2;
  stuckCount: number;
  alertReadyAtSec: number;
  noises: Noise[];
  lures: Array<Vec2 & { ringAtSec: number }>;
  /** A lure that rang while it was away. */
  call: (Vec2 & { untilSec: number }) | null;
  /** Here only because of a lure, so it leaves once that is dealt with. */
  calledOut: boolean;
  lureReadyAtSec: Map<string, number>;
  failReadyAtSec: Map<string, number>;
  /** The floor it was placed on. A different one means its position is meaningless. */
  arena: ArenaBlueprint | null;
  waryBots: Map<string, BotWariness>;
  botSightings: Map<string, { atSec: number; roomName: string | null }>;
}

export function createManagerState(rules: ManagerRules = MANAGER_RULES): ManagerState {
  return {
    active: false,
    x: 0,
    y: 0,
    angle: 0,
    mode: 'dormant',
    dormantSec: rules.START_DELAY_SEC,
    killsThisRound: 0,
    cooldownSec: 0,
    warned: new Map(),
    target: null,
    touching: null,
    quietSec: 0,
    errandSec: 0,
    roamTo: null,
    pauseSec: 0,
    route: [],
    routeTo: null,
    repathSec: 0,
    progressSec: 0,
    progressFrom: { x: 0, y: 0 },
    stuckCount: 0,
    alertReadyAtSec: 0,
    noises: [],
    lures: [],
    call: null,
    calledOut: false,
    lureReadyAtSec: new Map(),
    failReadyAtSec: new Map(),
    arena: null,
    waryBots: new Map(),
    botSightings: new Map()
  };
}

export function startManager(room: ManagedRoom): void {
  room.night.manager = createManagerState(managerRules(room));
}

const distance = (a: Vec2, b: Vec2): number => Math.hypot(a.x - b.x, a.y - b.y);

function wallsOf(room: ManagedRoom): readonly WallSegment[] {
  return room.lockdownWalls.length > 0 ? [...room.arena.walls, ...room.lockdownWalls] : room.arena.walls;
}

function retreat(m: ManagerState, sec: number): void {
  m.active = false;
  m.mode = 'dormant';
  m.dormantSec = sec;
  m.target = null;
  m.touching = null;
  m.roamTo = null;
  m.route = [];
  m.noises = [];
  m.warned.clear();
  m.call = null;
  m.calledOut = false;
}

export function onMeetingStart(room: ManagedRoom): void {
  const m = room.night.manager;
  retreat(m, managerRules(room).POST_MEETING_DELAY_SEC);
  m.lures = [];
}

/** Players get their new spawn points after this, so it only picks its own spot once the delay is over. */
export function onMeetingEnd(room: ManagedRoom): void {
  const m = room.night.manager;
  retreat(m, managerRules(room).POST_MEETING_DELAY_SEC);
  m.killsThisRound = 0;
}

/** Out of its reach altogether: ghosts, vents, spawn protection, the locked-up and those it owes safe passage. */
function isExposed(room: ManagedRoom, p: ServerPlayer): boolean {
  return p.alive && !p.inShaftId && p.spawnProtectionSec <= 0 && !isSuspended(room, p.id) && !hasSafePassage(room, p.id);
}

function isInDark(room: ManagedRoom, p: Vec2): boolean {
  if (room.powerOutage) return true;
  const roomId = findRoomIdAt(room.arena, p.x, p.y);
  return roomId !== null && (buildShiftClockView(room)?.darkRoomIds.includes(roomId) ?? false);
}

/** A switched-on flashlight gives its owner away, unless they stand still in the dark. */
function isLit(room: ManagedRoom, p: ServerPlayer): boolean {
  return !p.lightOff && !(Math.hypot(p.vx, p.vy) < 1 && isInDark(room, p));
}

/** Places it in the room that is furthest from every living player and out of their sight. */
function appear(room: ManagedRoom, m: ManagerState): boolean {
  const living = [...room.players.values()].filter(p => p.alive);
  const walls = wallsOf(room);
  let best: Vec2 | null = null;
  let bestScore = -Infinity;
  for (const r of room.arena.rooms) {
    const spot = toReachable(room.arena, { x: r.x + r.width / 2, y: r.y + r.height / 2 });
    let score = Infinity;
    for (const p of living) {
      const d = distance(p, spot);
      const seen = d < 500 && hasLineOfSight(p.x, p.y, spot.x, spot.y, walls);
      score = Math.min(score, seen ? d / 2 : d);
    }
    if (score > bestScore) {
      bestScore = score;
      best = spot;
    }
  }
  if (!best || bestScore < MIN_SPAWN_DISTANCE) return false;
  m.active = true;
  m.mode = 'roam';
  m.arena = room.arena;
  m.x = best.x;
  m.y = best.y;
  m.target = null;
  m.roamTo = null;
  m.route = [];
  m.pauseSec = 1;
  m.progressSec = 0;
  m.progressFrom = { ...best };
  m.stuckCount = 0;
  return true;
}

interface Sensed extends Target {
  inSight: boolean;
}

/** The most noticeable thing right now, or null when the floor is quiet and dark. */
function sense(room: ManagedRoom, m: ManagerState, walls: readonly WallSegment[]): Sensed | null {
  const late = isThirteenthHour(room) ? 1.35 : 1;
  const reach = late * managerRules(room).SENSES;
  let best: Sensed | null = null;
  const consider = (s: Sensed) => {
    if (s.score > 0 && (!best || s.score > best.score)) best = s;
  };

  for (const n of m.noises) {
    consider({ x: n.x, y: n.y, score: n.radius * late - distance(m, n), preyId: null, inSight: false });
  }
  for (const p of room.players.values()) {
    if (!isExposed(room, p)) continue;
    const d = distance(m, p);
    if (d > MANAGER_RULES.LIGHT_RANGE * reach) continue;
    const inSight = hasLineOfSight(m.x, m.y, p.x, p.y, walls);
    const speed = Math.hypot(p.vx, p.vy);
    let score = 0;
    if (speed > SILENT_SPEED) {
      const radius = MANAGER_RULES.WALK_NOISE * Math.min(1, speed / PLAYER_SPEED) * reach;
      score = radius * (inSight ? 1 : MANAGER_RULES.WALL_MUFFLE) - d;
    }
    if (inSight && isLit(room, p)) score = Math.max(score, MANAGER_RULES.LIGHT_RANGE * reach - d);
    if (score > 0 && p.id === m.target?.preyId) score += PREY_BONUS;
    consider({ x: p.x, y: p.y, score, preyId: p.id, inSight });
  }
  return best;
}

/** Tells one player something at the manager's spot, without giving that spot away if they cannot see it. */
function pushManagerFx(room: ManagedRoom, p: ServerPlayer, kind: FxKind): void {
  const at = couldSee(room, p, room.night.manager, wallsOf(room)) ? room.night.manager : p;
  room.outbox.fx.push({ playerIds: [p.id], fx: { kind, x: Math.round(at.x), y: Math.round(at.y) } });
}

/** The first moment someone is hunted or touched. They get `WARNING_SEC` to react from here. */
function warn(room: ManagedRoom, m: ManagerState, prey: ServerPlayer, walls: readonly WallSegment[]): void {
  const now = room.elapsedSec;
  const known = m.warned.get(prey.id);
  if (known && now - known.lastSec <= WARNING_MEMORY_SEC) {
    known.lastSec = now;
    return;
  }
  m.warned.set(prey.id, { atSec: now, lastSec: now });
  pushManagerFx(room, prey, 'manager_alert');
  if (now < m.alertReadyAtSec) return;
  m.alertReadyAtSec = now + ALERT_COOLDOWN_SEC;
  for (const p of room.players.values()) {
    if (p.id !== prey.id && couldSee(room, p, m, walls)) pushManagerFx(room, p, 'manager_alert');
  }
}

function hadWarning(room: ManagedRoom, m: ManagerState, playerId: string): boolean {
  const w = m.warned.get(playerId);
  return w !== undefined && room.elapsedSec - w.atSec >= managerRules(room).WARNING_SEC - 1e-6;
}

function updateTarget(room: ManagedRoom, m: ManagerState, dtSec: number, walls: readonly WallSegment[]): void {
  const sensed = sense(room, m, walls);
  m.noises = [];
  const old = m.target;
  if (old) old.score = Math.max(0, old.score - SCORE_FADE_PER_SEC * dtSec);

  if (sensed && (!old || sensed.score >= old.score || (sensed.preyId !== null && sensed.preyId === old.preyId))) {
    const samePrey = sensed.preyId !== null && sensed.preyId === old?.preyId;
    const hunting = sensed.preyId !== null && (sensed.inSight || (samePrey && m.mode === 'hunt'));
    if (!samePrey) m.errandSec = 0;
    m.target = { x: sensed.x, y: sensed.y, score: sensed.score, preyId: sensed.preyId };
    m.quietSec = 0;
    const prey = hunting && sensed.preyId ? room.players.get(sensed.preyId) : undefined;
    if (prey) warn(room, m, prey, walls);
    m.mode = hunting ? 'hunt' : 'investigate';
  } else if (old) {
    m.quietSec += dtSec;
    // A second without a sign of its prey and it slows down to look around.
    if (m.quietSec > 1) m.mode = 'investigate';
  }
  if (!m.target) return;

  m.errandSec += dtSec;
  const patience = managerRules(room).LOSE_INTEREST_SEC * (isThirteenthHour(room) ? 1.75 : 1);
  // It still walks over to a noise it heard once, and only starts losing interest when it gets there.
  const waiting = m.target.preyId !== null || distance(m, m.target) <= MANAGER_RULES.LISTEN_DISTANCE + 5;
  if (!waiting && m.errandSec < MAX_ERRAND_SEC) m.quietSec = Math.min(m.quietSec, 1);
  if (m.quietSec >= patience || (m.target.preyId === null && m.errandSec >= MAX_ERRAND_SEC + patience)) {
    m.target = null;
    m.mode = 'roam';
    m.roamTo = null;
    m.route = [];
    m.pauseSec = 0.5;
  }
}

function pickRoamSpot(room: ManagedRoom, m: ManagerState): Vec2 {
  const here = findRoomIdAt(room.arena, m.x, m.y);
  const others = room.arena.rooms.filter(r => r.id !== here);
  const r = others[cryptoRandomInt(others.length)] ?? room.arena.rooms[0];
  return toReachable(room.arena, { x: r.x + r.width / 2, y: r.y + r.height / 2 });
}

function speedOf(room: ManagedRoom, m: ManagerState): number {
  // It closes in slowly at first, so the warning is also a head start.
  if (m.mode === 'hunt' && m.target?.preyId && !hadWarning(room, m, m.target.preyId)) return MANAGER_RULES.ROAM_SPEED;
  const base =
    m.mode === 'hunt'
      ? managerRules(room).HUNT_SPEED
      : m.mode === 'investigate'
        ? MANAGER_RULES.INVESTIGATE_SPEED
        : MANAGER_RULES.ROAM_SPEED;
  return base + (isThirteenthHour(room) ? 20 : 0);
}

function move(room: ManagedRoom, m: ManagerState, dtSec: number, walls: readonly WallSegment[]): void {
  m.repathSec -= dtSec;
  let goal: Vec2;
  if (m.target) {
    goal = m.target;
    const stale = m.quietSec > 0 || m.target.preyId === null;
    if (
      stale &&
      distance(m, goal) <= MANAGER_RULES.LISTEN_DISTANCE &&
      hasLineOfSight(m.x, m.y, goal.x, goal.y, walls)
    ) {
      m.angle += Math.sin(m.quietSec * 2.2) * 1.4 * dtSec;
      m.progressSec = 0;
      return;
    }
  } else {
    if (m.pauseSec > 0) {
      m.pauseSec -= dtSec;
      m.progressSec = 0;
      return;
    }
    if (m.roamTo && distance(m, m.roamTo) < 24) {
      m.roamTo = null;
      m.route = [];
      m.pauseSec = 1 + Math.random() * 2;
      return;
    }
    m.roamTo ??= pickRoamSpot(room, m);
    goal = m.roamTo;
  }

  const moved = !m.routeTo || distance(m.routeTo, goal) > 24;
  if (m.repathSec <= 0 && (moved || m.route.length === 0 || m.repathSec < -2)) {
    m.route = findRoute(room.arena, walls, { x: m.x, y: m.y }, goal, m.stuckCount > 0);
    m.routeTo = { x: goal.x, y: goal.y };
    m.repathSec = 0.25;
  }
  while (m.route.length > 0 && distance(m, m.route[0]) < 8) m.route.shift();
  const next = m.route[0];
  if (next) {
    const dx = next.x - m.x;
    const dy = next.y - m.y;
    const d = Math.hypot(dx, dy);
    const speed = Math.min(speedOf(room, m), d / dtSec);
    const step = stepCircleMovement(
      m.x, m.y, dx / d, dy / d, dtSec, walls, room.arena.width, room.arena.height, speed, PLAYER_RADIUS, room.arena.props
    );
    m.x = step.x;
    m.y = step.y;
    m.angle = Math.atan2(dy, dx);
  }

  m.progressSec += dtSec;
  if (m.progressSec < 1) return;
  m.stuckCount = distance(m, m.progressFrom) < 15 ? m.stuckCount + 1 : 0;
  m.progressSec = 0;
  m.progressFrom = { x: m.x, y: m.y };
  if (m.stuckCount > 0) m.route = [];
  if (m.stuckCount >= 3) {
    // Shut in or out by a sealed door: do something else.
    m.stuckCount = 0;
    m.target = null;
    m.roamTo = null;
    m.mode = 'roam';
  }
}

function retreatSec(room: ManagedRoom, sec: number): number {
  return isThirteenthHour(room) ? sec / 2 : sec;
}

function strike(room: ManagedRoom, m: ManagerState, target: ServerPlayer): void {
  const medic = [...room.players.values()].find(p => p.role === 'medic' && p.shieldTargetId === target.id);
  if (medic) {
    medic.shieldTargetId = null;
    pushIntel(room, medic, 'shield_alert', `Badge Shield deflected an attack on ${target.name}!`, 'good');
    room.outbox.fx.push({
      playerIds: [...new Set([target.id, medic.id])],
      fx: { kind: 'clang', x: target.x, y: target.y }
    });
    retreat(m, retreatSec(room, MANAGER_RULES.SHIELD_RETREAT_SEC));
    return;
  }

  const where = roomNameAt(room, target.x, target.y);
  logEvent(room, 'manager_kill', `The Night Manager caught ${target.name}${where ? ` in ${where}` : ''}.`, {
    targetId: target.id,
    roomName: where
  });
  room.outbox.fx.push({
    playerIds: [target.id],
    fx: {
      kind: 'manager_attack',
      x: Math.round(target.x),
      y: Math.round(target.y),
      victimName: target.name,
      victimBotId: target.botId
    }
  });
  downPlayer(room, target, NIGHT_CONSTANTS.MANAGER_KILLER_ID);
  const rules = managerRules(room);
  m.killsThisRound += 1;
  m.cooldownSec = rules.KILL_COOLDOWN_SEC;
  retreat(m, retreatSec(room, rules.KILL_RETREAT_SEC));
}

function ringLures(room: ManagedRoom, m: ManagerState): void {
  const due = m.lures.filter(l => room.elapsedSec >= l.ringAtSec);
  if (due.length === 0) return;
  m.lures = m.lures.filter(l => room.elapsedSec < l.ringAtSec);
  for (const l of due) {
    callManagerTo(room, l);
    const playerIds = [...room.players.values()]
      .filter(p => distance(p, l) <= MANAGER_RULES.LURE_HEARD_RADIUS)
      .map(p => p.id);
    // Position only: nobody may learn who planted it.
    room.outbox.fx.push({ playerIds, fx: { kind: 'lure', x: Math.round(l.x), y: Math.round(l.y) } });
  }
}

function catchAnyoneTouched(
  room: ManagedRoom,
  m: ManagerState,
  dtSec: number,
  walls: readonly WallSegment[]
): void {
  let hidden: ServerPlayer | null = null;
  for (const p of room.players.values()) {
    if (!isExposed(room, p) || distance(m, p) > MANAGER_RULES.CATCH_RADIUS) continue;
    if (!hasLineOfSight(m.x, m.y, p.x, p.y, walls)) continue;
    if (Math.hypot(p.vx, p.vy) >= 1 || isLit(room, p)) {
      warn(room, m, p, walls);
      if (!hadWarning(room, m, p.id)) continue;
      strike(room, m, p);
      return;
    }
    if (!hidden || p.id === m.touching?.id) hidden = p;
  }
  if (!hidden) {
    m.touching = null;
    return;
  }
  const sec = (m.touching?.id === hidden.id ? m.touching.sec : 0) + dtSec;
  m.touching = { id: hidden.id, sec };
  if (sec < MANAGER_RULES.HIDDEN_TOUCH_SEC) return;
  // Found. It stays right there, so sneaking off is the way out.
  warn(room, m, hidden, walls);
  if (hadWarning(room, m, hidden.id)) strike(room, m, hidden);
  else if (m.mode !== 'hunt') {
    m.target = { x: hidden.x, y: hidden.y, score: MANAGER_RULES.CATCH_RADIUS, preyId: hidden.id };
    m.mode = 'hunt';
    m.quietSec = 0;
    m.errandSec = 0;
  }
}

export function tickManager(room: ManagedRoom, dtSec: number): void {
  const m = room.night.manager;
  ringLures(room, m);
  if (m.active && m.arena !== room.arena) retreat(m, managerRules(room).POST_MEETING_DELAY_SEC);

  const rules = managerRules(room);
  const late = isThirteenthHour(room);
  m.cooldownSec = Math.max(0, m.cooldownSec - dtSec * (late ? 2 : 1));
  const resting = m.cooldownSec > 0 || m.killsThisRound >= rules.MAX_KILLS_PER_ROUND + (late ? 1 : 0);

  if (!m.active) {
    m.dormantSec = Math.max(0, m.dormantSec - dtSec * (late ? 2 : 1));
    if (m.call && room.elapsedSec > m.call.untilSec) m.call = null;
    const call = m.call;
    if (m.dormantSec > 0 || (resting && !call)) return;
    if (!appear(room, m)) {
      m.dormantSec = 2;
      return;
    }
    m.call = null;
    m.calledOut = resting;
    if (call) {
      m.target = { x: call.x, y: call.y, score: MANAGER_RULES.LURE_NOISE, preyId: null };
      m.mode = 'investigate';
      m.quietSec = 0;
      m.errandSec = 0;
    }
    return;
  }

  const walls = wallsOf(room);
  updateTarget(room, m, dtSec, walls);
  if (m.calledOut && !m.target) {
    if (resting) {
      retreat(m, 0);
      return;
    }
    m.calledOut = false;
  }
  move(room, m, dtSec, walls);
  catchAnyoneTouched(room, m, dtSec, walls);
}

export function lure(room: ManagedRoom, actor: ServerPlayer): ActionAck {
  if (room.phase !== 'playing') return { ok: false, error: 'Shift is not active.' };
  if (!actor.alive) return { ok: false, error: 'Eliminated players cannot use abilities.' };
  if (!roleCanTakedown(actor.role)) return { ok: false, error: 'You cannot plant a lure.' };
  if (isSuspended(room, actor.id)) return { ok: false, error: 'You are suspended this round.' };
  if (actor.watchingCctv) return { ok: false, error: 'Close CCTV first.' };
  if (actor.inShaftId) return { ok: false, error: 'Exit the service shaft first.' };
  const left = lureCooldownFor(room, actor) ?? 0;
  if (left > 0) return { ok: false, error: `Lure recharging (${Math.ceil(left)}s).` };

  const m = room.night.manager;
  m.lureReadyAtSec.set(actor.id, room.elapsedSec + NIGHT_CONSTANTS.LURE_COOLDOWN_SEC);
  m.lures.push({ x: actor.x, y: actor.y, ringAtSec: room.elapsedSec + NIGHT_CONSTANTS.LURE_DELAY_SEC });
  actor.privateDirty = true;
  return { ok: true };
}

/** A mini-game only runs in the client, so the server just checks that one is open. */
export function taskFailed(room: ManagedRoom, actor: ServerPlayer): ActionAck {
  if (room.phase !== 'playing' || !actor.alive || !actor.activeTask) return { ok: false };
  const m = room.night.manager;
  if (room.elapsedSec < (m.failReadyAtSec.get(actor.id) ?? 0)) return { ok: false };
  m.failReadyAtSec.set(actor.id, room.elapsedSec + MANAGER_RULES.FAIL_COOLDOWN_SEC);
  m.noises.push({ x: actor.x, y: actor.y, radius: MANAGER_RULES.FAIL_NOISE * managerRules(room).SENSES });
  return { ok: true };
}

export function managerNoise(room: ManagedRoom, at: Vec2, radius: number): void {
  const m = room.night.manager;
  if (m.active) m.noises.push({ x: at.x, y: at.y, radius: radius * managerRules(room).SENSES });
}

/** Talking on the radio carries about as far as walking. */
export function radioNoise(room: ManagedRoom, actor: ServerPlayer): void {
  managerNoise(room, actor, MANAGER_RULES.WALK_NOISE);
}

/** Draws it to a spot like a lure does, even while it is away. */
export function callManagerTo(room: ManagedRoom, at: Vec2): void {
  const m = room.night.manager;
  if (m.active) m.noises.push({ x: at.x, y: at.y, radius: MANAGER_RULES.LURE_NOISE });
  else m.call = { x: at.x, y: at.y, untilSec: room.elapsedSec + MANAGER_RULES.LURE_CALL_SEC };
}

export function lureCooldownFor(room: ManagedRoom, p: ServerPlayer): number | null {
  if (!p.alive || !roleCanTakedown(p.role)) return null;
  const readyAt = room.night.manager.lureReadyAtSec.get(p.id) ?? MANAGER_RULES.FIRST_LURE_SEC;
  return Math.max(0, Math.round((readyAt - room.elapsedSec) * 10) / 10);
}

export function managerViewFor(
  room: ManagedRoom,
  viewer: ServerPlayer
): { manager: NightManagerView | null; managerDread: number } {
  const m = room.night.manager;
  if (!room.settings.nightManager || room.phase !== 'playing' || !m.active || m.arena !== room.arena) {
    return { manager: null, managerDread: 0 };
  }
  const manager = couldSee(room, viewer, m, wallsOf(room))
    ? {
        x: Math.round(m.x * 10) / 10,
        y: Math.round(m.y * 10) / 10,
        angle: Math.round(m.angle * 100) / 100,
        mode: m.mode
      }
    : null;
  // Coarse steps, so it cannot be turned back into an exact distance.
  const near = 1 - (distance(m, viewer) - 60) / (MANAGER_RULES.DREAD_RADIUS - 60);
  return {
    manager,
    managerDread: viewer.alive ? Math.round(Math.max(0, Math.min(1, near)) * 20) / 20 : 0
  };
}
