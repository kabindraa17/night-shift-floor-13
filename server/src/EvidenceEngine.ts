import crypto from 'node:crypto';
import {
  NIGHT_CONSTANTS,
  SHIFT_BOT_MAP,
  hasLineOfSight,
  segmentClearance,
  type ActionAck,
  type EvidenceItemView,
  type EvidenceKind,
  type EvidencePickupView,
  type NightAction,
  type PresentedEvidenceView,
  type RoomZone,
  type ShiftBotId,
  type Vec2,
  type WallSegment
} from '@ns13/shared';
import { isReachable, toReachable } from './botNav.js';
import { logEvent } from './MatchLog.js';
import { isSuspended } from './NightFeatures.js';
import { chance, cryptoRandomInt, shuffle } from './rng.js';
import { shiftTimeLabel } from './ShiftClock.js';
import type { ManagedRoom, ServerPlayer } from './serverTypes.js';
import { apparentPlayer, couldSee } from './Visibility.js';

export const EVIDENCE_RULES = {
  FORGES_PER_MATCH: 1,
  DESTROYS_PER_MATCH: 2,
  MAX_ON_FLOOR: 8,
  /** No more ambient items appear while this many lie around. */
  AMBIENT_FLOOR_MAX: 3,
  AMBIENT_FIRST_SEC: 25,
  AMBIENT_MIN_SEC: 45,
  AMBIENT_RAND_SEC: 30,
  SECOND_ITEM_CHANCE: 0.5,
  /** Badge entries older than this are not listed on a log. */
  ENTRY_WINDOW_SEC: 60,
  /** A still belongs to a scene only if it was taken this close to it in time. */
  STILL_WINDOW_SEC: 12
} as const;

const SAMPLE_SEC = 0.25;
const SAMPLES_PER_STILL = 4;
const TRAIL_SAMPLES = 8;
const RECORD_KEEP_SEC = 120;
/** Stepping back over a doorway this soon is not logged as another visit. */
const REENTRY_SEC = 5;
/** A killer further off than this (a Stun Shot) left no tracks by the body. */
const TRACK_RANGE = 100;
const NAMES_ON_LOG = 3;
const COMPASS = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'] as const;
const KINDS: readonly EvidenceKind[] = ['badge_log', 'cctv_still', 'footprint_cast'];
export const EVIDENCE_LABEL: Record<EvidenceKind, string> = {
  badge_log: 'badge log',
  cctv_still: 'camera still',
  footprint_cast: 'footprint cast'
};

/** Who someone appears to be. A disguised Mimic is recorded as the player it copied. */
interface Look {
  playerId: string;
  name: string;
  botId: ShiftBotId;
}

interface EntryRecord extends Look {
  roomId: string;
  atSec: number;
  label: string;
}

interface StillRecord {
  cameraId: string;
  atSec: number;
  label: string;
  seen: Look[];
}

interface Draft {
  kind: EvidenceKind;
  title: string;
  detail: string;
  /** Players the text points at, for bots reading it. */
  pointsTo: string[];
  roomId: string | null;
}

export interface EvidenceItem extends Draft {
  id: string;
  forgedBy: string | null;
}

interface Pickup {
  item: EvidenceItem;
  x: number;
  y: number;
}

interface Presented {
  meetingId: number;
  item: EvidenceItem;
  presenterId: string;
  presenterName: string;
}

interface Scene extends Vec2 {
  roomId: string | null;
  roomName: string;
  label: string;
  entries: EntryRecord[];
  victimId: string;
  killerId: string;
}

export interface EvidenceState {
  arena: ManagedRoom['arena'] | null;
  meetingsSeen: number;
  sampleSec: number;
  sampleCount: number;
  ambientSec: number;
  roomOf: Map<string, string | null>;
  lastPos: Map<string, Vec2>;
  trails: Map<string, Vec2[]>;
  entries: EntryRecord[];
  stills: StillRecord[];
  scene: Scene | null;
  floor: Pickup[];
  carried: Map<string, EvidenceItem[]>;
  presented: Presented[];
  forgesUsed: Map<string, number>;
  destroysUsed: Map<string, number>;
}

