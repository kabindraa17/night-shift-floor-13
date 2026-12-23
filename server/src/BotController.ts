import {
  MEETING_CONSTANTS,
  POWER_CONSTANTS,
  ROLE_SPECS,
  SABOTAGE_CONSTANTS,
  TASK_DEFS,
  hasLineOfSight,
  roleCanTakedown,
  type ActionAck,
  type SabotageKind,
  type Vec2,
  type WallSegment
} from '@ns13/shared';
import { findRoute } from './botNav.js';
import { reportBody } from './MeetingEngine.js';
import {
  moveShaft,
  toggleShaft,
  usePrimary,
  useQ,
  useSecondary,
  type OpenPortableCctvFn
} from './PowerEngine.js';
import { chance, cryptoRandomInt } from './rng.js';
import { triggerSabotage, type CloseAllCctvFn } from './SabotageEngine.js';
import type { BotBrain, ManagedRoom, ServerPlayer } from './serverTypes.js';
import { completeTask, startTask } from './TaskEngine.js';

export interface BotTickDeps {
  openPortableCctv: OpenPortableCctvFn;
  closeAllCctv: CloseAllCctvFn;
}

export interface MeetingBotDeps {
  castVote: (room: ManagedRoom, actor: ServerPlayer, targetId: string) => ActionAck;
  sendChat: (room: ManagedRoom, actor: ServerPlayer, text: string, quick: boolean) => ActionAck;
}

export function createBotBrain(x: number, y: number): BotBrain {
  return {
    route: [],
    goal: null,
    pauseSec: 0.4 + Math.random() * 0.8,
    waitSec: 0,
    stuckSec: 0,
    stuckCount: 0,
    lastX: x,
    lastY: y,
    repathSec: 0,
    thinkSec: Math.random() * 0.4,
    memory: [],
    lastEventId: 0,
    shaftPlan: 0,
    scapegoatBeeped: false,
    reportDelaySec: null,
    meetingChatAtSec: null,
    meetingVoteAtSec: null,
    meetingChatDone: false
  };
}

function pickRandomWaypoint(room: ManagedRoom): Vec2 {
  const wps = room.arena.botWaypoints;
  if (wps.length > 0) {
    const wp = wps[cryptoRandomInt(wps.length)];
    return { x: wp.x, y: wp.y };
  }
  const pts = room.arena.spawnPoints;
  const pt = pts[cryptoRandomInt(pts.length)];
  return { x: pt.x, y: pt.y };
}

function getAllWalls(room: ManagedRoom): WallSegment[] {
  return room.lockdownWalls.length > 0
    ? [...room.arena.walls, ...room.lockdownWalls]
    : room.arena.walls;
}

function getGoalTargetPos(room: ManagedRoom, bot: ServerPlayer): Vec2 | null {
  const g = bot.brain?.goal;
  if (!g) return null;
  if (g.kind === 'wander') return { x: g.x, y: g.y };
  if (g.kind === 'task' || g.kind === 'fake_task') {
    const node = room.arena.taskNodes.find(n => n.id === g.nodeId);
    return node ? { x: node.x, y: node.y } : null;
  }
  if (g.kind === 'repair') {
    const node = room.arena.sabotageNodes.find(n => n.id === g.nodeId);
    return node ? { x: node.x, y: node.y } : null;
  }
  if (g.kind === 'report') {
    const body = room.bodies.find(b => b.id === g.bodyId);
    return body ? { x: body.x, y: body.y } : null;
  }
  if (g.kind === 'hunt') {
    const target = room.players.get(g.targetId);
    if (!target || !target.alive || target.inShaftId) return null;
    return { x: target.x, y: target.y };
  }
  return null;
}

function hasLivingWitness(
  room: ManagedRoom,
  killer: ServerPlayer,
  victimId: string,
  allWalls: readonly WallSegment[]
): boolean {
  const isAntag = killer.faction === 'antagonist';
  for (const other of room.players.values()) {
    if (other.id === killer.id || other.id === victimId) continue;
    if (!other.alive || other.inShaftId) continue;
    if (isAntag && other.faction === 'antagonist') continue;
    const d = Math.hypot(other.x - killer.x, other.y - killer.y);
    if (d <= POWER_CONSTANTS.WITNESS_RADIUS && hasLineOfSight(other.x, other.y, killer.x, killer.y, allWalls)) {
      return true;
    }
  }
  return false;
}

