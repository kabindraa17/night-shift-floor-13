import { POWER_CONSTANTS, hasLineOfSight, roleCanTakedown } from '@ns13/shared';
import { BOT_SKILLS } from './botSkill.js';
import { helpNearest, helperOf, isHelping, openPairJob } from './PairEngine.js';
import { cuffPartner } from './PunishmentEngine.js';
import { chance } from './rng.js';
import type { ManagedRoom, ServerPlayer } from './serverTypes.js';

const NOTICE_RANGE = 380;
const HELP_CHANCE = 0.75;

/** The one job a bot would drop its errand for: in plain sight, unclaimed, and it said yes. */
function jobToJoin(room: ManagedRoom, bot: ServerPlayer): ServerPlayer | null {
  const { answers } = room.night.pairs;
  for (const owner of room.players.values()) {
    if (owner.id === bot.id || !owner.alive || !owner.activeTask) continue;
    if (Math.hypot(owner.x - bot.x, owner.y - bot.y) > NOTICE_RANGE) continue;
    if (!openPairJob(room, owner) || helperOf(room, owner.id)) continue;
    if (!hasLineOfSight(bot.x, bot.y, owner.x, owner.y, room.arena.walls)) continue;
    const taken = [...room.players.values()].some(
      p => p.id !== bot.id && p.alive && p.brain?.goal?.kind === 'help' && p.brain.goal.ownerId === owner.id
    );
    if (taken) continue;
    const job = `${owner.id}:${owner.activeTask.startedAtSec}`;
    let answer = answers.get(bot.id);
    if (answer?.job !== job) {
      answer = { job, yes: chance(HELP_CHANCE) };
      answers.set(bot.id, answer);
    }
    if (answer.yes) return owner;
  }
  return null;
}

/**
 * Runs every tick for a living bot. Returns true while the bot is busy holding someone's job.
 * Killers help too, as cover, but not once they are ready to strike.
 */
export function lendAHand(room: ManagedRoom, bot: ServerPlayer): boolean {
  const brain = bot.brain;
  if (!room.settings.pairJobs || !brain) return false;
  const urgent = room.sabotage.kind !== null || brain.reportDelaySec !== null || brain.goal?.kind === 'report';
  if (isHelping(room, bot)) {
    if (urgent) return false;
    bot.moveX = 0;
    bot.moveY = 0;
    brain.stuckSec = 0;
    return true;
  }

  const kind = brain.goal?.kind;
  if (kind === 'help') {
    const owner = brain.goal?.kind === 'help' ? room.players.get(brain.goal.ownerId) : undefined;
    const job = owner && openPairJob(room, owner);
    if (urgent || !owner || !job || !owner.alive || helperOf(room, owner.id)) {
      brain.goal = null;
      brain.route = [];
      return false;
    }
    if (Math.hypot(job.node.x - bot.x, job.node.y - bot.y) > POWER_CONSTANTS.TASK_INTERACT_RADIUS - 16) return false;
    if (!helpNearest(room, bot).ok) return false;
    brain.goal = null;
    brain.route = [];
    return true;
  }

  const idle = kind === undefined || kind === 'task' || kind === 'fake_task' || kind === 'wander';
  if (!idle || urgent || bot.activeTask || bot.watchingCctv || cuffPartner(room, bot.id)) return false;
  if (roleCanTakedown(bot.role) && bot.takedownCooldownSec <= BOT_SKILLS[room.settings.botDifficulty].huntLeadSec) {
    return false;
  }
  const owner = jobToJoin(room, bot);
  if (!owner) return false;
  brain.goal = { kind: 'help', ownerId: owner.id };
  brain.route = [];
  brain.pauseSec = 0;
  brain.travelSec = 0;
  return false;
}