export type EvidenceAction = Extract<NightAction, { kind: `evidence_${string}` }>;

export function createEvidenceState(): EvidenceState {
  return {
    arena: null,
    meetingsSeen: 0,
    sampleSec: 0,
    sampleCount: 0,
    ambientSec: EVIDENCE_RULES.AMBIENT_FIRST_SEC,
    roomOf: new Map(),
    lastPos: new Map(),
    trails: new Map(),
    entries: [],
    stills: [],
    scene: null,
    floor: [],
    carried: new Map(),
    presented: [],
    forgesUsed: new Map(),
    destroysUsed: new Map()
  };
}

export function startEvidence(room: ManagedRoom): void {
  room.night.evidence = createEvidenceState();
  room.night.evidence.arena = room.arena;
  samplePlayers(room, [...room.players.values()]);
}

// ---------------------------------------------------------------------------
// What really happened
// ---------------------------------------------------------------------------

function wallsOf(room: ManagedRoom): readonly WallSegment[] {
  return room.lockdownWalls.length > 0 ? [...room.arena.walls, ...room.lockdownWalls] : room.arena.walls;
}

function zoneAt(room: ManagedRoom, p: Vec2): RoomZone | null {
  return (
    room.arena.rooms.find(r => p.x >= r.x && p.x <= r.x + r.width && p.y >= r.y && p.y <= r.y + r.height) ?? null
  );
}

function timeLabel(room: ManagedRoom): string {
  return shiftTimeLabel(room) ?? `${Math.round(room.elapsedSec)}s`;
}

function lookOf(room: ManagedRoom, p: ServerPlayer): Look {
  return {
    playerId: apparentPlayer(room, p).id,
    name: p.disguisedName ?? p.name,
    botId: p.disguisedAsBotId ?? p.botId
  };
}

function samplePlayers(room: ManagedRoom, players: readonly ServerPlayer[]): void {
  const s = room.night.evidence;
  for (const p of players) {
    if (p.inShaftId) {
      // Shafts have no badge reader, so climbing out somewhere else is not an entry.
      s.roomOf.delete(p.id);
      s.trails.delete(p.id);
      s.lastPos.set(p.id, { x: p.x, y: p.y });
      continue;
    }
    s.lastPos.set(p.id, { x: p.x, y: p.y });
    const trail = s.trails.get(p.id) ?? [];
    trail.push({ x: p.x, y: p.y });
    if (trail.length > TRAIL_SAMPLES) trail.shift();
    s.trails.set(p.id, trail);

    const zoneId = zoneAt(room, p)?.id ?? null;
    const before = s.roomOf.get(p.id);
    s.roomOf.set(p.id, zoneId);
    if (before === undefined || zoneId === null || zoneId === before) continue;
    const look = lookOf(room, p);
    const again = s.entries.some(
      e => e.playerId === look.playerId && e.roomId === zoneId && room.elapsedSec - e.atSec < REENTRY_SEC
    );
    if (!again) s.entries.push({ ...look, roomId: zoneId, atSec: room.elapsedSec, label: timeLabel(room) });
  }
}

function sampleCameras(room: ManagedRoom): void {
  if (room.powerOutage) return;
  const s = room.night.evidence;
  const walls = wallsOf(room);
  for (const cam of room.arena.cctvCameras) {
    const seen: Look[] = [];
    for (const p of room.players.values()) {
      if (!p.alive || p.inShaftId || Math.hypot(p.x - cam.x, p.y - cam.y) > cam.viewRadius) continue;
      if (hasLineOfSight(cam.x, cam.y, p.x, p.y, walls)) seen.push(lookOf(room, p));
    }
    if (seen.length > 0) {
      s.stills.push({ cameraId: cam.id, atSec: room.elapsedSec, label: timeLabel(room), seen });
    }
  }
}

