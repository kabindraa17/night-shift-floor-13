import {
  PAIR_RULES,
  POWER_CONSTANTS,
  TASK_DEFS,
  hasLineOfSight,
  isInVision,
  type ActionAck,
  type PairJobView,
  type PairOfferView,
  type TaskNode
} from '@ns13/shared';
import { litArea } from './GoalEngine.js';
import type { AssignedTask, ManagedRoom, ServerPlayer } from './serverTypes.js';
import { buildShiftClockView } from './ShiftClock.js';
import { completeTask } from './TaskEngine.js';

/** Lets someone press the key while still coming to a stop. */
const SETTLE_SEC = 0.25;

export interface PairState {
  /** Who is helping whom, by helper id. */
  helpers: Map<string, { ownerId: string; sinceSec: number }>;
  /** Each bot decides once per job whether it will help. */
  answers: Map<string, { job: string; yes: boolean }>;
}

export function createPairState(): PairState {
  return { helpers: new Map(), answers: new Map() };
}

export function clearPairs(room: ManagedRoom): void {
  room.night.pairs = createPairState();
}

/** The two-person job a player has open right now. */
export function openPairJob(room: ManagedRoom, owner: ServerPlayer): { task: AssignedTask; node: TaskNode } | null {
  const nodeId = owner.activeTask?.nodeId;
  if (!nodeId) return null;
  const task = owner.tasks.find(t => !t.completed && t.pairWork !== null && t.nodeIds[t.stepIndex] === nodeId);
  const node = task && room.arena.taskNodes.find(n => n.id === nodeId);
  return node ? { task, node } : null;
}

export function helperOf(room: ManagedRoom, ownerId: string): ServerPlayer | null {
  for (const [id, h] of room.night.pairs.helpers) {
    if (h.ownerId === ownerId) return room.players.get(id) ?? null;
  }
  return null;
}

export function isHelping(room: ManagedRoom, p: ServerPlayer): boolean {
  return room.night.pairs.helpers.has(p.id);
}

const isFree = (p: ServerPlayer): boolean =>
  p.alive && p.connected && !p.activeTask && !p.repairActive && !p.watchingCctv && !p.inShaftId;

const walls = (room: ManagedRoom) =>
  room.lockdownWalls.length > 0 ? [...room.arena.walls, ...room.lockdownWalls] : room.arena.walls;

function canReach(room: ManagedRoom, helper: ServerPlayer, owner: ServerPlayer, node: TaskNode, radius: number): boolean {
  return (
    Math.hypot(helper.x - node.x, helper.y - node.y) <= radius &&
    hasLineOfSight(helper.x, helper.y, owner.x, owner.y, walls(room))
  );
}

/** The nearest job this player could join. Only people they can really see are offered. */
function nearestOffer(room: ManagedRoom, p: ServerPlayer): { owner: ServerPlayer; node: TaskNode } | null {
  if (!room.settings.pairJobs || room.phase !== 'playing' || !isFree(p) || isHelping(room, p)) return null;
  let best: { owner: ServerPlayer; node: TaskNode } | null = null;
  let bestDist = Infinity;
  for (const owner of room.players.values()) {
    if (owner.id === p.id || !owner.alive) continue;
    const job = openPairJob(room, owner);
    if (!job || helperOf(room, owner.id)) continue;
    const dist = Math.hypot(owner.x - p.x, owner.y - p.y);
    if (dist >= bestDist || !canReach(room, p, owner, job.node, POWER_CONSTANTS.TASK_INTERACT_RADIUS)) continue;
    if (!isInVision(litArea(room, p, buildShiftClockView(room)?.darkRoomIds ?? []), owner.x, owner.y)) continue;
    best = { owner, node: job.node };
    bestDist = dist;
  }
  return best;
}

export function helpNearest(room: ManagedRoom, p: ServerPlayer): ActionAck {
  const offer = nearestOffer(room, p);
  if (!offer) return { ok: false, error: 'Nobody here needs a hand.' };
  room.night.pairs.helpers.set(p.id, { ownerId: offer.owner.id, sinceSec: room.elapsedSec });
  p.moveX = 0;
  p.moveY = 0;
  p.privateDirty = true;
  offer.owner.privateDirty = true;
  return { ok: true };
}

/** A ghost cannot be helped, so it works at full speed. */
function rateFor(room: ManagedRoom, owner: ServerPlayer): number {
  return !owner.alive || helperOf(room, owner.id) ? 1 : PAIR_RULES.SOLO_RATE;
}

/** Runs after movement, so whoever walked off this tick no longer counts. */
export function tickPairs(room: ManagedRoom, dtSec: number): void {
  const { helpers } = room.night.pairs;
  for (const [id, h] of helpers) {
    const helper = room.players.get(id);
    const owner = room.players.get(h.ownerId);
    const job = owner?.alive ? openPairJob(room, owner) : null;
    const walking =
      helper && Math.hypot(helper.moveX, helper.moveY) > 0.25 && room.elapsedSec - h.sinceSec >= SETTLE_SEC;
    const stays =
      helper && owner && job && isFree(helper) && !walking &&
      canReach(room, helper, owner, job.node, POWER_CONSTANTS.TASK_CANCEL_RADIUS);
    if (stays) continue;
    helpers.delete(id);
    if (helper) helper.privateDirty = true;
    if (owner) owner.privateDirty = true;
  }

  for (const owner of room.players.values()) {
    const job = openPairJob(room, owner);
    if (!job || job.task.pairWork === null) continue;
    job.task.pairWork = Math.min(PAIR_RULES.WORK_SEC, job.task.pairWork + dtSec * rateFor(room, owner));
    if (job.task.pairWork < PAIR_RULES.WORK_SEC) continue;
    const helper = helperOf(room, owner.id);
    if (!completeTask(room, owner, job.node.id).ok) continue;
    if (helper) {
      helpers.delete(helper.id);
      helper.privateDirty = true;
    }
  }
}

export function pairJobFor(room: ManagedRoom, p: ServerPlayer): PairJobView | null {
  const helping = room.night.pairs.helpers.get(p.id);
  const owner = helping ? room.players.get(helping.ownerId) : p;
  const job = owner && openPairJob(room, owner);
  if (!owner || !job || job.task.pairWork === null) return null;
  const partner = helping ? owner : helperOf(room, p.id);
  const left = (PAIR_RULES.WORK_SEC - job.task.pairWork) / rateFor(room, owner);
  return {
    taskName: TASK_DEFS[job.task.taskType].name,
    mine: !helping,
    partnerName: partner && looksLike(partner),
    progress: Math.round((job.task.pairWork / PAIR_RULES.WORK_SEC) * 100) / 100,
    secondsLeft: Math.ceil(left)
  };
}

export function pairOfferFor(room: ManagedRoom, p: ServerPlayer): PairOfferView | null {
  const offer = nearestOffer(room, p);
  return offer && { ownerName: looksLike(offer.owner), x: offer.node.x, y: offer.node.y };
}

const looksLike = (p: ServerPlayer): string => p.disguisedName ?? p.name;
