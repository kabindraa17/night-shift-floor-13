import {
  beamScale,
  isInVision,
  type RoomZone,
  type SecretGoalKind,
  type SecretGoalRecap,
  type SecretGoalView,
  type Vec2,
  type VisionParams
} from '@ns13/shared';
import { isHelping } from './PairEngine.js';
import { cryptoRandomInt } from './rng.js';
import type { ManagedRoom, ServerPlayer } from './serverTypes.js';
import { buildShiftClockView } from './ShiftClock.js';
import { findRoomIdAt } from './SpawnResolver.js';
import { apparentPlayer } from './Visibility.js';

export const GOAL_RULES = {
  SAMPLE_SEC: 0.2,
  /** Someone out of view still counts as being where they were last seen for this long. */
  SEEN_SEC: 2.5,
  ALONE_RANGE: 240,
  FOLLOW_RANGE: 200,
  CROWD_RANGE: 260,
  CROWD_SIZE: 3,
  /** Visits closer together than this are one visit. */
  VISIT_GAP_SEC: 5,
  VISIT_MIN_SEC: 0.5,
  /** Time spent with company before leaving last means anything. */
  SHARED_SEC: 1,
  LEFT_SEC: 1,
  /** The owner sees seconds move in about this many steps. */
  SHOWN_STEPS: 5
} as const;

const TARGETS: Record<SecretGoalKind, number> = {
  alone_with: 10,
  visit_room: 3,
  stand_still: 20,
  follow: 30,
  crowd: 25,
  lights_out: 40,
  last_to_leave: 2
};

interface GoalTrack {
  x: number;
  y: number;
  awaySec: number;
  insideSec: number;
  sharedSec: number;
  /** Seconds since stepping out of the room, or null while no exit is being judged. */
  leftSec: number | null;
  /** Where each look was last seen. Two players who look the same share one entry. */
  seen: Map<string, { atSec: number; spots: Vec2[] }>;
}

export interface GoalEntry {
  view: SecretGoalView;
  /** Exact progress. Only the rounded number in `view` is ever sent. */
  raw: number;
  targetId: string | null;
  zone: { id: string; name: string } | null;
  track: GoalTrack | null;
}

/** How a bot is getting on with acting out its goal. */
export interface GoalPursuit {
  untilSec: number;
  nextSec: number;
  sessions: number;
  dark: boolean;
}

export interface GoalState {
  goals: Map<string, GoalEntry>;
  pursuits: Map<string, GoalPursuit>;
  sinceSampleSec: number;
}

export function createGoalState(): GoalState {
  return { goals: new Map(), pursuits: new Map(), sinceSampleSec: 0 };
}

const inside = (r: RoomZone, p: Vec2): boolean =>
  p.x >= r.x && p.x <= r.x + r.width && p.y >= r.y && p.y <= r.y + r.height;

export function goalZone(room: ManagedRoom, entry: GoalEntry): RoomZone | null {
  return room.arena.rooms.find(r => r.id === entry.zone?.id && r.name === entry.zone.name) ?? null;
}

// ---------------------------------------------------------------------------
// Handing out goals
// ---------------------------------------------------------------------------

/** Everyone the crew still believes to be alive, so picks never hint at an unreported death. */
function believedAlive(room: ManagedRoom, owner: ServerPlayer): ServerPlayer[] {
  return [...room.players.values()].filter(p => p.id !== owner.id && !p.publiclyDead);
}

function zonesFor(room: ManagedRoom, minConsoles: number): RoomZone[] {
  return room.arena.rooms.filter(
    r =>
      r.kind !== 'corridor' &&
      room.arena.botWaypoints.some(w => inside(r, w)) &&
      room.arena.taskNodes.filter(n => n.roomId === r.id).length >= minConsoles
  );
}

function possibleKinds(room: ManagedRoom, others: number): SecretGoalKind[] {
  const kinds: SecretGoalKind[] = [];
  if (zonesFor(room, 0).length > 0) {
    kinds.push('visit_room', 'stand_still');
    if (others >= 3) kinds.push('last_to_leave');
  }
  if (others >= 2) kinds.push('alone_with', 'follow');
  if (others >= GOAL_RULES.CROWD_SIZE + 2) kinds.push('crowd');
  // The flashlight switch only exists while the Night Manager is on.
  if (room.settings.nightManager) kinds.push('lights_out');
  return kinds;
}