/** The floor or the seating changed under us: positions no longer say how anybody walked. */
function syncWorld(room: ManagedRoom): void {
  const s = room.night.evidence;
  if (s.arena !== room.arena) {
    if (s.arena && s.arena.id !== room.arena.id) {
      startEvidence(room);
      return;
    }
    s.arena = room.arena;
    for (const f of s.floor) Object.assign(f, settle(room, f));
  }
  if (s.meetingsSeen !== room.stats.meetingsHeld) {
    s.meetingsSeen = room.stats.meetingsHeld;
    s.roomOf.clear();
    s.trails.clear();
  }
}

/** Moves floor items off new walls at once, so no snapshot shows one out of reach. */
export function onMeetingEnd(room: ManagedRoom): void {
  syncWorld(room);
}

export function tickEvidence(room: ManagedRoom, dtSec: number): void {
  syncWorld(room);
  const s = room.night.evidence;

  // Covers players who were voted out or left, not just takedowns.
  for (const id of [...s.carried.keys()]) {
    if (!room.players.get(id)?.alive) dropCarried(room, id);
  }

  s.sampleSec += dtSec;
  if (s.sampleSec >= SAMPLE_SEC - 1e-9) {
    s.sampleSec = 0;
    samplePlayers(room, [...room.players.values()].filter(p => p.alive));
    s.sampleCount += 1;
    if (s.sampleCount % SAMPLES_PER_STILL === 0) {
      sampleCameras(room);
      const fresh = (r: { atSec: number }) => room.elapsedSec - r.atSec <= RECORD_KEEP_SEC;
      s.entries = s.entries.filter(fresh);
      s.stills = s.stills.filter(fresh);
    }
  }

  s.ambientSec -= dtSec;
  if (s.ambientSec <= 0) {
    s.ambientSec = EVIDENCE_RULES.AMBIENT_MIN_SEC + Math.random() * EVIDENCE_RULES.AMBIENT_RAND_SEC;
    if (s.floor.length < EVIDENCE_RULES.AMBIENT_FLOOR_MAX) dropAmbient(room);
  }
}

// ---------------------------------------------------------------------------
// Wording. Real and forged items both come from these three functions.
// ---------------------------------------------------------------------------

function badgeDraft(zone: { id: string | null; name: string }, entries: readonly EntryRecord[], label: string): Draft {
  const latest = new Map<string, EntryRecord>();
  for (const e of entries) {
    latest.delete(e.playerId);
    latest.set(e.playerId, e);
  }
  const listed = [...latest.values()].slice(-NAMES_ON_LOG);
  return {
    kind: 'badge_log',
    title: `Badge log: ${zone.name}`,
    detail:
      listed.length > 0
        ? `Last badges into ${zone.name}: ${listed.map(e => `${e.name} (${e.label})`).join(', ')}.`
        : `No badge entered ${zone.name} in the ${EVIDENCE_RULES.ENTRY_WINDOW_SEC}s before ${label}.`,
    pointsTo: listed.map(e => e.playerId),
    roomId: zone.id
  };
}

function stillDraft(
  camera: { name: string; roomId: string },
  zoneName: string,
  count: number,
  shown: Look,
  label: string
): Draft {
  const color = SHIFT_BOT_MAP[shown.botId].colorName;
  return {
    kind: 'cctv_still',
    title: `Camera still: ${camera.name}`,
    detail: `${count} ${count === 1 ? 'person' : 'people'} near ${zoneName} at ${label}. ${count === 1 ? 'They wore' : 'One wore'} ${color}.`,
    pointsTo: [shown.playerId],
    roomId: camera.roomId
  };
}

function castDraft(zone: { id: string | null; name: string }, label: string, finding: string, pointsTo: string[]): Draft {
  return {
    kind: 'footprint_cast',
    title: `Footprint cast: ${zone.name}`,
    detail: `Tracks found in ${zone.name} at ${label} ${finding}.`,
    pointsTo,
    roomId: zone.id
  };
}

