import {
  CORE_TASK_TYPES,
  ROLE_SPECS,
  TASK_DEFS,
  canBePairTask,
  tierCountsFor,
  type ArenaBlueprint,
  type GameModeOption,
  type RoleId,
  type TaskNode,
  type TaskType
} from '@ns13/shared';
import { chance, cryptoRandomInt, shuffle, type RandomInt } from './rng.js';
import type { AssignedTask } from './serverTypes.js';

const PROTAGONIST_POWER_ROLES: readonly RoleId[] = [
  'detective',
  'medic',
  'security_lead',
  'night_guard'
];

/**
 * Assigns roles enforcing strict balancing rules:
 * - 6 players: 1 Antagonist, 0 Rogue Agents (non-killer Neutral allowed in Power Mode).
 * - 7-9 players: Rogue Agent unlocks (~60% in Power Mode); 1 Antagonist + 1 Rogue Agent,
 *   or up to 2 Antagonists when Rogue Agent does not roll (at 8-9 players).
 * - 10-12 players: hard cap of 2 Antagonists + 1 Rogue Agent in Power Mode.
 * - Partial powers: Antagonists upgrade (~60%) to mimic/cleaner; 35%-50% of Protagonists
 *   receive power roles so nobody can assume every player has a power.
 */
export function assignRoles(
  ids: readonly string[],
  mode: GameModeOption,
  r: RandomInt = cryptoRandomInt
): Map<string, RoleId> {
  const n = ids.length;
  const shuffled = shuffle(ids, r);
  const out = new Map<string, RoleId>();

  const rogue = mode === 'power' && n >= 7 && (n >= 10 || chance(0.6, r));
  const antag = n <= 6 ? 1 : n >= 10 ? 2 : rogue ? 1 : n >= 8 ? 2 : 1;
  const neutral = mode === 'power' && chance(n >= 10 ? 0.7 : 0.5, r) ? 1 : 0;

  let cursor = 0;

  for (let i = 0; i < antag && cursor < n; i++) {
    let role: RoleId = 'saboteur';
    if (mode === 'power' && chance(0.6, r)) {
      role = chance(0.5, r) ? 'mimic' : 'cleaner';
    }
    out.set(shuffled[cursor++], role);
  }

  if (rogue && cursor < n) {
    out.set(shuffled[cursor++], 'rogue_agent');
  }

  if (neutral > 0 && cursor < n) {
    const neutralRole: RoleId = chance(0.5, r) ? 'scapegoat' : 'whistleblower';
    out.set(shuffled[cursor++], neutralRole);
  }

  const remaining = shuffled.slice(cursor);
  const P = remaining.length;

  if (mode === 'power' && P > 0) {
    const ratio = 0.35 + r(151) / 1000;
    const k = Math.max(1, Math.min(Math.min(4, P), Math.round(P * ratio)));
    const powerPool = shuffle(PROTAGONIST_POWER_ROLES, r).slice(0, k);
    for (let i = 0; i < P; i++) {
      out.set(remaining[i], i < k ? powerPool[i] : 'employee');
    }
  } else {
    for (const id of remaining) {
      out.set(id, 'employee');
    }
  }

  return out;
}

function resolveNodeIdsForTask(arena: ArenaBlueprint, taskType: TaskType): string[] | null {
  const def = TASK_DEFS[taskType];
  const matching = arena.taskNodes.filter(n => n.taskType === taskType);
  const byStep = new Map<number, TaskNode>();
  for (const node of matching) {
    const step = node.step ?? 0;
    if (!byStep.has(step)) {
      byStep.set(step, node);
    }
  }
  const nodeIds: string[] = [];
  for (let s = 0; s < def.steps; s++) {
    const found = byStep.get(s);
    if (!found) return null;
    nodeIds.push(found.id);
  }
  return nodeIds;
}

function generatePin(r: RandomInt): string {
  let s = '';
  for (let i = 0; i < 4; i++) {
    s += String(r(10));
  }
  return s;
}

export function buildSingleAssignedTask(
  arena: ArenaBlueprint,
  taskType: TaskType,
  fake: boolean,
  r: RandomInt = cryptoRandomInt
): AssignedTask | null {
  const nodeIds = resolveNodeIdsForTask(arena, taskType);
  if (!nodeIds) return null;
  return {
    taskType,
    nodeIds,
    stepIndex: 0,
    completed: false,
    pin: taskType === 'reboot_code' ? generatePin(r) : null,
    pinRevealed: false,
    fake,
    pairWork: null
  };
}

/**
 * Assigns tiered tasks (shared Common + per-player Short & Long).
 * Non-protagonists receive the same count/structure marked `fake: true` as cover tasks.
 * With `pairJobs` on, one suitable task on every list, fake or not, becomes a two-person job.
 */
export function assignTasks(
  arena: ArenaBlueprint,
  tasksPerEmployee: number,
  roles: Map<string, RoleId>,
  pairJobs: boolean,
  r: RandomInt = cryptoRandomInt
): Map<string, AssignedTask[]> {
  const availableTypes: TaskType[] = [];
  const allCandidates: TaskType[] = [...CORE_TASK_TYPES, 'clinic_scan'];
  for (const t of allCandidates) {
    if (resolveNodeIdsForTask(arena, t)) {
      availableTypes.push(t);
    }
  }

  const commonsPool = availableTypes.filter(t => TASK_DEFS[t].tier === 'common');
  const shortsPool = availableTypes.filter(t => TASK_DEFS[t].tier === 'short');
  const longsPool = availableTypes.filter(t => TASK_DEFS[t].tier === 'long');

  const counts = tierCountsFor(tasksPerEmployee);
  const sharedCommons = shuffle(commonsPool, r).slice(0, counts.commons);

  const result = new Map<string, AssignedTask[]>();

  for (const [playerId, role] of roles.entries()) {
    const fake = !ROLE_SPECS[role].countsTowardTaskBar;
    const chosen: TaskType[] = [...sharedCommons];
    const used = new Set<TaskType>(chosen);

    const pickFrom = (pool: TaskType[], want: number) => {
      for (const t of shuffle(pool, r)) {
        if (want <= 0) break;
        if (used.has(t)) continue;
        used.add(t);
        chosen.push(t);
        want--;
      }
      return want;
    };

    const shortRem = pickFrom(shortsPool, counts.shorts);
    const longRem = pickFrom(longsPool, counts.longs);
    const needed = tasksPerEmployee - chosen.length;
    if (needed > 0 || shortRem > 0 || longRem > 0) {
      pickFrom(availableTypes, Math.max(0, tasksPerEmployee - chosen.length));
    }

    const tasks: AssignedTask[] = [];
    for (const t of chosen) {
      const built = buildSingleAssignedTask(arena, t, fake, r);
      if (built) tasks.push(built);
    }
    const suitable = tasks.filter(t => canBePairTask(t.taskType));
    if (pairJobs && suitable.length > 0) suitable[r(suitable.length)].pairWork = 0;
    result.set(playerId, tasks);
  }

  return result;
}