function pickIsolatedVictim(room: ManagedRoom, killer: ServerPlayer): ServerPlayer | null {
  const isAntag = killer.faction === 'antagonist';
  let best: ServerPlayer | null = null;
  let bestIsolation = -1;

  for (const cand of room.players.values()) {
    if (cand.id === killer.id || !cand.alive || cand.inShaftId) continue;
    if (isAntag && cand.faction === 'antagonist') continue;

    let nearestOther = Infinity;
    for (const witness of room.players.values()) {
      if (witness.id === killer.id || witness.id === cand.id) continue;
      if (!witness.alive || witness.inShaftId) continue;
      if (isAntag && witness.faction === 'antagonist') continue;
      const d = Math.hypot(witness.x - cand.x, witness.y - cand.y);
      if (d < nearestOther) nearestOther = d;
    }

    const distFromKiller = Math.hypot(cand.x - killer.x, cand.y - killer.y);
    const score = (nearestOther === Infinity ? 1200 : nearestOther) - distFromKiller * 0.25;
    if (score > bestIsolation) {
      bestIsolation = score;
      best = cand;
    }
  }

  return best;
}

function computeSabotageResponders(room: ManagedRoom): Map<string, string> {
  const assignments = new Map<string, string>();
  const sab = room.sabotage.kind;
  if (sab !== 'power' && sab !== 'meltdown') return assignments;

  const eligibleBots = [...room.players.values()].filter(
    p => p.isBot && p.alive && !p.inShaftId && !p.watchingCctv && p.faction !== 'antagonist'
  );
  if (eligibleBots.length === 0) return assignments;

  if (sab === 'power') {
    const node = room.arena.sabotageNodes.find(n => n.kind === 'power');
    if (!node) return assignments;
    eligibleBots.sort(
      (a, b) => Math.hypot(a.x - node.x, a.y - node.y) - Math.hypot(b.x - node.x, b.y - node.y)
    );
    assignments.set(eligibleBots[0].id, node.id);
    return assignments;
  }

  const nodeA = room.arena.sabotageNodes.find(n => n.kind === 'meltdown_a');
  const nodeB = room.arena.sabotageNodes.find(n => n.kind === 'meltdown_b');
  if (!nodeA || !nodeB) return assignments;

  const sortedA = [...eligibleBots].sort(
    (a, b) => Math.hypot(a.x - nodeA.x, a.y - nodeA.y) - Math.hypot(b.x - nodeA.x, b.y - nodeA.y)
  );
  const botA = sortedA[0];
  assignments.set(botA.id, nodeA.id);

  const remaining = eligibleBots.filter(b => b.id !== botA.id);
  if (remaining.length > 0) {
    remaining.sort(
      (a, b) => Math.hypot(a.x - nodeB.x, a.y - nodeB.y) - Math.hypot(b.x - nodeB.x, b.y - nodeB.y)
    );
    assignments.set(remaining[0].id, nodeB.id);
  }
  return assignments;
}

function tickLobbyBot(room: ManagedRoom, bot: ServerPlayer, dtSec: number): void {
  const brain = bot.brain;
  if (!brain) return;

  if (brain.pauseSec > 0) {
    brain.pauseSec -= dtSec;
    bot.moveX = 0;
    bot.moveY = 0;
    return;
  }

  if (!brain.goal || brain.goal.kind !== 'wander') {
    const pt = pickRandomWaypoint(room);
    brain.goal = { kind: 'wander', x: pt.x, y: pt.y };
  }

  const dx = brain.goal.x - bot.x;
  const dy = brain.goal.y - bot.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 22) {
    brain.goal = null;
    brain.pauseSec = 0.6 + Math.random() * 1.4;
    bot.moveX = 0;
    bot.moveY = 0;
    return;
  }

  bot.moveX = (dx / dist) * 0.68;
  bot.moveY = (dy / dist) * 0.68;
  bot.aimAngle = Math.atan2(dy, dx);
}

