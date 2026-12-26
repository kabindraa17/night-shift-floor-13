import { roleCanTakedown, type Vec2 } from '@ns13/shared';
import { BOT_SKILLS } from './botSkill.js';
import { goalZone, type GoalEntry } from './GoalEngine.js';
import { cryptoRandomInt } from './rng.js';
import type { ManagedRoom, ServerPlayer } from './serverTypes.js';

const SESSION_SEC = 12;
/** Caps the time a bot can take away from its tasks in one match. */
const MAX_SESSIONS = 5;
const FIRST_SESSION_SEC = 12;
const REST_MIN_SEC = 20;
const REST_RAND_SEC = 25;
const RETRY_SEC = 2;
const STAND_SEC = 4;

/** Where the bot should go next for its goal, judged only by what it has seen itself. */
function nextSpot(room: ManagedRoom, bot: ServerPlayer, entry: GoalEntry): Vec2 | null {
  const seen = entry.track?.seen;
  if (entry.targetId !== null) return seen?.get(entry.targetId)?.spots[0] ?? null;
  if (entry.view.kind === 'crowd') {
    const spots = [...(seen?.values() ?? [])].flatMap(s => s.spots);
    return spots.length > 1 ? spots[cryptoRandomInt(spots.length)] : null;
  }
  const zone = goalZone(room, entry);
  if (!zone) return null;
  const inZone = (p: Vec2) =>
    p.x >= zone.x && p.x <= zone.x + zone.width && p.y >= zone.y && p.y <= zone.y + zone.height;
  // Being in the room already is no progress toward another visit.
  if (entry.view.kind === 'visit_room' && inZone(bot)) return null;
  const points = room.arena.botWaypoints.filter(inZone);
  return points.length > 0 ? points[cryptoRandomInt(points.length)] : null;
}

/**
 * Runs every tick for a living bot. Between two errands it may spend a few seconds on its secret
 * goal; reports, repairs, hunts and the Night Manager all still take over.
 */
export function pursueSecretGoal(room: ManagedRoom, bot: ServerPlayer): void {
  const brain = bot.brain;
  if (!room.settings.secretGoals || !brain) return;
  const { goals, pursuits } = room.night.goals;
  const entry = goals.get(bot.id);
  if (!entry) return;
  const now = room.elapsedSec;

  let pursuit = pursuits.get(bot.id);
  if (!pursuit) {
    pursuit = { untilSec: 0, nextSec: now + FIRST_SESSION_SEC + cryptoRandomInt(REST_RAND_SEC), sessions: 0, dark: false };
    pursuits.set(bot.id, pursuit);
  }
  const hunting =
    roleCanTakedown(bot.role) && bot.takedownCooldownSec <= BOT_SKILLS[room.settings.botDifficulty].huntLeadSec;
  const active = now < pursuit.untilSec && !entry.view.done && !hunting;
  if (!active && pursuit.dark) {
    pursuit.dark = false;
    if (!room.night.manager.waryBots.has(bot.id)) bot.lightOff = false;
  }

  if (brain.goal || brain.pauseSec > 0 || bot.activeTask || brain.reportDelaySec !== null) return;
  if (!active) {
    if (entry.view.done || hunting || now < pursuit.nextSec || pursuit.sessions >= MAX_SESSIONS) return;
  }

  if (entry.view.kind === 'lights_out') {
    if (active) return;
    bot.lightOff = true;
    pursuit.dark = true;
  } else {
    const spot = nextSpot(room, bot, entry);
    if (!spot) {
      pursuit.untilSec = 0;
      pursuit.nextSec = Math.max(pursuit.nextSec, now + RETRY_SEC);
      return;
    }
    const zone = goalZone(room, entry);
    const there =
      zone !== null &&
      bot.x >= zone.x && bot.x <= zone.x + zone.width && bot.y >= zone.y && bot.y <= zone.y + zone.height;
    if (there && entry.view.kind === 'stand_still') {
      brain.pauseSec = STAND_SEC;
    } else {
      brain.goal = { kind: 'wander', x: spot.x, y: spot.y };
      brain.route = [];
      brain.travelSec = 0;
    }
  }
  if (!active) {
    pursuit.sessions += 1;
    pursuit.untilSec = now + SESSION_SEC;
    pursuit.nextSec = pursuit.untilSec + REST_MIN_SEC + cryptoRandomInt(REST_RAND_SEC);
  }
}