function pairFinding(a: Look, b: Look): { finding: string; pointsTo: string[] } {
  const [first, second] = shuffle([a, b]);
  return { finding: `match ${first.name} or ${second.name}`, pointsTo: [first.playerId, second.playerId] };
}

/** Somebody else the tracks could belong to. Only skips deaths that everyone knows about. */
function pickDecoy(room: ManagedRoom, excludeIds: readonly string[], skipAntagonists = false): Look | null {
  const pool = [...room.players.values()].filter(
    p => !p.publiclyDead && !excludeIds.includes(p.id) && !(skipAntagonists && p.faction === 'antagonist')
  );
  if (pool.length === 0) return null;
  const p = pool[cryptoRandomInt(pool.length)];
  return { playerId: p.id, name: p.name, botId: p.botId };
}

// ---------------------------------------------------------------------------
// Real evidence
// ---------------------------------------------------------------------------

function entriesInto(room: ManagedRoom, zoneId: string | null): EntryRecord[] {
  return room.night.evidence.entries.filter(
    e => e.roomId === zoneId && room.elapsedSec - e.atSec <= EVIDENCE_RULES.ENTRY_WINDOW_SEC
  );
}

function draftFromStill(room: ManagedRoom, still: StillRecord, avoidId: string | null): Draft | null {
  const cam = room.arena.cctvCameras.find(c => c.id === still.cameraId);
  if (!cam) return null;
  const others = still.seen.filter(l => l.playerId !== avoidId);
  const pool = others.length > 0 ? others : still.seen;
  const zoneName = room.arena.rooms.find(r => r.id === cam.roomId)?.name ?? cam.name;
  return stillDraft(cam, zoneName, still.seen.length, pool[cryptoRandomInt(pool.length)], still.label);
}

function sceneDraft(room: ManagedRoom, kind: EvidenceKind, scene: Scene): Draft | null {
  const s = room.night.evidence;
  const zone = { id: scene.roomId, name: scene.roomName };
  const byManager = scene.killerId === NIGHT_CONSTANTS.MANAGER_KILLER_ID;

  if (kind === 'badge_log') {
    if (scene.roomId === null) return null;
    // Naming a passer-by would suggest a bot did what the Night Manager did.
    if (byManager && scene.entries.some(e => e.playerId !== scene.victimId)) return null;
    return badgeDraft(zone, scene.entries, scene.label);
  }

  if (kind === 'cctv_still') {
    const near = s.stills.filter(st => {
      const cam = room.arena.cctvCameras.find(c => c.id === st.cameraId);
      return (
        cam !== undefined &&
        room.elapsedSec - st.atSec <= EVIDENCE_RULES.STILL_WINDOW_SEC &&
        Math.hypot(cam.x - scene.x, cam.y - scene.y) <= cam.viewRadius &&
        !(byManager && st.seen.some(l => l.playerId !== scene.victimId))
      );
    });
    const latest = near[near.length - 1];
    return latest ? draftFromStill(room, latest, scene.victimId) : null;
  }

  if (byManager) return castDraft(zone, scene.label, 'match nobody on this shift', []);
  const killer = room.players.get(scene.killerId);
  if (!killer || killer.id === scene.victimId) return null;
  if (Math.hypot(killer.x - scene.x, killer.y - scene.y) > TRACK_RANGE) return null;

  const look = lookOf(room, killer);
  const decoy = look.playerId === scene.victimId ? null : pickDecoy(room, [look.playerId, killer.id, scene.victimId]);
  const from = s.trails.get(killer.id)?.[0];
  const walked = from ? Math.hypot(from.x - scene.x, from.y - scene.y) : 0;
  if (from && walked >= 40 && (!decoy || chance(0.4))) {
    const turn = Math.round(Math.atan2(from.y - scene.y, from.x - scene.x) / (Math.PI / 4));
    return castDraft(zone, scene.label, `lead in from the ${COMPASS[(turn + 8) % 8]}`, []);
  }
  if (!decoy) return null;
  const pair = pairFinding(look, decoy);
  return castDraft(zone, scene.label, pair.finding, pair.pointsTo);
}