/**
 * Ghost bots float directly through walls to finish remaining real Protagonist tasks.
 */
function tickGhostBot(room: ManagedRoom, bot: ServerPlayer, dtSec: number): void {
  const brain = bot.brain;
  if (!brain) return;

  if (!ROLE_SPECS[bot.role].countsTowardTaskBar) {
    bot.moveX = 0;
    bot.moveY = 0;
    return;
  }

  if (bot.activeTask) {
    bot.moveX = 0;
    bot.moveY = 0;
    brain.waitSec -= dtSec;
    if (brain.waitSec <= 0) {
      const nodeId = bot.activeTask.nodeId;
      const task = bot.tasks.find(t => !t.completed && t.nodeIds[t.stepIndex] === nodeId);
      const res = completeTask(room, bot, nodeId, task?.pin ?? undefined);
      if (res.ok) {
        brain.goal = null;
        brain.route = [];
        brain.pauseSec = 0.35;
      } else if (res.error?.includes('too fast')) {
        brain.waitSec = 0.3;
      } else {
        bot.activeTask = null;
        brain.goal = null;
        brain.route = [];
      }
    }
    return;
  }

  if (brain.pauseSec > 0) {
    brain.pauseSec -= dtSec;
    bot.moveX = 0;
    bot.moveY = 0;
    return;
  }

  if (!brain.goal || brain.goal.kind !== 'task') {
    const nextTask = bot.tasks.find(t => !t.completed);
    const nodeId = nextTask?.nodeIds[nextTask.stepIndex];
    if (!nodeId) {
      bot.moveX = 0;
      bot.moveY = 0;
      return;
    }
    brain.goal = { kind: 'task', nodeId };
  }

  const node = room.arena.taskNodes.find(n => n.id === (brain.goal?.kind === 'task' ? brain.goal.nodeId : ''));
  if (!node) {
    brain.goal = null;
    bot.moveX = 0;
    bot.moveY = 0;
    return;
  }

  const dx = node.x - bot.x;
  const dy = node.y - bot.y;
  const dist = Math.hypot(dx, dy);

  if (dist <= POWER_CONSTANTS.TASK_INTERACT_RADIUS - 16) {
    const started = startTask(room, bot, node.id);
    if (started.ok) {
      const task = bot.tasks.find(t => !t.completed && t.nodeIds[t.stepIndex] === node.id);
      const minSec = task ? TASK_DEFS[task.taskType].minStepSec : 1.5;
      brain.waitSec = minSec + 0.3 + Math.random() * 0.7;
      bot.moveX = 0;
      bot.moveY = 0;
    } else {
      brain.goal = null;
    }
    return;
  }

  bot.moveX = (dx / dist) * 0.78;
  bot.moveY = (dy / dist) * 0.78;
  bot.aimAngle = Math.atan2(dy, dx);
}

