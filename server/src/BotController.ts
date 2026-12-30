import {
  MEETING_CONSTANTS,
  POWER_CONSTANTS,
  ROLE_SPECS,
  SABOTAGE_CONSTANTS,
  TASK_DEFS,
  hasLineOfSight,
  roleCanTakedown,
  type ActionAck,
  type EmoteId,
  type PunishmentKind,
  type SabotageKind,
  type Vec2,
  type WallSegment
} from '@ns13/shared';
import { botPresentEvidence, evidenceSuspicion, thinkAboutEvidence } from './botEvidence.js';
import { managerSightingOf, reactToManager } from './botManagerSense.js';
import { pursueSecretGoal } from './goalBots.js';
import { findRoute } from './botNav.js';
import { apparentPlayer } from './Visibility.js';
import { BOT_SKILLS, type BotSkill } from './botSkill.js';
import { canSpeak, reportBody } from './MeetingEngine.js';
import { lure, lureCooldownFor } from './NightManagerEngine.js';
import { isThirteenthHour } from './ShiftClock.js';
import {
  moveShaft,
  toggleShaft,
  usePrimary,
  useQ,
  useSecondary,
  type OpenPortableCctvFn
} from './PowerEngine.js';
import { cuffLeaderFor, cuffPartner, isSuspended } from './PunishmentEngine.js';
import { chance, cryptoRandomInt } from './rng.js';
import { triggerSabotage, type CloseAllCctvFn } from './SabotageEngine.js';
import { tickBotHaunting } from './ghostBots.js';
import { playEmote } from './SocialEngine.js';
import type { BotBrain, ManagedRoom, ServerPlayer } from './serverTypes.js';
import { composeOfferChat, composeOfferDefense, decideOfferVote, tickOfferBot } from './offerBots.js';
import { lendAHand } from './pairBots.js';
import { useRadio } from './radioBots.js';
import { completeTask, startTask } from './TaskEngine.js';

export interface BotTickDeps {
  openPortableCctv: OpenPortableCctvFn;
  closeAllCctv: CloseAllCctvFn;
}

export interface MeetingBotDeps {
  castVote: (room: ManagedRoom, actor: ServerPlayer, targetId: string, punishment?: PunishmentKind) => ActionAck;
  sendChat: (room: ManagedRoom, actor: ServerPlayer, text: string, quick: boolean) => ActionAck;
}

/** A goal that takes longer than this to walk to is abandoned. */
const MAX_TRAVEL_SEC = 45;

function skillOf(room: ManagedRoom): BotSkill {
  return BOT_SKILLS[room.settings.botDifficulty];
}

/** Chances below are written per half-second think; faster thinkers must not roll more often overall. */
function thinkChance(room: ManagedRoom, perHalfSecond: number): boolean {
  return chance(perHalfSecond * (skillOf(room).thinkSec / 0.5));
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
    visitedRooms: [],
    sightings: [],
    vouchedClearIds: [],
    travelSec: 0,
    lastEventId: 0,
    shaftPlan: 0,
    scapegoatBeeped: false,
    reportDelaySec: null,
    meetingChatAtSec: null,
    meetingVoteAtSec: null,
    meetingChatDone: false,
    meetingDefenseDone: false
  };
}

function getRoomAt(room: ManagedRoom, x: number, y: number): { id: string; name: string } | null {
  const found = room.arena.rooms.find(
    r => x >= r.x && x <= r.x + r.width && y >= r.y && y <= r.y + r.height
  );
  return found ? { id: found.id, name: found.name } : null;
}

