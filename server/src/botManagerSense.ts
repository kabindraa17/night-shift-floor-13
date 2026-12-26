import { hasLineOfSight, type Vec2, type WallSegment } from '@ns13/shared';
import { findRoute } from './botNav.js';
import { roomNameAt } from './MatchLog.js';
import { chance } from './rng.js';
import type { ManagedRoom, ServerPlayer } from './serverTypes.js';
import { cancelTask } from './TaskEngine.js';

const SIGHT = 420;
const HIDE_RANGE = 280;
const PANIC_RANGE = 85;
/** Standing still forever would stall the match, so a hidden bot creeps on after this long. */
const MAX_HIDE_SEC = 8;
/** Stays careful for this long after losing sight of it. */
const WARY_SEC = 2;

function calmDown(room: ManagedRoom, bot: ServerPlayer): void {
  bot.sneaking = false;
  bot.lightOff = false;
  room.night.manager.waryBots.delete(bot.id);
}

function pickFleeSpot(room: ManagedRoom, bot: ServerPlayer): Vec2 {
  const m = room.night.manager;
  let best: Vec2 = bot;
  let bestScore = -Infinity;
  for (const wp of room.arena.botWaypoints) {
    const fromBot = Math.hypot(wp.x - bot.x, wp.y - bot.y);
    if (fromBot < 120 || fromBot > 900) continue;
    const towards = (wp.x - bot.x) * (m.x - bot.x) + (wp.y - bot.y) * (m.y - bot.y) > 0;
    const score = Math.hypot(wp.x - m.x, wp.y - m.y) - fromBot * 0.4 - (towards ? 600 : 0);
    if (score > bestScore) {
      bestScore = score;
      best = wp;
    }
  }
  return best;
}

/**
 * How a bot treats the Night Manager, using only what it can see. Returns true when it has taken over
 * the bot's movement for this tick.
 */
export function reactToManager(
  room: ManagedRoom,
  bot: ServerPlayer,
  walls: readonly WallSegment[],
  noticeChance: number,
  dtSec: number
): boolean {
  const brain = bot.brain;
  const m = room.night.manager;
  if (!brain || !room.settings.nightManager) return false;
  let w = m.waryBots.get(bot.id);
  if (!m.active) {
    if (w) calmDown(room, bot);
    return false;
  }

  const dist = Math.hypot(m.x - bot.x, m.y - bot.y);
  const now = room.elapsedSec;
  let seen = dist <= SIGHT && hasLineOfSight(bot.x, bot.y, m.x, m.y, walls);
  if (seen && !w) {
    w = { untilSec: 0, hidingSec: 0, fleeRoute: [], repathAtSec: 0, nextNoticeSec: 0 };
    m.waryBots.set(bot.id, w);
  }
  if (!w) return false;
  if (seen && now >= w.untilSec) {
    // Not on guard yet: a careless bot may overlook it for a moment.
    if (now < w.nextNoticeSec) seen = false;
    else if (!chance(noticeChance)) {
      w.nextNoticeSec = now + 0.5;
      seen = false;
    }
  }
  if (seen) {
    w.untilSec = now + WARY_SEC;
    m.botSightings.set(bot.id, { atSec: now, roomName: roomNameAt(room, m.x, m.y) });
  }
  if (now >= w.untilSec) {
    if (bot.lightOff || bot.sneaking) calmDown(room, bot);
    return false;
  }

  bot.lightOff = true;
  const hunted = seen && ((m.mode === 'hunt' && m.target?.preyId === bot.id) || dist <= PANIC_RANGE);
  if (hunted || w.fleeRoute.length > 0) {
    bot.sneaking = !seen;
    w.hidingSec = 0;
    if (bot.activeTask) cancelTask(bot);
    bot.repairActive = false;
    if (hunted && now >= w.repathAtSec) {
      w.repathAtSec = now + 1.2;
      w.fleeRoute = findRoute(room.arena, walls, { x: bot.x, y: bot.y }, pickFleeSpot(room, bot));
    }
    while (w.fleeRoute.length > 0 && Math.hypot(w.fleeRoute[0].x - bot.x, w.fleeRoute[0].y - bot.y) < 16) {
      w.fleeRoute.shift();
    }
    const next = w.fleeRoute[0];
    if (next) {
      const d = Math.hypot(next.x - bot.x, next.y - bot.y) || 1;
      bot.moveX = (next.x - bot.x) / d;
      bot.moveY = (next.y - bot.y) / d;
      bot.aimAngle = Math.atan2(bot.moveY, bot.moveX);
      brain.route = [];
      return true;
    }
  }

  bot.sneaking = true;
  // Working at a console is already quiet and still.
  if (bot.activeTask || bot.repairActive) return false;
  if (seen && dist <= HIDE_RANGE && w.hidingSec < MAX_HIDE_SEC) {
    w.hidingSec += dtSec;
    bot.moveX = 0;
    bot.moveY = 0;
    return true;
  }
  return false;
}

/** A bot's own recent sighting of the Night Manager, for meetings. */
export function managerSightingOf(
  room: ManagedRoom,
  bot: ServerPlayer,
  withinSec: number
): { roomName: string | null } | null {
  const s = room.night.manager.botSightings.get(bot.id);
  return s && room.elapsedSec - s.atSec <= withinSec ? s : null;
}