export function tickBots(room: ManagedRoom, dtSec: number, deps: BotTickDeps): void {
  if (room.phase === 'lobby') {
    for (const p of room.players.values()) {
      if (p.isBot) tickLobbyBot(room, p, dtSec);
    }
    return;
  }

  if (room.phase !== 'playing') return;

  const allWalls = getAllWalls(room);
  const sabotageResponders = computeSabotageResponders(room);

  for (const bot of room.players.values()) {
    if (room.phase !== 'playing') return;
    if (!bot.isBot || !bot.brain) continue;

    if (!bot.alive) {
      tickGhostBot(room, bot, dtSec);
      continue;
    }

    const brain = bot.brain;

    // 1. Observe world events within witness range & LOS
    for (const ev of room.worldEvents) {
      if (ev.id <= brain.lastEventId) continue;
      if (ev.actorId !== bot.id) {
        const d = Math.hypot(ev.x - bot.x, ev.y - bot.y);
        if (d <= POWER_CONSTANTS.WITNESS_RADIUS && hasLineOfSight(bot.x, bot.y, ev.x, ev.y, allWalls)) {
          brain.memory.push({ suspectId: ev.actorId, kind: ev.kind, atSec: ev.atSec });
          if (brain.memory.length > 12) brain.memory.shift();
        }
      }
    }
    if (room.worldEvents.length > 0) {
      brain.lastEventId = room.worldEvents[room.worldEvents.length - 1].id;
    }

    // 2. Watching CCTV: remain frozen until server auto-closes
    if (bot.watchingCctv) {
      bot.moveX = 0;
      bot.moveY = 0;
      continue;
    }

    // 3. Inside a Service Shaft
    if (bot.inShaftId) {
      bot.moveX = 0;
      bot.moveY = 0;
      brain.waitSec -= dtSec;
      if (brain.waitSec <= 0) {
        const curShaft = room.arena.shafts.find(s => s.id === bot.inShaftId);
        if (brain.shaftPlan > 0 && curShaft && curShaft.linksTo.length > 0) {
          const nextId = curShaft.linksTo[cryptoRandomInt(curShaft.linksTo.length)];
          moveShaft(room, bot, nextId);
          brain.shaftPlan -= 1;
          brain.waitSec = 0.8 + Math.random() * 0.7;
        } else {
          toggleShaft(room, bot);
          brain.goal = null;
          brain.route = [];
          brain.pauseSec = 0.25;
        }
      }
      continue;
    }

    // 4. Completing an active task
    if (bot.activeTask) {
      bot.moveX = 0;
      bot.moveY = 0;
      brain.waitSec -= dtSec;
      if (brain.waitSec <= 0) {
        const nodeId = bot.activeTask.nodeId;
        const task = bot.tasks.find(t => !t.completed && t.nodeIds[t.stepIndex] === nodeId);
        const res = completeTask(room, bot, nodeId, task?.pin ?? undefined);
        if (res.ok) {
          brain.goal = null;
          brain.route = [];
          brain.pauseSec = 0.35 + Math.random() * 0.65;
        } else if (res.error?.includes('too fast')) {
          brain.waitSec = 0.3;
        } else {
          bot.activeTask = null;
          brain.goal = null;
          brain.route = [];
        }
      }
      continue;
    }

    // 5. Delayed body report activation
    if (brain.reportDelaySec !== null) {
      brain.reportDelaySec -= dtSec;
      if (brain.reportDelaySec <= 0) {
        brain.reportDelaySec = null;
        if (room.sabotage.kind !== 'meltdown' && room.bodies.length > 0) {
          let bestBody = null;
          let bestDist = MEETING_CONSTANTS.BOT_REPORT_SIGHT + 80;
          for (const b of room.bodies) {
            const d = Math.hypot(b.x - bot.x, b.y - bot.y);
            if (d <= bestDist) {
              bestDist = d;
              bestBody = b;
            }
          }
          if (bestBody) {
            brain.goal = { kind: 'report', bodyId: bestBody.id };
            brain.route = findRoute(room.arena, allWalls, { x: bot.x, y: bot.y }, bestBody);
            brain.pauseSec = 0;
          }
        }
      }
    }

    // 6. Sabotage responder override (unless heading to report a body)
    const repairNodeId = sabotageResponders.get(bot.id);
    if (repairNodeId && brain.goal?.kind !== 'report') {
      if (brain.goal?.kind !== 'repair' || brain.goal.nodeId !== repairNodeId) {
        brain.goal = { kind: 'repair', nodeId: repairNodeId };
        brain.route = [];
        brain.pauseSec = 0;
      }
    } else if (brain.goal?.kind === 'repair' && !repairNodeId) {
      bot.repairActive = false;
      brain.goal = null;
      brain.route = [];
    }

    // 7. Role powers & body sight think step (every 0.5s)
    brain.thinkSec -= dtSec;
    if (brain.thinkSec <= 0) {
      brain.thinkSec = 0.5;
      runBotRoleThink(room, bot, allWalls, deps);
      if (room.phase !== 'playing') return;
      if (bot.watchingCctv || bot.inShaftId || !bot.alive) continue;
    }

    // 8. Killer opportunistic takedown check
    if (roleCanTakedown(bot.role) && bot.takedownCooldownSec <= 0) {
      const isAntag = bot.faction === 'antagonist';
      let targetInRange: ServerPlayer | null = null;
      let bestDist: number = POWER_CONSTANTS.TAKEDOWN_RANGE;
      for (const other of room.players.values()) {
        if (other.id === bot.id || !other.alive || other.inShaftId) continue;
        if (isAntag && other.faction === 'antagonist') continue;
        const d = Math.hypot(other.x - bot.x, other.y - bot.y);
        if (d <= bestDist) {
          bestDist = d;
          targetInRange = other;
        }
      }

      if (targetInRange && !hasLivingWitness(room, bot, targetInRange.id, allWalls)) {
        const res = useQ(room, bot);
        if (res.ok) {
          brain.goal = null;
          brain.route = [];
          if (bot.role === 'cleaner' && (bot.primaryCharges ?? 0) > 0 && bot.primaryCooldownSec <= 0) {
            usePrimary(room, bot);
          }
          if (ROLE_SPECS[bot.role].canUseShafts) {
            let nearShaft = null;
            let nearDist = 300;
            for (const s of room.arena.shafts) {
              const d = Math.hypot(s.x - bot.x, s.y - bot.y);
              if (d <= nearDist) {
                nearDist = d;
                nearShaft = s;
              }
            }
            if (nearShaft) {
              if (nearDist <= POWER_CONSTANTS.SHAFT_RANGE) {
                const enter = toggleShaft(room, bot);
                if (enter.ok) {
                  brain.shaftPlan = 1;
                  brain.waitSec = 0.8 + Math.random() * 0.6;
                  continue;
                }
              } else {
                brain.goal = { kind: 'wander', x: nearShaft.x, y: nearShaft.y };
                brain.route = findRoute(room.arena, allWalls, { x: bot.x, y: bot.y }, nearShaft);
              }
            }
          }
        }
      }
    }

    // 9. Pause check
    if (brain.pauseSec > 0 && brain.goal?.kind !== 'repair' && brain.goal?.kind !== 'report') {
      brain.pauseSec -= dtSec;
      bot.moveX = 0;
      bot.moveY = 0;
      continue;
    }

    // 10. Select a new goal if none
    if (!brain.goal) {
      if (roleCanTakedown(bot.role) && bot.takedownCooldownSec <= 3) {
        const victim = pickIsolatedVictim(room, bot);
        if (victim) {
          brain.goal = { kind: 'hunt', targetId: victim.id };
          brain.repathSec = 0;
        }
      }

      if (!brain.goal && ROLE_SPECS[bot.role].countsTowardTaskBar) {
        const nextTask = bot.tasks.find(t => !t.completed);
        const nodeId = nextTask?.nodeIds[nextTask.stepIndex];
        if (nodeId) {
          brain.goal = { kind: 'task', nodeId };
        }
      }

      if (!brain.goal && !ROLE_SPECS[bot.role].countsTowardTaskBar && chance(0.65)) {
        const nextFake = bot.tasks.find(t => !t.completed);
        const nodeId = nextFake?.nodeIds[nextFake.stepIndex];
        if (nodeId) {
          brain.goal = { kind: 'fake_task', nodeId };
        }
      }

      if (!brain.goal) {
        const wp = pickRandomWaypoint(room);
        brain.goal = { kind: 'wander', x: wp.x, y: wp.y };
      }

      const targetPos = getGoalTargetPos(room, bot);
      if (targetPos) {
        brain.route = findRoute(room.arena, allWalls, { x: bot.x, y: bot.y }, targetPos);
      } else {
        brain.goal = null;
        continue;
      }
    }

    // 11. Periodic repath for moving hunt targets
    if (brain.goal.kind === 'hunt') {
      if (bot.takedownCooldownSec > 3) {
        brain.goal = null;
        brain.route = [];
        continue;
      }
      brain.repathSec -= dtSec;
      if (brain.repathSec <= 0) {
        brain.repathSec = 1.0;
        const pos = getGoalTargetPos(room, bot);
        if (!pos) {
          brain.goal = null;
          brain.route = [];
          continue;
        }
        brain.route = findRoute(room.arena, allWalls, { x: bot.x, y: bot.y }, pos);
      }
    }

    const goalPos = getGoalTargetPos(room, bot);
    if (!goalPos) {
      bot.repairActive = false;
      brain.goal = null;
      brain.route = [];
      continue;
    }

    // 12. Goal arrival handling
    const distToGoal = Math.hypot(goalPos.x - bot.x, goalPos.y - bot.y);

    if (brain.goal.kind === 'report') {
      if (distToGoal <= MEETING_CONSTANTS.REPORT_RANGE - 10) {
        const rep = reportBody(room, bot);
        if (rep.ok) return;
        brain.goal = null;
        brain.route = [];
        continue;
      }
    }

    if (brain.goal.kind === 'repair') {
      if (distToGoal <= SABOTAGE_CONSTANTS.REPAIR_RADIUS - 12) {
        bot.moveX = 0;
        bot.moveY = 0;
        bot.repairActive = true;
        brain.stuckSec = 0;
        continue;
      }
      bot.repairActive = false;
    } else {
      bot.repairActive = false;
    }

    if (
      (brain.goal.kind === 'task' || brain.goal.kind === 'fake_task') &&
      distToGoal <= POWER_CONSTANTS.TASK_INTERACT_RADIUS - 16
    ) {
      const nodeId = brain.goal.nodeId;
      const started = startTask(room, bot, nodeId);
      if (started.ok) {
        const task = bot.tasks.find(t => !t.completed && t.nodeIds[t.stepIndex] === nodeId);
        const minSec = task ? TASK_DEFS[task.taskType].minStepSec : 1.5;
        brain.waitSec = minSec + 0.3 + Math.random() * 0.9;
        bot.moveX = 0;
        bot.moveY = 0;
        brain.stuckSec = 0;
      } else {
        brain.goal = null;
        brain.route = [];
      }
      continue;
    }

    if (brain.goal.kind === 'wander' && distToGoal <= 24) {
      if (ROLE_SPECS[bot.role].canUseShafts && bot.takedownCooldownSec > room.settings.takedownCooldownSec - 8) {
        const enter = toggleShaft(room, bot);
        if (enter.ok) {
          brain.shaftPlan = 1;
          brain.waitSec = 0.8 + Math.random() * 0.6;
          brain.goal = null;
          brain.route = [];
          continue;
        }
      }
      brain.goal = null;
      brain.route = [];
      brain.pauseSec = 0.45 + Math.random() * 0.9;
      bot.moveX = 0;
      bot.moveY = 0;
      continue;
    }

    // 13. Advance along route
    if (brain.route.length === 0) {
      brain.route = findRoute(room.arena, allWalls, { x: bot.x, y: bot.y }, goalPos);
    }

    while (brain.route.length > 1) {
      const wp = brain.route[0];
      if (Math.hypot(wp.x - bot.x, wp.y - bot.y) < 22) {
        brain.route.shift();
      } else {
        break;
      }
    }

    const nextPt = brain.route[0] ?? goalPos;
    const dx = nextPt.x - bot.x;
    const dy = nextPt.y - bot.y;
    const d = Math.hypot(dx, dy);
    const speedScale =
      brain.goal.kind === 'hunt' || brain.goal.kind === 'report' ? 0.85 : 0.72;

    if (d > 2) {
      bot.moveX = (dx / d) * speedScale;
      bot.moveY = (dy / d) * speedScale;
      bot.aimAngle = Math.atan2(dy, dx);
    } else {
      bot.moveX = 0;
      bot.moveY = 0;
    }

    // 14. Stuck detection & recovery
    brain.stuckSec += dtSec;
    if (brain.stuckSec >= 1.5) {
      const moved = Math.hypot(bot.x - brain.lastX, bot.y - brain.lastY);
      brain.lastX = bot.x;
      brain.lastY = bot.y;
      brain.stuckSec = 0;

      if (moved < 6) {
        brain.stuckCount += 1;
        if (brain.stuckCount >= 3) {
          brain.stuckCount = 0;
          const wp = pickRandomWaypoint(room);
          brain.goal = { kind: 'wander', x: wp.x, y: wp.y };
          brain.route = findRoute(room.arena, allWalls, { x: bot.x, y: bot.y }, wp);
        } else {
          brain.route = findRoute(room.arena, allWalls, { x: bot.x, y: bot.y }, goalPos);
        }
      } else {
        brain.stuckCount = 0;
      }
    }
  }
}