function ambientDraft(room: ManagedRoom, kind: EvidenceKind): Draft | null {
  const s = room.night.evidence;
  if (kind === 'cctv_still') {
    return s.stills.length > 0 ? draftFromStill(room, s.stills[cryptoRandomInt(s.stills.length)], null) : null;
  }
  const recent = s.entries.filter(e => room.elapsedSec - e.atSec <= EVIDENCE_RULES.ENTRY_WINDOW_SEC);
  if (recent.length === 0) return null;
  const e = recent[cryptoRandomInt(recent.length)];
  const zone = room.arena.rooms.find(r => r.id === e.roomId);
  if (!zone) return null;
  if (kind === 'badge_log') return badgeDraft(zone, entriesInto(room, zone.id), timeLabel(room));
  const decoy = pickDecoy(room, [e.playerId]);
  if (!decoy) return null;
  const pair = pairFinding(e, decoy);
  return castDraft(zone, e.label, pair.finding, pair.pointsTo);
}

function makeItem(draft: Draft, forgedBy: string | null): EvidenceItem {
  // Random, so an id never tells when or by whom an item was made.
  return { ...draft, id: `ev_${crypto.randomBytes(6).toString('hex')}`, forgedBy };
}

/** Like `toReachable`, which lets a spot pass that is up to a step inside the margin of a wall or prop. */
function settle(room: ManagedRoom, p: Vec2): Vec2 {
  const at = toReachable(room.arena, p);
  const whole = { x: Math.round(at.x), y: Math.round(at.y) };
  if (isReachable(room.arena, whole)) return whole;
  let best = whole;
  let bestDist = Infinity;
  for (let dx = -30; dx <= 30; dx += 3) {
    for (let dy = -30; dy <= 30; dy += 3) {
      const d = Math.hypot(dx, dy);
      const q = { x: whole.x + dx, y: whole.y + dy };
      if (d < bestDist && isReachable(room.arena, q)) {
        bestDist = d;
        best = q;
      }
    }
  }
  return best;
}

/** A spot close to `p` that can be walked to and seen from there. */
function spotNear(room: ManagedRoom, p: Vec2): Vec2 {
  const walls = wallsOf(room);
  for (let i = 0; i < 12; i++) {
    const angle = Math.random() * Math.PI * 2;
    const dist = 45 + Math.random() * 60;
    const at = settle(room, { x: p.x + Math.cos(angle) * dist, y: p.y + Math.sin(angle) * dist });
    const clear = segmentClearance(p.x, p.y, at.x, at.y, walls) > 0;
    const crowded = room.night.evidence.floor.some(f => Math.hypot(f.x - at.x, f.y - at.y) < 28);
    if (clear && !crowded && Math.hypot(at.x - p.x, at.y - p.y) <= 130) return at;
  }
  return settle(room, p);
}

function placeOnFloor(room: ManagedRoom, item: EvidenceItem, near: Vec2): void {
  const s = room.night.evidence;
  const at = spotNear(room, near);
  s.floor.push({ item, x: at.x, y: at.y });
  if (s.floor.length > EVIDENCE_RULES.MAX_ON_FLOOR) s.floor.shift();
}

function dropAmbient(room: ManagedRoom): void {
  for (const kind of shuffle(KINDS)) {
    const draft = ambientDraft(room, kind);
    if (!draft) continue;
    const zone = room.arena.rooms.find(r => r.id === draft.roomId);
    const waypoint = shuffle(room.arena.botWaypoints).find(w => w.roomId === draft.roomId);
    const desk = kind === 'cctv_still' ? room.arena.cctvDeskPos : undefined;
    const center = zone && { x: zone.x + zone.width / 2, y: zone.y + zone.height / 2 };
    placeOnFloor(room, makeItem(draft, null), desk ?? waypoint ?? center ?? room.arena.spawnPoints[0]);
    return;
  }
}

