import {
  GHOST_CONSTANTS,
  GHOST_WORDS,
  NIGHT_CONSTANTS,
  doorwayToKnock,
  nearestWhiteboard,
  type ActionAck,
  type GhostActKind,
  type GhostWord,
  type MapProp,
  type NightAction,
  type WallSegment,
  type WhiteboardWordView
} from '@ns13/shared';
import { statsFor } from './MatchLog.js';
import type { ManagedRoom, ServerPlayer } from './serverTypes.js';
import { couldSee } from './Visibility.js';

export interface GhostState {
  /** Filled in at a player's first moment as a ghost. */
  energy: Map<string, number>;
  /** Real time of each ghost's last haunt; the shift clock can stop. */
  lastActSec: Map<string, number>;
  /** Real times of recent haunts by anyone, oldest first. */
  recentActs: number[];
  /** Keyed by whiteboard prop id. The author is never stored. */
  words: Map<string, { word: GhostWord; untilSec: number }>;
}

export type GhostAction = Extract<NightAction, { kind: `ghost_${string}` }>;

export function createGhostState(): GhostState {
  return { energy: new Map(), lastActSec: new Map(), recentActs: [], words: new Map() };
}

function rawEnergy(room: ManagedRoom, p: ServerPlayer): number {
  return room.night.ghosts.energy.get(p.id) ?? NIGHT_CONSTANTS.GHOST_ENERGY_START;
}

function addEnergy(room: ManagedRoom, p: ServerPlayer, amount: number): void {
  const next = Math.min(NIGHT_CONSTANTS.GHOST_ENERGY_MAX, rawEnergy(room, p) + amount);
  room.night.ghosts.energy.set(p.id, next);
}

export function tickGhosts(room: ManagedRoom, dtSec: number): void {
  for (const p of room.players.values()) {
    if (!p.alive) addEnergy(room, p, GHOST_CONSTANTS.ENERGY_PER_SEC * dtSec);
  }
  const { words } = room.night.ghosts;
  for (const [propId, w] of words) {
    if (room.elapsedSec >= w.untilSec) words.delete(propId);
  }
}

export function onGhostTask(room: ManagedRoom, player: ServerPlayer): void {
  addEnergy(room, player, NIGHT_CONSTANTS.GHOST_ENERGY_PER_TASK);
  player.privateDirty = true;
}

export function onMeetingEnd(room: ManagedRoom): void {
  room.night.ghosts.words.clear();
}

/** Rounded down, so the client never offers a haunt the server would refuse. */
export function energyOf(room: ManagedRoom, p: ServerPlayer): number {
  return Math.floor(rawEnergy(room, p) + 1e-6);
}

/** Seconds until this ghost may haunt again, from its own pause and the limit shared by all ghosts. */
export function waitOf(room: ManagedRoom, p: ServerPlayer): number {
  if (p.alive) return 0;
  const { lastActSec, recentActs } = room.night.ghosts;
  const last = lastActSec.get(p.id);
  const own = last === undefined ? 0 : last + GHOST_CONSTANTS.ACT_GAP_SEC - room.realSec;
  const oldest = recentActs.at(-GHOST_CONSTANTS.ROOM_BURST);
  const shared = oldest === undefined ? 0 : oldest + GHOST_CONSTANTS.ROOM_BURST_WINDOW_SEC - room.realSec;
  return Math.max(0, Math.ceil((Math.max(own, shared) - 1e-6) * 10) / 10);
}

/** Checks and charges for one haunt of any kind. Call it last, once nothing else can fail. */
export function spendHaunt(room: ManagedRoom, actor: ServerPlayer, kind: GhostActKind): ActionAck {
  const wait = waitOf(room, actor);
  if (wait > 0) return { ok: false, error: `The air is still settling (${Math.ceil(wait)}s).` };
  const cost = NIGHT_CONSTANTS.GHOST_COST[kind];
  if (energyOf(room, actor) < cost) {
    return { ok: false, error: `Not enough energy (needs ${cost}). Finish tasks to earn more.` };
  }

  const ghosts = room.night.ghosts;
  ghosts.energy.set(actor.id, Math.max(0, rawEnergy(room, actor) - cost));
  ghosts.lastActSec.set(actor.id, room.realSec);
  ghosts.recentActs = [...ghosts.recentActs, room.realSec].slice(-GHOST_CONSTANTS.ROOM_BURST);
  statsFor(room, actor.id).haunts += 1;
  actor.privateDirty = true;
  return { ok: true };
}

export function handleGhostAction(room: ManagedRoom, actor: ServerPlayer, action: GhostAction): ActionAck {
  if (room.phase !== 'playing') return { ok: false, error: 'Shift is not active.' };
  if (actor.alive) return { ok: false, error: 'Only eliminated players can haunt.' };
  return action.kind === 'ghost_knock' ? knock(room, actor) : write(room, actor, action.word);
}

function knock(room: ManagedRoom, actor: ServerPlayer): ActionAck {
  const door = doorwayToKnock(room.arena, actor);
  if (!door) return { ok: false, error: 'No doorway close enough to knock on.' };
  const paid = spendHaunt(room, actor, 'knock');
  if (!paid.ok) return paid;

  const playerIds: string[] = [];
  for (const p of room.players.values()) {
    if (!p.alive || Math.hypot(p.x - door.x, p.y - door.y) <= GHOST_CONSTANTS.KNOCK_HEAR_RADIUS) {
      playerIds.push(p.id);
    }
  }
  // The doorway only: the living must never learn who knocked or where the ghost is.
  room.outbox.fx.push({ playerIds, fx: { kind: 'knock', x: Math.round(door.x), y: Math.round(door.y) } });
  return { ok: true };
}

function write(room: ManagedRoom, actor: ServerPlayer, requested: unknown): ActionAck {
  const word = GHOST_WORDS.find(w => w === requested);
  if (!word) return { ok: false, error: 'Pick a word from the list.' };
  const board = nearestWhiteboard(room.arena, actor);
  if (!board || board.dist > GHOST_CONSTANTS.WRITE_REACH) {
    return { ok: false, error: 'Move closer to a whiteboard.' };
  }
  const paid = spendHaunt(room, actor, 'write');
  if (!paid.ok) return paid;
  room.night.ghosts.words.set(board.prop.id, {
    word,
    untilSec: room.elapsedSec + GHOST_CONSTANTS.WORD_LIFETIME_SEC
  });
  return { ok: true };
}

function canSeeBoard(room: ManagedRoom, viewer: ServerPlayer, board: MapProp, walls: readonly WallSegment[]): boolean {
  const y = board.y + board.height / 2;
  return [board.x + board.width / 2, board.x + 2, board.x + board.width - 2].some(x =>
    couldSee(room, viewer, { x, y }, walls)
  );
}

export function whiteboardsFor(room: ManagedRoom, viewer: ServerPlayer): WhiteboardWordView[] {
  if (room.phase !== 'playing' && room.phase !== 'meeting') return [];
  const out: WhiteboardWordView[] = [];
  const walls = [...room.arena.walls, ...room.lockdownWalls];
  for (const [propId, { word }] of room.night.ghosts.words) {
    const board = room.arena.props.find(p => p.id === propId);
    if (!board || !canSeeBoard(room, viewer, board, walls)) continue;
    out.push({ propId, x: board.x + board.width / 2, y: board.y + board.height / 2, word });
  }
  return out;
}