function runBotRoleThink(
  room: ManagedRoom,
  bot: ServerPlayer,
  allWalls: readonly WallSegment[],
  deps: BotTickDeps
): void {
  const brain = bot.brain;
  if (!brain) return;

  // Body sight check for living non-antagonist bots
  if (
    bot.faction !== 'antagonist' &&
    room.sabotage.kind !== 'meltdown' &&
    brain.reportDelaySec === null &&
    brain.goal?.kind !== 'report' &&
    room.bodies.length > 0
  ) {
    for (const b of room.bodies) {
      const d = Math.hypot(b.x - bot.x, b.y - bot.y);
      if (d <= MEETING_CONSTANTS.BOT_REPORT_SIGHT && hasLineOfSight(bot.x, bot.y, b.x, b.y, allWalls)) {
        brain.reportDelaySec = 0.6 + Math.random() * 0.8;
        break;
      }
    }
  }

  switch (bot.role) {
    case 'medic':
      if (room.elapsedSec >= 20 && (bot.primaryCharges ?? 0) > 0) {
        usePrimary(room, bot);
      }
      break;

    case 'detective':
      if (bot.primaryCooldownSec <= 0) {
        const bodyNear = room.bodies.some(
          b => Math.hypot(b.x - bot.x, b.y - bot.y) <= POWER_CONSTANTS.FORENSICS_RANGE
        );
        if (bodyNear) usePrimary(room, bot);
      }
      if (bot.secondaryCooldownSec <= 0 && (bot.secondaryCharges ?? 0) > 0) {
        const res = useSecondary(room, bot);
        if (res.ok && bot.lastAudit?.flagged) {
          brain.memory.push({
            suspectId: bot.lastAudit.targetId,
            kind: 'audit',
            atSec: room.elapsedSec
          });
          if (brain.memory.length > 12) brain.memory.shift();
          bot.lastAudit = null;
        }
      }
      break;

    case 'security_lead':
      if (bot.cctvPortableCooldownSec <= 0 && !room.powerOutage && chance(0.1)) {
        usePrimary(room, bot, deps.openPortableCctv);
      }
      break;

    case 'night_guard':
      if (bot.stunShotAvailable) {
        const suspectIds = new Set(
          brain.memory.filter(m => m.kind === 'takedown').map(m => m.suspectId)
        );
        let sawSuspectInRange = false;
        for (const id of suspectIds) {
          const p = room.players.get(id);
          if (
            p &&
            p.alive &&
            !p.inShaftId &&
            Math.hypot(p.x - bot.x, p.y - bot.y) <= POWER_CONSTANTS.STUN_RANGE &&
            hasLineOfSight(bot.x, bot.y, p.x, p.y, allWalls)
          ) {
            sawSuspectInRange = true;
            break;
          }
        }
        if (sawSuspectInRange) {
          useQ(room, bot);
        }
      }
      break;

    case 'mimic':
      if (brain.goal?.kind === 'hunt' && bot.primaryCooldownSec <= 0 && bot.disguiseRemainingSec <= 0) {
        usePrimary(room, bot);
      }
      break;

    case 'whistleblower':
      if (bot.primaryCooldownSec <= 0) {
        usePrimary(room, bot);
      }
      break;

    case 'scapegoat':
      if (!brain.scapegoatBeeped && room.elapsedSec >= 60 && (bot.primaryCharges ?? 0) > 0) {
        const res = usePrimary(room, bot);
        if (res.ok) brain.scapegoatBeeped = true;
      }
      break;

    default:
      break;
  }

  // Antagonist sabotage chance
  if (
    ROLE_SPECS[bot.role].canSabotage &&
    room.sabotage.kind === null &&
    room.elapsedSec >= SABOTAGE_CONSTANTS.START_DELAY_SEC &&
    room.sabotageCooldownSec <= 0 &&
    chance(0.02)
  ) {
    const roll = cryptoRandomInt(100);
    const kind: SabotageKind = roll < 45 ? 'power' : roll < 80 ? 'lockdown' : 'meltdown';
    const roomId =
      kind === 'lockdown' && room.arena.rooms.length > 0
        ? room.arena.rooms[cryptoRandomInt(room.arena.rooms.length)].id
        : undefined;
    triggerSabotage(room, bot, kind, roomId, deps.closeAllCctv);
  }
}

