import {
  POWER_CONSTANTS,
  ROLE_SPECS,
  SABOTAGE_CONSTANTS,
  TASK_DEFS,
  hasLineOfSight,
  roleCanTakedown,
  type SabotageKind,
  type Vec2,
  type WallSegment
} from '@ns13/shared';
import { findRoute } from './botNav.js';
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
    scapegoatBeeped: false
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

  // Meltdown: assign two nearest bots to Scanner A and Scanner B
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
    if (!bot.isBot || !bot.alive || !bot.brain) continue;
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

    // 3. Inside a Service Shaft: brief wait, optional hop, then exit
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

    // 5. Sabotage responder override
    const repairNodeId = sabotageResponders.get(bot.id);
    if (repairNodeId) {
      if (brain.goal?.kind !== 'repair' || brain.goal.nodeId !== repairNodeId) {
        brain.goal = { kind: 'repair', nodeId: repairNodeId };
        brain.route = [];
        brain.pauseSec = 0;
      }
    } else if (brain.goal?.kind === 'repair') {
      bot.repairActive = false;
      brain.goal = null;
      brain.route = [];
    }

    // 6. Role powers think step (every 0.5s)
    brain.thinkSec -= dtSec;
    if (brain.thinkSec <= 0) {
      brain.thinkSec = 0.5;
      runBotRoleThink(room, bot, allWalls, deps);
      if (bot.watchingCctv || bot.inShaftId || !bot.alive) continue;
    }

    // 7. Killer opportunistic takedown check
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

    // 8. Pause check
    if (brain.pauseSec > 0 && brain.goal?.kind !== 'repair') {
      brain.pauseSec -= dtSec;
      bot.moveX = 0;
      bot.moveY = 0;
      continue;
    }

    // 9. Select a new goal if none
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

    // 10. Periodic repath for moving hunt targets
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

    // 11. Goal arrival handling
    const distToGoal = Math.hypot(goalPos.x - bot.x, goalPos.y - bot.y);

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
      // If we wandered to a shaft after a takedown, try entering it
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

    // 12. Advance along route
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
    const speedScale = brain.goal.kind === 'hunt' ? 0.85 : 0.72;

    if (d > 2) {
      bot.moveX = (dx / d) * speedScale;
      bot.moveY = (dy / d) * speedScale;
      bot.aimAngle = Math.atan2(dy, dx);
    } else {
      bot.moveX = 0;
      bot.moveY = 0;
    }

    // 13. Stuck detection & recovery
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
        useSecondary(room, bot);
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