function dropCarried(room: ManagedRoom, playerId: string): void {
  const s = room.night.evidence;
  const items = s.carried.get(playerId) ?? [];
  s.carried.delete(playerId);
  const at = s.lastPos.get(playerId) ?? room.arena.spawnPoints[0];
  for (const item of items) placeOnFloor(room, item, at);
}

export function onPlayerDown(room: ManagedRoom, target: ServerPlayer, killerId: string): void {
  syncWorld(room);
  const s = room.night.evidence;
  samplePlayers(room, [...room.players.values()].filter(p => p.alive || p.id === target.id));
  dropCarried(room, target.id);

  const zone = zoneAt(room, target);
  const scene: Scene = {
    x: target.x,
    y: target.y,
    roomId: zone?.id ?? null,
    roomName: zone?.name ?? room.arena.name,
    label: timeLabel(room),
    entries: entriesInto(room, zone?.id ?? null),
    victimId: target.id,
    killerId
  };
  s.scene = scene;

  let left = chance(EVIDENCE_RULES.SECOND_ITEM_CHANCE) ? 2 : 1;
  for (const kind of shuffle(KINDS)) {
    if (left === 0) break;
    const draft = sceneDraft(room, kind, scene);
    if (!draft) continue;
    placeOnFloor(room, makeItem(draft, null), scene);
    left -= 1;
  }
}