function recordBotObservations(
  room: ManagedRoom,
  bot: ServerPlayer,
  allWalls: readonly WallSegment[]
): void {
  const brain = bot.brain;
  if (!brain) return;

  // 1. Track room-visit alibi history (last 6 distinct consecutive rooms)
  const curRoom = getRoomAt(room, bot.x, bot.y);
  if (curRoom) {
    const lastVisit = brain.visitedRooms[brain.visitedRooms.length - 1];
    if (!lastVisit || lastVisit.roomId !== curRoom.id) {
      brain.visitedRooms.push({
        roomId: curRoom.id,
        roomName: curRoom.name,
        enteredAtSec: room.elapsedSec
      });
      if (brain.visitedRooms.length > 6) brain.visitedRooms.shift();
    }
  }

  // 2. Track LOS sightings of other living Shift-Bots + visual/repair vouches
  for (const other of room.players.values()) {
    if (other.id === bot.id || !other.alive || other.inShaftId) continue;
    const d = Math.hypot(other.x - bot.x, other.y - bot.y);
    if (d > 420 || !hasLineOfSight(bot.x, bot.y, other.x, other.y, allWalls)) continue;

    // Respect Badge Mimic disguise: bots perceive the disguised identity!
    let perceivedId = other.id;
    let perceivedName = other.name;
    if (other.disguisedName) {
      perceivedName = other.disguisedName;
      const impersonated = [...room.players.values()].find(p => p.name === other.disguisedName);
      if (impersonated) perceivedId = impersonated.id;
    }

    const otherRoom = getRoomAt(room, other.x, other.y) ?? curRoom;
    const roomId = otherRoom?.id ?? 'hall';
    const roomName = otherRoom?.name ?? room.arena.name;

    // Throttle duplicate sightings of the same player in the same room to once every 4s
    const recentSame = brain.sightings.find(
      s => s.playerId === perceivedId && s.roomId === roomId && room.elapsedSec - s.atSec < 4
    );
    if (!recentSame) {
      brain.sightings.push({
        playerId: perceivedId,
        playerName: perceivedName,
        roomId,
        roomName,
        atSec: room.elapsedSec,
        workingTask: Boolean(other.activeTask) || other.repairActive
      });
      if (brain.sightings.length > skillOf(room).sightingSize) brain.sightings.shift();
    }

    // Vouch clear if we physically saw them repairing a sabotage or triggering a Visual Proof!
    if (bot.faction === 'protagonist' && !brain.vouchedClearIds.includes(perceivedId)) {
      const doingVisualProof = room.visualProofs.some(vp => {
        const node = room.arena.taskNodes.find(n => n.id === vp.nodeId);
        return node ? Math.hypot(other.x - node.x, other.y - node.y) <= 95 : false;
      });
      if (other.repairActive || doingVisualProof) {
        brain.vouchedClearIds.push(perceivedId);
      }
    }
  }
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

function canReportNow(room: ManagedRoom): boolean {
  return !room.offer && room.sabotage.kind !== 'meltdown' && !isThirteenthHour(room);
}

function getAllWalls(room: ManagedRoom): WallSegment[] {
  return room.lockdownWalls.length > 0
    ? [...room.arena.walls, ...room.lockdownWalls]
    : room.arena.walls;
}

function getGoalTargetPos(room: ManagedRoom, bot: ServerPlayer): Vec2 | null {
  const g = bot.brain?.goal;
  if (!g) return null;
  if (g.kind === 'wander' || g.kind === 'spot') return { x: g.x, y: g.y };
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
  if (g.kind === 'help') {
    const owner = room.players.get(g.ownerId);
    const node = owner && room.arena.taskNodes.find(n => n.id === owner.activeTask?.nodeId);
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
    if (d <= POWER_CONSTANTS.WITNESS_RADIUS * skillOf(room).cautionScale && hasLineOfSight(other.x, other.y, killer.x, killer.y, allWalls)) {
      return true;
    }
  }
  return false;
}

function pickIsolatedVictim(room: ManagedRoom, killer: ServerPlayer): ServerPlayer | null {
  const isAntag = killer.faction === 'antagonist';
  let best: ServerPlayer | null = null;
  let bestIsolation = -Infinity;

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
    const score = (nearestOther === Infinity ? 1200 : nearestOther) - distFromKiller * skillOf(room).huntDistanceWeight;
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
    p =>
      p.isBot && p.alive && !p.inShaftId && !p.watchingCctv && p.faction !== 'antagonist' &&
      cuffLeaderFor(room, p)?.isBot !== false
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

  const remaining = eligibleBots.filter(b => b.id !== botA.id && b.id !== cuffPartner(room, botA.id)?.id);
  if (remaining.length > 0) {
    remaining.sort(
      (a, b) => Math.hypot(a.x - nodeB.x, a.y - nodeB.y) - Math.hypot(b.x - nodeB.x, b.y - nodeB.y)
    );
    assignments.set(remaining[0].id, nodeB.id);
  }
  return assignments;
}

const FRIENDLY_EMOTES: readonly EmoteId[] = ['wave', 'thumbs_up', 'laugh', 'sleepy', 'heart'];

/** Aimless strolling: lobby bots, and ghosts with nothing left to do. */
function tickStrollingBot(room: ManagedRoom, bot: ServerPlayer, dtSec: number): void {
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
    if (chance(0.12)) playEmote(room, bot, FRIENDLY_EMOTES[cryptoRandomInt(FRIENDLY_EMOTES.length)]);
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

  tickBotHaunting(room, bot, dtSec);

  const hasWork = ROLE_SPECS[bot.role].countsTowardTaskBar && bot.tasks.some(t => !t.completed);
  if (!hasWork) {
    tickStrollingBot(room, bot, dtSec);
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
      const skill = skillOf(room);
      brain.waitSec = minSec + skill.taskExtraMinSec + Math.random() * skill.taskExtraRandSec * (7 / 9);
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
      if (p.isBot) tickStrollingBot(room, p, dtSec);
    }
    return;
  }

  if (room.phase !== 'playing') return;

  const skill = skillOf(room);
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
      if (ev.actorId !== bot.id && (skill.noticeChance >= 1 || chance(skill.noticeChance))) {
        const d = Math.hypot(ev.x - bot.x, ev.y - bot.y);
        if (d <= POWER_CONSTANTS.WITNESS_RADIUS && hasLineOfSight(bot.x, bot.y, ev.x, ev.y, allWalls)) {
          const actor = room.players.get(ev.actorId);
          // A witness blames whoever a disguised Mimic was passing for.
          const seenAsId = actor ? apparentPlayer(room, actor).id : ev.actorId;
          if (seenAsId !== bot.id) {
            const evRoom = getRoomAt(room, ev.x, ev.y);
            brain.memory.push({
              suspectId: seenAsId,
              kind: ev.kind,
              atSec: ev.atSec,
              roomName: evRoom?.name
            });
            if (brain.memory.length > skillOf(room).memorySize) brain.memory.shift();
          }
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

    // The Night Manager comes first: hide, creep past or run
    if (reactToManager(room, bot, allWalls, skill.noticeChance, dtSec)) continue;

    if (tickOfferBot(room, bot, allWalls)) continue;

    pursueSecretGoal(room, bot);
    useRadio(room, bot);
    if (lendAHand(room, bot)) continue;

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
        if (canReportNow(room) && room.bodies.length > 0) {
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
      brain.thinkSec = skill.thinkSec;
      runBotRoleThink(room, bot, allWalls, deps);
      if (room.phase !== 'playing') return;
      if (bot.watchingCctv || bot.inShaftId || !bot.alive) continue;
    }

    // 8. Killer opportunistic takedown check
    if (roleCanTakedown(bot.role) && bot.takedownCooldownSec <= 0 && !isSuspended(room, bot.id)) {
      const isAntag = bot.faction === 'antagonist';
      const sparedId = sparedCuffPartnerId(room, bot);
      let targetInRange: ServerPlayer | null = null;
      let bestDist: number = POWER_CONSTANTS.TAKEDOWN_RANGE;
      for (const other of room.players.values()) {
        if (other.id === bot.id || !other.alive || other.inShaftId) continue;
        if (other.spawnProtectionSec > 0 || other.id === sparedId) continue;
        if (isAntag && other.faction === 'antagonist') continue;
        const d = Math.hypot(other.x - bot.x, other.y - bot.y);
        if (d <= bestDist) {
          bestDist = d;
          targetInRange = other;
        }
      }

      if (targetInRange && !hasLivingWitness(room, bot, targetInRange.id, allWalls)) {
        const res = useQ(room, bot, targetInRange.id);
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

    // A cuffed bot stays with its partner unless it is the one leading
    const leader = cuffLeaderFor(room, bot);
    if (leader && !hasBusinessInReach(room, bot)) {
      followCuffPartner(room, bot, leader, allWalls, dtSec);
      continue;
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
      if (
        roleCanTakedown(bot.role) && bot.takedownCooldownSec <= skill.huntLeadSec &&
        !isSuspended(room, bot.id) && !cuffPartner(room, bot.id)
      ) {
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
      brain.travelSec = 0;
    }

    // 11. Periodic repath for moving hunt targets
    if (brain.goal.kind === 'hunt') {
      if (bot.takedownCooldownSec > skill.huntLeadSec) {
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
        brain.waitSec = minSec + skill.taskExtraMinSec + Math.random() * skill.taskExtraRandSec;
        bot.moveX = 0;
        bot.moveY = 0;
        brain.stuckSec = 0;
      } else {
        brain.goal = null;
        brain.route = [];
      }
      continue;
    }

    if ((brain.goal.kind === 'wander' || brain.goal.kind === 'spot') && distToGoal <= 24) {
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
      if (Math.hypot(wp.x - bot.x, wp.y - bot.y) < 14) {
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
    brain.travelSec += dtSec;
    if (brain.travelSec >= MAX_TRAVEL_SEC && brain.goal.kind !== 'repair') {
      // Walking but never arriving, e.g. pacing around an obstacle: try somewhere else first.
      const wp = pickRandomWaypoint(room);
      brain.travelSec = 0;
      brain.goal = { kind: 'wander', x: wp.x, y: wp.y };
      brain.route = findRoute(room.arena, allWalls, { x: bot.x, y: bot.y }, wp);
    }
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
          brain.route = findRoute(room.arena, allWalls, { x: bot.x, y: bot.y }, wp, true);
        } else {
          brain.route = findRoute(room.arena, allWalls, { x: bot.x, y: bot.y }, goalPos, true);
        }
      } else {
        brain.stuckCount = 0;
      }
    }
  }
}

/** Killing your own cuff partner is a confession, so bots only do it when it wins the match. */
function sparedCuffPartnerId(room: ManagedRoom, bot: ServerPlayer): string | null {
  const partner = cuffPartner(room, bot.id);
  if (!partner) return null;
  const living = [...room.players.values()].filter(p => p.alive && p.id !== partner.id);
  const allies = living.filter(p => p.faction === 'antagonist').length;
  const rogueLeft = living.some(p => p.role === 'rogue_agent');
  const wins =
    bot.role === 'rogue_agent' ? living.length <= 2 : !rogueLeft && allies >= living.length - allies;
  return wins ? null : partner.id;
}

/** Whether a led bot can report a body or start its next task from where it stands. */
function hasBusinessInReach(room: ManagedRoom, bot: ServerPlayer): boolean {
  const brain = bot.brain;
  if (!brain) return false;
  if (brain.goal?.kind === 'report') {
    const body = getGoalTargetPos(room, bot);
    return body !== null && Math.hypot(body.x - bot.x, body.y - bot.y) <= MEETING_CONSTANTS.REPORT_RANGE - 10;
  }
  if (!ROLE_SPECS[bot.role].countsTowardTaskBar) return false;
  const task = bot.tasks.find(t => !t.completed);
  const node = room.arena.taskNodes.find(n => n.id === task?.nodeIds[task.stepIndex]);
  if (!node || Math.hypot(node.x - bot.x, node.y - bot.y) > POWER_CONSTANTS.TASK_INTERACT_RADIUS - 16) return false;
  brain.goal = { kind: 'task', nodeId: node.id };
  brain.pauseSec = 0;
  return true;
}

function followCuffPartner(
  room: ManagedRoom,
  bot: ServerPlayer,
  leader: ServerPlayer,
  allWalls: readonly WallSegment[],
  dtSec: number
): void {
  const brain = bot.brain;
  if (!brain) return;
  if (brain.goal?.kind !== 'report') brain.goal = null;
  bot.repairActive = false;
  bot.moveX = 0;
  bot.moveY = 0;
  brain.stuckSec = 0;
  brain.travelSec = 0;
  brain.repathSec -= dtSec;
  const gap = Math.hypot(leader.x - bot.x, leader.y - bot.y);
  if (gap <= 70) {
    brain.route = [];
    return;
  }
  if (brain.route.length === 0 || brain.repathSec <= 0) {
    brain.repathSec = 0.4;
    brain.route = findRoute(room.arena, allWalls, { x: bot.x, y: bot.y }, { x: leader.x, y: leader.y });
  }
  while (brain.route.length > 1 && Math.hypot(brain.route[0].x - bot.x, brain.route[0].y - bot.y) < 14) {
    brain.route.shift();
  }
  const next = brain.route[0] ?? leader;
  const d = Math.hypot(next.x - bot.x, next.y - bot.y);
  if (d <= 2) return;
  // Flat out when falling behind, so it never holds back someone who is running
  const pace = gap > 85 ? 1 : 0.9;
  bot.moveX = ((next.x - bot.x) / d) * pace;
  bot.moveY = ((next.y - bot.y) / d) * pace;
  bot.aimAngle = Math.atan2(next.y - bot.y, next.x - bot.x);
}

function runBotRoleThink(
  room: ManagedRoom,
  bot: ServerPlayer,
  allWalls: readonly WallSegment[],
  deps: BotTickDeps
): void {
  const brain = bot.brain;
  if (!brain) return;

  // Record room-visit alibis, LOS player sightings, and visual/repair vouches
  recordBotObservations(room, bot, allWalls);
  thinkAboutEvidence(room, bot, allWalls);

  // Small talk with whoever is close by
  if (thinkChance(room, 0.012)) {
    const company = [...room.players.values()].some(
      p => p.id !== bot.id && p.alive && !p.inShaftId && Math.hypot(p.x - bot.x, p.y - bot.y) <= 220
    );
    if (company) playEmote(room, bot, FRIENDLY_EMOTES[cryptoRandomInt(FRIENDLY_EMOTES.length)]);
  }

  // Body sight check for living non-antagonist bots
  if (
    bot.faction !== 'antagonist' &&
    canReportNow(room) &&
    brain.reportDelaySec === null &&
    brain.goal?.kind !== 'report' &&
    room.bodies.length > 0
  ) {
    for (const b of room.bodies) {
      const d = Math.hypot(b.x - bot.x, b.y - bot.y);
      if (d <= MEETING_CONSTANTS.BOT_REPORT_SIGHT && hasLineOfSight(bot.x, bot.y, b.x, b.y, allWalls)) {
        brain.reportDelaySec = skillOf(room).reportDelayMinSec + Math.random() * skillOf(room).reportDelayRandSec;
        playEmote(room, bot, 'scared');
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
        if (res.ok && bot.lastAudit) {
          if (bot.lastAudit.flagged) {
            brain.memory.push({
              suspectId: bot.lastAudit.targetId,
              kind: 'audit',
              atSec: room.elapsedSec
            });
            if (brain.memory.length > skillOf(room).memorySize) brain.memory.shift();
          } else if (!brain.vouchedClearIds.includes(bot.lastAudit.targetId)) {
            brain.vouchedClearIds.push(bot.lastAudit.targetId);
          }
          bot.lastAudit = null;
        }
      }
      break;

    case 'security_lead':
      if (bot.cctvPortableCooldownSec <= 0 && !room.powerOutage && thinkChance(room, 0.1)) {
        usePrimary(room, bot, deps.openPortableCctv);
      }
      break;

    case 'night_guard':
      if (bot.stunShotAvailable) {
        const suspectIds = new Set(
          brain.memory.filter(m => m.kind === 'takedown').map(m => m.suspectId)
        );
        let spotted: string | undefined;
        for (const id of suspectIds) {
          const p = room.players.get(id);
          if (
            p &&
            p.alive &&
            !p.inShaftId &&
            Math.hypot(p.x - bot.x, p.y - bot.y) <= POWER_CONSTANTS.STUN_RANGE &&
            hasLineOfSight(bot.x, bot.y, p.x, p.y, allWalls)
          ) {
            spotted = id;
            break;
          }
        }
        if (spotted) {
          useQ(room, bot, spotted);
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

  // Killers sometimes ring a lure near others to draw the Night Manager in, then walk away from it
  if (
    room.settings.nightManager &&
    room.night.manager.active &&
    lureCooldownFor(room, bot) === 0 &&
    thinkChance(room, 0.03)
  ) {
    const someoneNear = [...room.players.values()].some(
      p =>
        p.id !== bot.id &&
        p.alive &&
        !p.inShaftId &&
        !(bot.faction === 'antagonist' && p.faction === 'antagonist') &&
        Math.hypot(p.x - bot.x, p.y - bot.y) <= 420
    );
    if (someoneNear && lure(room, bot).ok && brain.goal?.kind !== 'hunt') {
      brain.goal = null;
      brain.route = [];
    }
  }

  // Antagonist sabotage chance
  if (
    ROLE_SPECS[bot.role].canSabotage &&
    room.sabotage.kind === null &&
    room.elapsedSec >= SABOTAGE_CONSTANTS.START_DELAY_SEC &&
    room.sabotageCooldownSec <= 0 &&
    thinkChance(room, 0.02)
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
): { suspect: ServerPlayer; kind: 'takedown' | 'audit' | 'shaft'; roomName?: string } | null {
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
      return { suspect: cand, kind, roomName: m.roomName };
    }
  }
  return null;
}

function pickPlausibleFakeRoom(room: ManagedRoom, excludeRoomId: string | null): string {
  const safeRooms = room.arena.rooms.filter(r => r.id !== excludeRoomId);
  const pool = safeRooms.length > 0 ? safeRooms : room.arena.rooms;
  if (pool.length === 0) return 'the main hall';
  return pool[cryptoRandomInt(pool.length)].name;
}

function findRecentSightingNearBody(room: ManagedRoom, bot: ServerPlayer): { player: ServerPlayer; roomName: string } | null {
  const brain = bot.brain;
  const m = room.meeting;
  if (!brain || !m || !m.reportedBodyRoomId) return null;
  const isAntag = bot.faction === 'antagonist';

  for (let i = brain.sightings.length - 1; i >= 0; i--) {
    const s = brain.sightings[i];
    if (room.elapsedSec - s.atSec > skillOf(room).recallSec) break;
    if (s.roomId !== m.reportedBodyRoomId) continue;
    if (brain.vouchedClearIds.includes(s.playerId)) continue;
    const cand = room.players.get(s.playerId);
    if (!cand || !cand.alive || cand.id === bot.id) continue;
    if (isAntag && cand.faction === 'antagonist') continue;
    return { player: cand, roomName: s.roomName };
  }
  return null;
}

function findRecentSafeBuddy(room: ManagedRoom, bot: ServerPlayer): { player: ServerPlayer; roomName: string } | null {
  const brain = bot.brain;
  const m = room.meeting;
  if (!brain) return null;

  for (let i = brain.sightings.length - 1; i >= 0; i--) {
    const s = brain.sightings[i];
    if (room.elapsedSec - s.atSec > skillOf(room).recallSec) break;
    if (m?.reportedBodyRoomId && s.roomId === m.reportedBodyRoomId) continue;
    const cand = room.players.get(s.playerId);
    if (!cand || !cand.alive || cand.id === bot.id) continue;
    return { player: cand, roomName: s.roomName };
  }
  return null;
}

/** Says nothing about what really happened: it only uses what this bot saw, or a guess. */
function composeManagerTheory(room: ManagedRoom, bot: ServerPlayer): string | null {
  const m = room.meeting;
  if (!m || m.kind !== 'report' || !room.settings.nightManager) return null;
  const seen = managerSightingOf(room, bot, skillOf(room).recallSec * 2);
  if (!chance(seen ? 0.6 : 0.18)) return null;
  const victim = m.reportedVictimName ?? 'them';
  if (seen) {
    return `The Night Manager was ${seen.roomName ? `in ${seen.roomName}` : 'close by'} not long ago. It could have got ${victim}.`;
  }
  const guesses = [
    `Nobody saw a killer. It could have been the Night Manager.`,
    `Are we sure a person did this? The Night Manager may have caught ${victim}.`
  ];
  return guesses[cryptoRandomInt(guesses.length)];
}

function composeBotChat(room: ManagedRoom, bot: ServerPlayer): string {
  const m = room.meeting;
  const brain = bot.brain;
  if (!m || !brain) return 'Anyone have info?';

  const bodyRoom = m.reportedBodyRoomName;
  const victim = m.reportedVictimName;
  const isCaller = m.callerId === bot.id;
  const isAntag = bot.faction === 'antagonist';
  const isKiller = isAntag || bot.role === 'rogue_agent';
  const topHard = pickTopMemorySuspect(room, bot);

  // 1. Caller speaks first: exact body room callout + any suspect seen fleeing!
  if (isCaller) {
    if (m.kind === 'report') {
      const loc = bodyRoom ? `in ${bodyRoom}` : 'near the corridor';
      if (topHard) {
        m.claims.push({
          speakerId: bot.id,
          kind: 'accuse',
          targetId: topHard.suspect.id,
          roomName: topHard.roomName ?? bodyRoom ?? undefined,
          hardProof: true
        });
        const verb =
          topHard.kind === 'takedown'
            ? 'strike them'
            : topHard.kind === 'shaft'
              ? 'use a shaft right there'
              : 'audit FLAGGED';
        return `Found ${victim ?? 'a body'} ${loc} — and I saw ${topHard.suspect.name} ${verb}!`;
      }
      const nearBody = !isKiller ? findRecentSightingNearBody(room, bot) : null;
      if (nearBody) {
        m.claims.push({
          speakerId: bot.id,
          kind: 'accuse',
          targetId: nearBody.player.id,
          roomName: nearBody.roomName,
          hardProof: false
        });
        return `Found ${victim ?? 'a body'} ${loc}! Saw ${nearBody.player.name} leaving ${nearBody.roomName}.`;
      }
      return `Found ${victim ?? 'a body'} ${loc}! Where was everyone?`;
    }

    // Emergency bell caller explains why they rang the bell
    if (topHard) {
      m.claims.push({
        speakerId: bot.id,
        kind: 'accuse',
        targetId: topHard.suspect.id,
        roomName: topHard.roomName,
        hardProof: true
      });
      if (topHard.kind === 'audit') {
        return `Emergency! My Detective Audit flagged ${topHard.suspect.name}!`;
      }
      return `Emergency! I saw ${topHard.suspect.name} ${topHard.kind === 'shaft' ? 'vent' : 'attack someone'}!`;
    }
    return 'Called a meeting to check alibis — where was everyone?';
  }

  // 2. Hard witness / Detective FLAGGED accusation (highest priority)
  if (topHard) {
    m.claims.push({
      speakerId: bot.id,
      kind: 'accuse',
      targetId: topHard.suspect.id,
      roomName: topHard.roomName,
      hardProof: true
    });
    if (topHard.kind === 'takedown') {
      return `I literally saw ${topHard.suspect.name} take someone down${topHard.roomName ? ` in ${topHard.roomName}` : ''}! Vote ${topHard.suspect.name}!`;
    }
    if (topHard.kind === 'audit') {
      return `Detective Audit on ${topHard.suspect.name} came back FLAGGED!`;
    }
    return `Caught ${topHard.suspect.name} using a service shaft${topHard.roomName ? ` in ${topHard.roomName}` : ''}!`;
  }

  // 3. Corroboration: defend someone accused in chat if we vouched or saw them away from the body!
  // Cap at 2 vouches per target so chat stays varied and other bots share their own alibis.
  if (!isKiller) {
    const activeAccusation = [...m.claims].reverse().find(c => c.kind === 'accuse' && c.targetId);
    if (activeAccusation && activeAccusation.targetId && activeAccusation.targetId !== bot.id) {
      const targetId = activeAccusation.targetId;
      const existingVouches = m.claims.filter(c => c.kind === 'vouch' && c.targetId === targetId).length;
      const target = room.players.get(targetId);
      if (target && target.alive && existingVouches < 2) {
        if (brain.vouchedClearIds.includes(targetId)) {
          m.claims.push({ speakerId: bot.id, kind: 'vouch', targetId });
          return existingVouches === 0
            ? `Hold on — ${target.name} is safe! I verified them earlier.`
            : `Agreed, ${target.name} is clean — I can vouch too.`;
        }
        const safeSight = [...brain.sightings]
          .reverse()
          .find(
            s =>
              s.playerId === targetId &&
              room.elapsedSec - s.atSec <= skillOf(room).recallSec - 2 &&
              (!m.reportedBodyRoomId || s.roomId !== m.reportedBodyRoomId)
          );
        if (safeSight) {
          m.claims.push({ speakerId: bot.id, kind: 'vouch', targetId, roomName: safeSight.roomName });
          const lines = [
            `Wait, I was just with ${target.name} in ${safeSight.roomName} — couldn't be them.`,
            `I can vouch for ${target.name}, we crossed paths in ${safeSight.roomName}.`,
            `${target.name} seems clear — I saw them in ${safeSight.roomName}.`
          ];
          return lines[cryptoRandomInt(lines.length)];
        }
      }
    }
  }

  // 4. Scapegoat subtle baiting (try to draw suspicion without throwing blatantly)
  if (bot.role === 'scapegoat') {
    const fakeRoom = pickPlausibleFakeRoom(room, m.reportedBodyRoomId);
    return bodyRoom
      ? `Wait why is everyone asking? I was totally in ${fakeRoom}, nowhere near ${bodyRoom}...`
      : `Don't look at me, I was definitely just walking past ${fakeRoom}.`;
  }

  // 5. Antagonist / Rogue Agent bluffing & deflection
  if (isKiller) {
    const fakeRoom = pickPlausibleFakeRoom(room, m.reportedBodyRoomId);
    // Pile gently onto an existing non-ally accusation if present
    const acc = [...m.claims].reverse().find(c => {
      if (c.kind !== 'accuse' || !c.targetId) return false;
      const cand = room.players.get(c.targetId);
      if (!cand || !cand.alive || cand.id === bot.id) return false;
      return !(isAntag && cand.faction === 'antagonist');
    });
    if (acc && acc.targetId && chance(0.55)) {
      const cand = room.players.get(acc.targetId);
      if (cand) {
        m.claims.push({ speakerId: bot.id, kind: 'accuse', targetId: cand.id, hardProof: false });
        return `Yeah I was in ${fakeRoom} and didn't see ${cand.name} anywhere — seems sus.`;
      }
    }
    const bluffs = [
      `I was over in ${fakeRoom} doing tasks.`,
      `I was in ${fakeRoom} — anyone else near ${bodyRoom ?? 'there'}?`,
      `No solid proof yet, maybe skip? I was in ${fakeRoom}.`
    ];
    if (m.kind === 'report' && room.settings.nightManager) {
      bluffs.push(`Could have been the Night Manager. I was in ${fakeRoom}.`);
    }
    m.claims.push({ speakerId: bot.id, kind: 'alibi', roomName: fakeRoom });
    return bluffs[cryptoRandomInt(bluffs.length)];
  }

  // 6. Protagonist soft sighting near the body's room
  const nearBody = findRecentSightingNearBody(room, bot);
  if (nearBody) {
    m.claims.push({
      speakerId: bot.id,
      kind: 'accuse',
      targetId: nearBody.player.id,
      roomName: nearBody.roomName,
      hardProof: false
    });
    return `I saw ${nearBody.player.name} hanging around ${nearBody.roomName} right before the report.`;
  }

  const theory = composeManagerTheory(room, bot);
  if (theory) return theory;

  // 7. Detective CLEAN vouch
  if (bot.role === 'detective' && brain.vouchedClearIds.length > 0) {
    const cleanId = brain.vouchedClearIds[brain.vouchedClearIds.length - 1];
    const cleanP = room.players.get(cleanId);
    if (cleanP && cleanP.alive) {
      m.claims.push({ speakerId: bot.id, kind: 'vouch', targetId: cleanP.id });
      return `My Detective Audit confirmed ${cleanP.name} is CLEAN.`;
    }
  }

  // 8. Genuine room-visit path alibi + buddy corroboration
  const buddy = findRecentSafeBuddy(room, bot);
  const lastVisit = brain.visitedRooms[brain.visitedRooms.length - 1];
  const prevVisit = brain.visitedRooms[brain.visitedRooms.length - 2];

  if (buddy) {
    m.claims.push({ speakerId: bot.id, kind: 'vouch', targetId: buddy.player.id, roomName: buddy.roomName });
    return `I was in ${buddy.roomName} with ${buddy.player.name} — they can vouch for me.`;
  }

  if (prevVisit && lastVisit && prevVisit.roomId !== lastVisit.roomId) {
    m.claims.push({ speakerId: bot.id, kind: 'alibi', roomName: lastVisit.roomName });
    return `I walked from ${prevVisit.roomName} to ${lastVisit.roomName} doing tasks.`;
  }

  if (lastVisit) {
    m.claims.push({ speakerId: bot.id, kind: 'alibi', roomName: lastVisit.roomName });
    return `I was in ${lastVisit.roomName} working on tasks.`;
  }

  return bodyRoom ? `Anyone else near ${bodyRoom}? No leads from me.` : 'No leads yet — skipping unless someone has proof.';
}

function composeBotDefense(room: ManagedRoom, bot: ServerPlayer, accuserName: string): string {
  const m = room.meeting;
  const brain = bot.brain;
  if (!m || !brain) return 'That was not me!';

  const isKiller = bot.faction === 'antagonist' || bot.role === 'rogue_agent';
  if (isKiller) {
    const fakeRoom = pickPlausibleFakeRoom(room, m.reportedBodyRoomId);
    return `No way! I was in ${fakeRoom} — ${accuserName} is trying to frame me!`;
  }

  const buddy = findRecentSafeBuddy(room, bot);
  if (buddy) {
    return `Not me! Ask ${buddy.player.name}, they just saw me in ${buddy.roomName}!`;
  }
  const lastVisit = brain.visitedRooms[brain.visitedRooms.length - 1];
  if (lastVisit) {
    return `Not me! I was doing tasks in ${lastVisit.roomName} the whole time.`;
  }
  return `Why me, ${accuserName}? Check my tasks, I'm clean!`;
}

function decideBotVote(room: ManagedRoom, bot: ServerPlayer): string {
  const m = room.meeting;
  const brain = bot.brain;
  if (!m || !brain) return 'skip';

  const isAntag = bot.faction === 'antagonist';
  const isKiller = isAntag || bot.role === 'rogue_agent';

  const skill = skillOf(room);
  if (skill.wildVoteChance > 0 && chance(skill.wildVoteChance)) {
    const guesses = [...room.players.values()].filter(
      p => p.alive && p.id !== bot.id && !(isAntag && p.faction === 'antagonist')
    );
    if (guesses.length > 0 && chance(0.5)) return guesses[cryptoRandomInt(guesses.length)].id;
    return 'skip';
  }

  // Hard personal witness always wins first
  const topHard = pickTopMemorySuspect(room, bot);
  if (topHard) return topHard.suspect.id;

  // Multi-signal suspicion scoring across all living candidates
  const scores = new Map<string, number>();
  for (const cand of room.players.values()) {
    if (!cand.alive || cand.id === bot.id) continue;
    scores.set(cand.id, 0);
  }

  // Signal 1: Personal vouches protect innocents
  for (const clearId of brain.vouchedClearIds) {
    if (scores.has(clearId)) {
      scores.set(clearId, (scores.get(clearId) ?? 0) - 4.0);
    }
  }

  // Signal 2: Personal sighting near body room
  if (!isKiller) {
    const nearBody = findRecentSightingNearBody(room, bot);
    if (nearBody && scores.has(nearBody.player.id)) {
      scores.set(nearBody.player.id, (scores.get(nearBody.player.id) ?? 0) + 2.2);
    }
  }

  // Signal 3: Structured claims made in this meeting (hard accusations, soft leads, vouches)
  const caught = new Set(
    skill.distrustsAccused ? m.claims.filter(c => c.kind === 'accuse' && c.hardProof).map(c => c.targetId) : []
  );
  for (const claim of m.claims) {
    if (caught.has(claim.speakerId)) continue;
    if (!claim.targetId || !scores.has(claim.targetId)) continue;
    if (claim.speakerId === bot.id) continue;
    const cur = scores.get(claim.targetId) ?? 0;
    if (claim.kind === 'accuse') {
      scores.set(claim.targetId, cur + (claim.hardProof ? 3.5 : 1.6));
    } else if (claim.kind === 'vouch') {
      scores.set(claim.targetId, cur - 1.8);
    }
  }

  // Evidence on the table counts, but never enough on its own: it may be forged
  for (const [id, weight] of evidenceSuspicion(room, bot, caught)) {
    if (scores.has(id)) scores.set(id, (scores.get(id) ?? 0) + weight);
  }

  // Signal 4: Existing live votes (bandwagon factor for killers, mild tie-breaker for crew)
  for (const targetId of m.votes.values()) {
    if (targetId === 'skip' || !scores.has(targetId)) continue;
    const cur = scores.get(targetId) ?? 0;
    scores.set(targetId, cur + (isKiller ? 1.5 : 0.45));
  }

  // Antagonists strongly protect fellow Antagonists unless overwhelmingly exposed
  if (isAntag) {
    for (const cand of room.players.values()) {
      if (cand.faction === 'antagonist' && scores.has(cand.id)) {
        const cur = scores.get(cand.id) ?? 0;
        if (cur < 6.0) {
          scores.set(cand.id, -10);
        }
      }
    }
  }

  let bestId: string | null = null;
  let bestScore = -Infinity;
  for (const [id, score] of scores.entries()) {
    if (score > bestScore) {
      bestScore = score;
      bestId = id;
    }
  }

  // Skip discipline: Protagonists only vote out when real suspicion >= 3.0; killers jump on >= 1.6
  const threshold = isKiller ? 1.6 : 3.0;
  if (bestId && bestScore >= threshold) {
    return bestId;
  }

  return 'skip';
}

/** Sure of it: eject. One credible witness: cuffs. Only a hunch: suspend. */
function decideBotPunishment(room: ManagedRoom, bot: ServerPlayer, targetId: string): PunishmentKind {
  const target = room.players.get(targetId);
  if (!room.meeting || !target) return 'eject';
  const isAntag = bot.faction === 'antagonist';
  if (isAntag && target.faction === 'antagonist') return 'suspend';
  if (isAntag || bot.role === 'rogue_agent') return 'eject';
  if (pickTopMemorySuspect(room, bot)?.suspect.id === targetId) return 'eject';
  const witnesses = new Set(
    room.meeting.claims
      .filter(c => c.kind === 'accuse' && c.hardProof && c.targetId === targetId && c.speakerId !== bot.id)
      .map(c => c.speakerId)
  );
  if (witnesses.size >= 2) return 'eject';
  return witnesses.size === 1 ? 'handcuff' : 'suspend';
}

export function tickMeetingBots(
  room: ManagedRoom,
  dtSec: number,
  deps: MeetingBotDeps
): void {
  const m = room.meeting;
  if (room.phase !== 'meeting' || !m) return;

  for (const bot of room.players.values()) {
    if (!bot.isBot || !bot.brain || !canSpeak(m, bot)) continue;
    const brain = bot.brain;
    botPresentEvidence(room, bot, dtSec);

    if (m.stage === 'discussion') {
      if (
        !brain.meetingChatDone &&
        brain.meetingChatAtSec !== null &&
        m.stageElapsedSec >= brain.meetingChatAtSec
      ) {
        brain.meetingChatDone = true;
        deps.sendChat(room, bot, room.offer ? composeOfferChat(room, bot) : composeBotChat(room, bot), true);
      } else if (
        brain.meetingChatDone &&
        !brain.meetingDefenseDone &&
        room.realSec - bot.lastChatAtSec >= MEETING_CONSTANTS.CHAT_RATE_SEC + 0.5
      ) {
        // If another player accused this bot in chat, fire back with a defense alibi!
        const accusationAgainstMe = [...m.claims]
          .reverse()
          .find(c => c.kind === 'accuse' && c.targetId === bot.id && c.speakerId !== bot.id);
        if (accusationAgainstMe) {
          const accuser = room.players.get(accusationAgainstMe.speakerId);
          brain.meetingDefenseDone = true;
          deps.sendChat(
            room,
            bot,
            (room.offer ? composeOfferDefense : composeBotDefense)(room, bot, accuser?.name ?? 'someone'),
            true
          );
        }
      }
    } else if (m.stage === 'voting') {
      if (
        !m.votes.has(bot.id) &&
        brain.meetingVoteAtSec !== null &&
        m.stageElapsedSec >= brain.meetingVoteAtSec
      ) {
        const targetId = room.offer ? decideOfferVote(room, bot) : decideBotVote(room, bot);
        deps.castVote(room, bot, targetId, decideBotPunishment(room, bot, targetId));
        if (m.stage !== 'voting') break;
      }
    }
  }
}
