import {
  PAIR_RULES,
  POWER_CONSTANTS,
  ROLE_SPECS,
  TASK_DEFS,
  type ActionAck,
  type AssignedTaskView
} from '@ns13/shared';
import { onTaskCompleted } from './NightFeatures.js';
import type { AssignedTask, ManagedRoom, ServerPlayer } from './serverTypes.js';

export function toAssignedTaskView(room: ManagedRoom, t: AssignedTask): AssignedTaskView {
  const def = TASK_DEFS[t.taskType];
  const nextNodeId = !t.completed && t.stepIndex < t.nodeIds.length ? t.nodeIds[t.stepIndex] : null;
  const node = nextNodeId ? room.arena.taskNodes.find(n => n.id === nextNodeId) : undefined;
  return {
    taskType: t.taskType,
    name: def.name,
    tier: def.tier,
    steps: def.steps,
    stepIndex: t.stepIndex,
    completed: t.completed,
    nextNodeId,
    nextNodeLabel: node?.label ?? null,
    nextRoomId: node?.roomId ?? null,
    pin: t.pinRevealed ? t.pin : null,
    fake: t.fake,
    pair: t.pairWork !== null
  };
}

export function startTask(room: ManagedRoom, player: ServerPlayer, nodeId: string): ActionAck {
  if (room.phase !== 'playing') return { ok: false, error: 'Shift is not active.' };
  if (player.watchingCctv) return { ok: false, error: 'Close CCTV before interacting with tasks.' };
  if (player.inShaftId) return { ok: false, error: 'Exit the service shaft first.' };

  const task = player.tasks.find(t => !t.completed && t.nodeIds[t.stepIndex] === nodeId);
  if (!task) {
    return { ok: false, error: 'Not your next task step.' };
  }

  const node = room.arena.taskNodes.find(n => n.id === nodeId);
  if (!node) {
    return { ok: false, error: 'Unknown task console.' };
  }

  const dist = Math.hypot(player.x - node.x, player.y - node.y);
  if (dist > POWER_CONSTANTS.TASK_INTERACT_RADIUS) {
    return { ok: false, error: 'Move closer to the task console.' };
  }

  player.activeTask = { nodeId, startedAtSec: room.elapsedSec };
  player.moveX = 0;
  player.moveY = 0;

  if (task.taskType === 'reboot_code' && task.stepIndex === 0) {
    task.pinRevealed = true;
  }

  player.privateDirty = true;
  return { ok: true };
}

export function completeTask(
  room: ManagedRoom,
  player: ServerPlayer,
  nodeId: string,
  pin?: string
): ActionAck {
  if (room.phase !== 'playing') return { ok: false, error: 'Shift is not active.' };
  if (!player.activeTask || player.activeTask.nodeId !== nodeId) {
    return { ok: false, error: 'Task not started at this console.' };
  }

  const task = player.tasks.find(t => !t.completed && t.nodeIds[t.stepIndex] === nodeId);
  if (!task) {
    player.activeTask = null;
    player.privateDirty = true;
    return { ok: false, error: 'Not your next task step.' };
  }

  const node = room.arena.taskNodes.find(n => n.id === nodeId);
  if (!node) {
    player.activeTask = null;
    player.privateDirty = true;
    return { ok: false, error: 'Unknown task console.' };
  }

  const dist = Math.hypot(player.x - node.x, player.y - node.y);
  if (dist > POWER_CONSTANTS.TASK_CANCEL_RADIUS) {
    player.activeTask = null;
    player.privateDirty = true;
    return { ok: false, error: 'Moved too far from the task console.' };
  }

  const def = TASK_DEFS[task.taskType];
  const elapsed = room.elapsedSec - player.activeTask.startedAtSec;
  // The server itself finishes a two-person job, once enough work has gone into it.
  const unfinished = task.pairWork !== null && task.pairWork < PAIR_RULES.WORK_SEC;
  if (unfinished || elapsed < def.minStepSec - 1e-6) {
    return { ok: false, error: 'Task verification failed (too fast).' };
  }

  if (task.taskType === 'reboot_code' && task.stepIndex === 1) {
    if (!pin || pin.trim() !== task.pin) {
      return { ok: false, error: 'Incorrect PIN.' };
    }
  }

  task.stepIndex += 1;
  if (task.stepIndex >= def.steps) {
    task.completed = true;
    onTaskCompleted(room, player);
  }
  player.activeTask = null;

  if (
    !task.fake &&
    ROLE_SPECS[player.role].countsTowardTaskBar &&
    room.settings.visualTaskProof &&
    def.visualProof
  ) {
    room.visualProofs.push({
      nodeId: node.id,
      roomId: node.roomId,
      kind: def.visualProof,
      untilSec: room.elapsedSec + 5
    });
  }

  player.privateDirty = true;
  return { ok: true };
}

export function cancelTask(player: ServerPlayer): ActionAck {
  if (player.activeTask) {
    player.activeTask = null;
    player.privateDirty = true;
  }
  return { ok: true };
}

export function tickAutoCancelTasks(room: ManagedRoom): void {
  for (const p of room.players.values()) {
    if (!p.activeTask) continue;
    const node = room.arena.taskNodes.find(n => n.id === p.activeTask?.nodeId);
    if (!node || p.watchingCctv || p.inShaftId) {
      p.activeTask = null;
      p.privateDirty = true;
      continue;
    }
    const dist = Math.hypot(p.x - node.x, p.y - node.y);
    if (dist > POWER_CONSTANTS.TASK_CANCEL_RADIUS) {
      p.activeTask = null;
      p.privateDirty = true;
    }
  }
}

export function computeTaskBar(room: ManagedRoom): {
  completed: number;
  total: number;
  pct: number;
} {
  let completed = 0;
  let total = 0;

  for (const p of room.players.values()) {
    if (!ROLE_SPECS[p.role].countsTowardTaskBar) continue;
    for (const t of p.tasks) {
      if (t.fake) continue;
      const steps = TASK_DEFS[t.taskType].steps;
      total += steps;
      completed += Math.min(steps, t.stepIndex);
    }
  }

  const pct = total > 0 ? Math.min(100, (completed / total) * 100) : 0;
  return { completed, total, pct };
}