/** Used by the Cleaner's Sweep Scene. */
export function sweepEvidence(room: ManagedRoom, at: Vec2, radius: number): void {
  const s = room.night.evidence;
  s.floor = s.floor.filter(f => Math.hypot(f.x - at.x, f.y - at.y) > radius);
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

const fail = (error: string): ActionAck => ({ ok: false, error });

export function carriedBy(room: ManagedRoom, playerId: string): readonly EvidenceItem[] {
  return room.night.evidence.carried.get(playerId) ?? [];
}

function addCarried(room: ManagedRoom, actor: ServerPlayer, item: EvidenceItem): void {
  room.night.evidence.carried.set(actor.id, [...carriedBy(room, actor.id), item]);
  actor.privateDirty = true;
}

function takeCarried(room: ManagedRoom, actor: ServerPlayer, id: string): EvidenceItem | null {
  const items = carriedBy(room, actor.id);
  const item = items.find(i => i.id === id);
  if (!item) return null;
  room.night.evidence.carried.set(actor.id, items.filter(i => i !== item));
  actor.privateDirty = true;
  return item;
}

export function forgesLeft(room: ManagedRoom, p: ServerPlayer): number {
  if (p.faction !== 'antagonist' || !p.alive) return 0;
  return Math.max(0, EVIDENCE_RULES.FORGES_PER_MATCH - (room.night.evidence.forgesUsed.get(p.id) ?? 0));
}

export function destroysLeft(room: ManagedRoom, p: ServerPlayer): number {
  if (p.faction !== 'antagonist' || !p.alive) return 0;
  return Math.max(0, EVIDENCE_RULES.DESTROYS_PER_MATCH - (room.night.evidence.destroysUsed.get(p.id) ?? 0));
}

/** Pickups close enough to grab, nearest first, never through a wall or window. */
export function pickupsInReach(room: ManagedRoom, p: ServerPlayer): EvidencePickupView[] {
  const walls = wallsOf(room);
  const dist = (f: Pickup) => Math.hypot(f.x - p.x, f.y - p.y);
  return room.night.evidence.floor
    .filter(f => dist(f) <= NIGHT_CONSTANTS.EVIDENCE_PICKUP_RADIUS && segmentClearance(p.x, p.y, f.x, f.y, walls) > 0)
    .sort((a, b) => dist(a) - dist(b))
    .map(toPickupView);
}

function takeFromFloor(room: ManagedRoom, actor: ServerPlayer, id: string): EvidenceItem | null {
  if (!pickupsInReach(room, actor).some(f => f.id === id)) return null;
  const s = room.night.evidence;
  const at = s.floor.findIndex(f => f.item.id === id);
  return s.floor.splice(at, 1)[0].item;
}

function forgeDraft(room: ManagedRoom, forger: ServerPlayer, kind: EvidenceKind, target: Look): Draft | null {
  const s = room.night.evidence;
  // The forger may only build on a scene they could know about.
  const known =
    s.scene &&
    s.scene.roomId !== null &&
    (room.players.get(s.scene.victimId)?.publiclyDead === true ||
      room.players.get(s.scene.killerId)?.faction === 'antagonist')
      ? s.scene
      : null;
  const zones = room.arena.rooms.filter(r => r.kind !== 'corridor');
  const zone = known ? { id: known.roomId, name: known.roomName } : zones[cryptoRandomInt(zones.length)];
  if (!zone) return null;
  const label = known?.label ?? timeLabel(room);

  if (kind === 'badge_log') {
    const real = (known?.entries ?? entriesInto(room, zone.id)).filter(
      e => e.playerId !== target.playerId && room.players.get(e.playerId)?.faction !== 'antagonist'
    );
    return badgeDraft(zone, [...real, { ...target, roomId: zone.id ?? '', atSec: room.elapsedSec, label }], label);
  }
  if (kind === 'cctv_still') {
    const cams = known
      ? [...room.arena.cctvCameras].sort(
          (a, b) => Math.hypot(a.x - known.x, a.y - known.y) - Math.hypot(b.x - known.x, b.y - known.y)
        )
      : shuffle(room.arena.cctvCameras);
    if (cams.length === 0) return null;
    const name = room.arena.rooms.find(r => r.id === cams[0].roomId)?.name ?? cams[0].name;
    return stillDraft(cams[0], name, 1 + cryptoRandomInt(3), target, label);
  }
  const decoy = pickDecoy(room, [target.playerId, forger.id], true);
  if (!decoy) return null;
  const pair = pairFinding(target, decoy);
  return castDraft(zone, label, pair.finding, pair.pointsTo);
}

function present(room: ManagedRoom, actor: ServerPlayer, id: string): ActionAck {
  const m = room.meeting;
  if (room.phase !== 'meeting' || !m || m.stage === 'reveal') {
    return fail('Evidence can only be shown during a meeting.');
  }
  if (!actor.alive) return fail('Eliminated players cannot show evidence.');
  const item = takeCarried(room, actor, id);
  if (!item) return fail('You are not carrying that.');

  const s = room.night.evidence;
  s.presented = s.presented.filter(p => p.meetingId === m.id);
  s.presented.push({ meetingId: m.id, item, presenterId: actor.id, presenterName: actor.name });
  m.dirty = true;
  logEvent(
    room,
    'evidence',
    `${actor.name} showed a ${item.forgedBy ? 'FORGED ' : ''}${EVIDENCE_LABEL[item.kind]}: ${item.detail}`,
    { actorId: actor.id }
  );
  return { ok: true };
}

export function handleEvidenceAction(room: ManagedRoom, actor: ServerPlayer, action: EvidenceAction): ActionAck {
  if (action.kind !== 'evidence_forge' && typeof action.id !== 'string') return fail('Unknown evidence.');
  if (action.kind === 'evidence_present') return present(room, actor, action.id);

  if (room.phase !== 'playing') return fail('Shift is not active.');
  if (!actor.alive) return fail('Eliminated players cannot handle evidence.');
  if (actor.watchingCctv) return fail('Close CCTV first.');
  if (actor.inShaftId) return fail('Exit the service shaft first.');
  const handsFull = carriedBy(room, actor.id).length >= NIGHT_CONSTANTS.EVIDENCE_CARRY_MAX;

  if (action.kind === 'evidence_collect') {
    if (handsFull) return fail(`You can only carry ${NIGHT_CONSTANTS.EVIDENCE_CARRY_MAX} pieces of evidence.`);
    const item = takeFromFloor(room, actor, action.id);
    if (!item) return fail('Nothing to pick up here.');
    addCarried(room, actor, item);
    return { ok: true };
  }

  if (actor.faction !== 'antagonist') return fail('Only Antagonists can tamper with evidence.');
  if (isSuspended(room, actor)) return fail('You are suspended.');
  const s = room.night.evidence;

  if (action.kind === 'evidence_destroy') {
    if (destroysLeft(room, actor) <= 0) return fail('You cannot destroy any more evidence.');
    const item = takeCarried(room, actor, action.id) ?? takeFromFloor(room, actor, action.id);
    if (!item) return fail('Nothing to destroy here.');
    s.destroysUsed.set(actor.id, (s.destroysUsed.get(actor.id) ?? 0) + 1);
    actor.privateDirty = true;
    logEvent(room, 'evidence', `${actor.name} destroyed a ${EVIDENCE_LABEL[item.kind]}: ${item.detail}`, {
      actorId: actor.id
    });
    return { ok: true };
  }

  if (forgesLeft(room, actor) <= 0) return fail('You cannot forge any more evidence.');
  if (!KINDS.includes(action.evidence)) return fail('Unknown evidence.');
  // The picker lists the roster, so this is a roster id and must not go through `resolveTarget`:
  // that would name the Mimic standing in for the player who was picked.
  const target = typeof action.targetId === 'string' ? room.players.get(action.targetId) : undefined;
  // A death nobody has found yet must not show up as a refusal here.
  if (!target || target.publiclyDead || target.id === actor.id) return fail('Pick another living player.');
  if (handsFull) return fail('Your hands are full. Destroy or show something first.');
  const draft = forgeDraft(room, actor, action.evidence, {
    playerId: target.id,
    name: target.name,
    botId: target.botId
  });
  if (!draft) return fail('That cannot be forged right now.');
  s.forgesUsed.set(actor.id, (s.forgesUsed.get(actor.id) ?? 0) + 1);
  addCarried(room, actor, makeItem(draft, actor.id));
  logEvent(room, 'evidence', `${actor.name} forged a ${EVIDENCE_LABEL[draft.kind]} against ${target.name}.`, {
    actorId: actor.id,
    targetId: target.id
  });
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Views
// ---------------------------------------------------------------------------

function toPickupView(f: Pickup): EvidencePickupView {
  return { id: f.item.id, kind: f.item.kind, x: f.x, y: f.y };
}

export function pickupsFor(room: ManagedRoom, viewer: ServerPlayer): EvidencePickupView[] {
  if (room.phase !== 'playing' || !room.settings.evidence) return [];
  const walls = wallsOf(room);
  return room.night.evidence.floor.filter(f => couldSee(room, viewer, { x: f.x, y: f.y }, walls)).map(toPickupView);
}

/** Items shown in the running meeting, with what bots need to weigh them. */
export function presentedItems(room: ManagedRoom): ReadonlyArray<{ item: EvidenceItem; presenterId: string }> {
  const m = room.meeting;
  return m ? room.night.evidence.presented.filter(p => p.meetingId === m.id) : [];
}

export function presentedEvidence(room: ManagedRoom): PresentedEvidenceView[] {
  const m = room.meeting;
  if (!m) return [];
  return room.night.evidence.presented
    .filter(p => p.meetingId === m.id)
    .map(({ item, presenterId, presenterName }) => ({
      id: item.id,
      kind: item.kind,
      title: item.title,
      detail: item.detail,
      presenterId,
      presenterName
    }));
}

export function evidencePrivateFor(
  room: ManagedRoom,
  p: ServerPlayer
): { carried: EvidenceItemView[]; forgeLeft: number; destroyLeft: number } {
  if (!room.settings.evidence || !p.alive) return { carried: [], forgeLeft: 0, destroyLeft: 0 };
  return {
    carried: carriedBy(room, p.id).map(i => ({
      id: i.id,
      kind: i.kind,
      title: i.title,
      detail: i.detail,
      forgedByMe: i.forgedBy === p.id
    })),
    forgeLeft: forgesLeft(room, p),
    destroyLeft: destroysLeft(room, p)
  };
}