function pickTopMemorySuspect(
  room: ManagedRoom,
  bot: ServerPlayer
): { suspect: ServerPlayer; kind: 'takedown' | 'audit' | 'shaft' } | null {
  const brain = bot.brain;
  if (!brain) return null;

  const isAntag = bot.faction === 'antagonist';
  const priorities: Array<'takedown' | 'audit' | 'shaft'> = ['takedown', 'audit', 'shaft'];

  for (const kind of priorities) {
    for (let i = brain.memory.length - 1; i >= 0; i--) {
      const m = brain.memory[i];
      if (m.kind !== kind) continue;
      const cand = room.players.get(m.suspectId);
      if (!cand || !cand.alive || cand.id === bot.id) continue;
      if (isAntag && cand.faction === 'antagonist') continue;
      return { suspect: cand, kind };
    }
  }
  return null;
}

function composeBotChat(room: ManagedRoom, bot: ServerPlayer): string {
  const top = pickTopMemorySuspect(room, bot);
  if (top) {
    if (top.kind === 'takedown') return `I saw ${top.suspect.name} take someone down!`;
    if (top.kind === 'audit') return `${top.suspect.name} audited FLAGGED.`;
    return `${top.suspect.name} used a service shaft!`;
  }

  if (bot.faction === 'antagonist' && chance(0.25)) {
    const nonAllies = [...room.players.values()].filter(
      p => p.alive && p.id !== bot.id && p.faction !== 'antagonist'
    );
    if (nonAllies.length > 0) {
      const pick = nonAllies[cryptoRandomInt(nonAllies.length)];
      return `I think ${pick.name} was acting weird.`;
    }
  }

  const randomRoom =
    room.arena.rooms.length > 0
      ? room.arena.rooms[cryptoRandomInt(room.arena.rooms.length)].name
      : 'the hall';
  const generic = [
    'Where was the body?',
    `I was in ${randomRoom}.`,
    'No info, skipping.',
    'Anyone see anything?'
  ];
  return generic[cryptoRandomInt(generic.length)];
}