function goalText(kind: SecretGoalKind, target: number, who: string, where: string): string {
  switch (kind) {
    case 'alone_with':
      return `Be alone with ${who} for ${target} seconds.`;
    case 'visit_room':
      return `Visit ${where} ${target} separate times.`;
    case 'stand_still':
      return `Stand still in ${where} for ${target} seconds without working.`;
    case 'follow':
      return `Stay close to ${who} for ${target} seconds.`;
    case 'crowd':
      return `Be near ${GOAL_RULES.CROWD_SIZE} or more others for ${target} seconds.`;
    case 'lights_out':
      return `Spend ${target} seconds with your flashlight off.`;
    case 'last_to_leave':
      return `Be the last one out of ${where} ${target} times.`;
  }
}

function giveGoal(room: ManagedRoom, owner: ServerPlayer, wanted?: SecretGoalKind): GoalEntry | null {
  const { goals } = room.night.goals;
  const others = believedAlive(room, owner);
  const kinds = possibleKinds(room, others.length);
  const uses = (kind: SecretGoalKind) => {
    let n = 0;
    for (const [id, g] of goals) if (id !== owner.id && g.view.kind === kind) n += 1;
    return n;
  };
  const fewest = Math.min(...kinds.map(uses));
  const pool = wanted ? kinds.filter(k => k === wanted) : kinds.filter(k => uses(k) === fewest);
  if (pool.length === 0) return null;

  const kind = pool[cryptoRandomInt(pool.length)];
  const target = TARGETS[kind];
  const who = kind === 'alone_with' || kind === 'follow' ? others[cryptoRandomInt(others.length)] : null;
  let where: RoomZone | null = null;
  if (kind === 'visit_room' || kind === 'stand_still' || kind === 'last_to_leave') {
    // Being last out needs a room that people come to.
    const busy = kind === 'last_to_leave' ? zonesFor(room, 2) : [];
    const zones = busy.length > 0 ? busy : zonesFor(room, 0);
    where = zones[cryptoRandomInt(zones.length)];
  }
  const entry: GoalEntry = {
    view: {
      kind,
      text: goalText(kind, target, who?.name ?? '', where?.name ?? ''),
      progress: 0,
      target,
      unit: kind === 'visit_room' || kind === 'last_to_leave' ? 'times' : 'sec',
      done: false
    },
    raw: 0,
    targetId: who?.id ?? null,
    zone: where && { id: where.id, name: where.name },
    track: null
  };
  goals.set(owner.id, entry);
  owner.privateDirty = true;
  return entry;
}

/** Gives one player a new goal of a chosen kind. For tests. */
export function debugGiveGoal(room: ManagedRoom, owner: ServerPlayer, kind: SecretGoalKind): GoalEntry | null {
  return giveGoal(room, owner, kind);
}

export function startGoals(room: ManagedRoom): void {
  room.night.goals = createGoalState();
  for (const p of room.players.values()) giveGoal(room, p);
}

/** Uses only what is public: a target who died unreported still looks like a valid one. */
function stillPossible(room: ManagedRoom, owner: ServerPlayer, entry: GoalEntry): boolean {
  if (entry.targetId !== null) {
    const target = room.players.get(entry.targetId);
    return target !== undefined && !target.publiclyDead;
  }
  if (entry.zone) {
    return (
      goalZone(room, entry) !== null &&
      (entry.view.kind !== 'last_to_leave' || believedAlive(room, owner).length > 0)
    );
  }
  return entry.view.kind !== 'crowd' || believedAlive(room, owner).length >= GOAL_RULES.CROWD_SIZE;
}

function refreshGoals(room: ManagedRoom): void {
  const { goals, pursuits } = room.night.goals;
  for (const id of [...goals.keys()]) {
    if (room.players.has(id)) continue;
    goals.delete(id);
    pursuits.delete(id);
  }
  for (const p of room.players.values()) {
    const entry = goals.get(p.id);
    if (!p.alive || !entry || entry.view.done || stillPossible(room, p, entry)) continue;
    if (giveGoal(room, p)) p.privateDirty = true;
  }
}

// ---------------------------------------------------------------------------
// Progress
// ---------------------------------------------------------------------------

const SILHOUETTE: readonly Vec2[] = [
  { x: 0, y: 0 },
  { x: -14, y: 0 },
  { x: 14, y: 0 },
  { x: 0, y: -14 },
  { x: 0, y: 14 }
];

/**
 * The same area the client leaves lit. Snapshots carry a little more than that, so judging goals by
 * them would hint at people standing just outside the light.
 */
export function litArea(room: ManagedRoom, p: ServerPlayer, darkRooms: readonly string[]): VisionParams {
  const at = findRoomIdAt(room.arena, p.x, p.y);
  const inDark = at !== null && darkRooms.includes(at) && !room.powerOutage;
  return {
    originX: p.x,
    originY: p.y,
    aimAngle: p.aimAngle,
    walls: room.lockdownWalls.length > 0 ? [...room.arena.walls, ...room.lockdownWalls] : room.arena.walls,
    visionStyle: room.settings.visionStyle,
    powerOutage: room.powerOutage,
    nightVision: p.faction === 'antagonist' || p.role === 'rogue_agent',
    lightOff: p.lightOff,
    visionScale: room.clock ? beamScale(inDark, p.batteryPct) : 1
  };
}

function lookAround(room: ManagedRoom, p: ServerPlayer, track: GoalTrack, darkRooms: readonly string[]): void {
  const vision = litArea(room, p, darkRooms);
  const now = new Map<string, Vec2[]>();
  for (const o of room.players.values()) {
    if (o.id === p.id || !o.alive || o.inShaftId) continue;
    if (!SILHOUETTE.some(s => isInVision(vision, o.x + s.x, o.y + s.y))) continue;
    // Killers are shown who their own allies are; everyone else goes by looks.
    const ally = p.faction === 'antagonist' && o.faction === 'antagonist';
    const look = ally ? o.id : apparentPlayer(room, o).id;
    const spots = now.get(look) ?? [];
    spots.push({ x: o.x, y: o.y });
    now.set(look, spots);
  }
  for (const [look, spots] of now) track.seen.set(look, { atSec: room.elapsedSec, spots });
  for (const [look, s] of track.seen) {
    if (room.elapsedSec - s.atSec > GOAL_RULES.SEEN_SEC) track.seen.delete(look);
  }
}

function countNear(p: Vec2, spots: readonly Vec2[], range: number): number {
  return spots.filter(s => Math.hypot(s.x - p.x, s.y - p.y) <= range).length;
}

/** Exact progress earned since the last sample. */
function earned(room: ManagedRoom, p: ServerPlayer, entry: GoalEntry, track: GoalTrack, stepSec: number): number {
  const spots = [...track.seen.values()].flatMap(s => s.spots);
  const targetSpots = (entry.targetId !== null && track.seen.get(entry.targetId)?.spots) || [];
  const zone = goalZone(room, entry);
  const isInside = zone !== null && inside(zone, p);

  switch (entry.view.kind) {
    case 'alone_with':
      return spots.length === 1 && countNear(p, targetSpots, GOAL_RULES.ALONE_RANGE) === 1 ? stepSec : 0;
    case 'follow':
      return countNear(p, targetSpots, GOAL_RULES.FOLLOW_RANGE) > 0 ? stepSec : 0;
    case 'crowd':
      return countNear(p, spots, GOAL_RULES.CROWD_RANGE) >= GOAL_RULES.CROWD_SIZE ? stepSec : 0;
    case 'lights_out':
      return p.lightOff ? stepSec : 0;
    case 'stand_still': {
      const moved = Math.hypot(p.x - track.x, p.y - track.y) >= 1;
      return isInside && !moved && !p.activeTask && !p.repairActive && !isHelping(room, p) ? stepSec : 0;
    }
    case 'visit_room': {
      if (!isInside) {
        track.awaySec = track.insideSec > 0 ? stepSec : track.awaySec + stepSec;
        track.insideSec = 0;
        return 0;
      }
      track.insideSec += stepSec;
      if (track.awaySec < GOAL_RULES.VISIT_GAP_SEC || track.insideSec < GOAL_RULES.VISIT_MIN_SEC) return 0;
      track.awaySec = 0;
      return 1;
    }
    case 'last_to_leave': {
      // Judged by who this player saw in there: waiting for someone unseen would give them away.
      const company = zone !== null && spots.some(s => inside(zone, s));
      if (isInside) {
        track.leftSec = null;
        if (company) track.sharedSec += stepSec;
        track.insideSec += stepSec;
        return 0;
      }
      if (track.insideSec === 0) return 0;
      track.leftSec = (track.leftSec ?? 0) + stepSec;
      const last = !company && track.sharedSec >= GOAL_RULES.SHARED_SEC;
      if (last && track.leftSec < GOAL_RULES.LEFT_SEC) return 0;
      track.insideSec = 0;
      track.sharedSec = 0;
      track.leftSec = null;
      return last ? 1 : 0;
    }
  }
}