function decideBotVote(room: ManagedRoom, bot: ServerPlayer): string {
  const top = pickTopMemorySuspect(room, bot);
  if (top) return top.suspect.id;

  if (bot.faction === 'antagonist' && room.meeting && chance(0.5)) {
    const counts = new Map<string, number>();
    for (const targetId of room.meeting.votes.values()) {
      if (targetId === 'skip') continue;
      const cand = room.players.get(targetId);
      if (!cand || !cand.alive || cand.faction === 'antagonist') continue;
      counts.set(targetId, (counts.get(targetId) ?? 0) + 1);
    }
    let bestId: string | null = null;
    let bestCount = 0;
    for (const [id, c] of counts.entries()) {
      if (c > bestCount) {
        bestCount = c;
        bestId = id;
      }
    }
    if (bestId) return bestId;
  }

  return 'skip';
}

export function tickMeetingBots(
  room: ManagedRoom,
  _dtSec: number,
  deps: MeetingBotDeps
): void {
  const m = room.meeting;
  if (room.phase !== 'meeting' || !m) return;

  for (const bot of room.players.values()) {
    if (!bot.isBot || !bot.alive || !bot.brain) continue;
    const brain = bot.brain;

    if (m.stage === 'discussion') {
      if (
        !brain.meetingChatDone &&
        brain.meetingChatAtSec !== null &&
        m.stageElapsedSec >= brain.meetingChatAtSec
      ) {
        brain.meetingChatDone = true;
        deps.sendChat(room, bot, composeBotChat(room, bot), true);
      }
    } else if (m.stage === 'voting') {
      if (
        !m.votes.has(bot.id) &&
        brain.meetingVoteAtSec !== null &&
        m.stageElapsedSec >= brain.meetingVoteAtSec
      ) {
        deps.castVote(room, bot, decideBotVote(room, bot));
        if (m.stage !== 'voting') break;
      }
    }
  }
}