function shownProgress({ raw, view }: GoalEntry): number {
  if (raw >= view.target - 1e-6) return view.target;
  if (view.unit === 'times') return Math.floor(raw);
  const step = Math.max(1, Math.round(view.target / GOAL_RULES.SHOWN_STEPS));
  return Math.floor((raw + 1e-6) / step) * step;
}

export function tickGoals(room: ManagedRoom, dtSec: number): void {
  const state = room.night.goals;
  state.sinceSampleSec += dtSec;
  if (state.sinceSampleSec < GOAL_RULES.SAMPLE_SEC - 1e-6) return;
  const stepSec = state.sinceSampleSec;
  state.sinceSampleSec = 0;

  refreshGoals(room);
  const darkRooms = buildShiftClockView(room)?.darkRoomIds ?? [];
  for (const p of room.players.values()) {
    const entry = state.goals.get(p.id);
    if (!entry || entry.view.done || !p.alive || !p.connected) continue;
    if (p.inShaftId || p.watchingCctv) {
      if (entry.track) {
        entry.track.seen.clear();
        entry.track.insideSec = 0;
        entry.track.sharedSec = 0;
        entry.track.leftSec = null;
      }
      continue;
    }
    if (!entry.track) {
      const zone = goalZone(room, entry);
      const startsInside = zone !== null && inside(zone, p);
      entry.track = {
        x: p.x,
        y: p.y,
        awaySec: startsInside ? 0 : GOAL_RULES.VISIT_GAP_SEC,
        insideSec: 0,
        sharedSec: 0,
        leftSec: null,
        seen: new Map()
      };
    }
    const { track, view } = entry;
    lookAround(room, p, track, darkRooms);
    entry.raw += earned(room, p, entry, track, stepSec);
    track.x = p.x;
    track.y = p.y;

    const shown = shownProgress(entry);
    if (shown === view.progress) continue;
    view.progress = shown;
    p.privateDirty = true;
    if (shown >= view.target) view.done = true;
  }
}

/** Everyone is about to be moved, so nothing seen or entered before the meeting carries over. */
export function onMeetingEnd(room: ManagedRoom): void {
  const { goals, pursuits } = room.night.goals;
  refreshGoals(room);
  for (const entry of goals.values()) entry.track = null;
  for (const pursuit of pursuits.values()) pursuit.untilSec = 0;
}

export function goalFor(room: ManagedRoom, p: ServerPlayer): SecretGoalView | null {
  const entry = room.night.goals.goals.get(p.id);
  return entry ? { ...entry.view } : null;
}

export function goalRecap(room: ManagedRoom): SecretGoalRecap[] {
  const out: SecretGoalRecap[] = [];
  for (const p of room.players.values()) {
    const view = room.night.goals.goals.get(p.id)?.view;
    if (view) out.push({ playerId: p.id, text: view.text, done: view.done });
  }
  return out;
}
