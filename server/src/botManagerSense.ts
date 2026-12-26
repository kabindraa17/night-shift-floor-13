import { NIGHT_CONSTANTS, hasLineOfSight, type Vec2, type WallSegment } from '@ns13/shared';
import { findRoute } from './botNav.js';
import { roomNameAt } from './MatchLog.js';
import type { BotWariness } from './NightManagerEngine.js';
import { cuffLeaderFor, cuffPartner } from './PunishmentEngine.js';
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
/** Something noticed this recently, by either of a cuffed pair, still counts as now. */
const FRESH_SEC = 0.12;
/** The one in front eases off here, so the chain never goes tight. */
const CHAIN_SLACK = NIGHT_CONSTANTS.CUFF_LENGTH - 25;
/** Fleeing this little in a second means something is in the way. */
const STUCK_PX = 20;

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

const gap = (a: Vec2, b: Vec2): number => Math.hypot(b.x - a.x, b.y - a.y);

function steer(bot: ServerPlayer, to: Vec2, speed: number): void {
  const d = gap(bot, to);
  bot.moveX = d > 2 ? ((to.x - bot.x) / d) * speed : 0;
  bot.moveY = d > 2 ? ((to.y - bot.y) / d) * speed : 0;
  if (d > 2) bot.aimAngle = Math.atan2(bot.moveY, bot.moveX);
}

function startFleeing(
  room: ManagedRoom,
  bot: ServerPlayer,
  partner: ServerPlayer | null,
  walls: readonly WallSegment[],
  w: BotWariness
): void {
  const m = room.night.manager;
  const now = room.elapsedSec;
  const stuck = w.fleeRoute.length > 0 && now >= w.checkAtSec && gap(bot, w.checkFrom) < STUCK_PX;
  if (now >= w.checkAtSec || w.fleeRoute.length === 0) {
    w.checkAtSec = now + 1;
    w.checkFrom = { x: bot.x, y: bot.y };
  }
  // Of a cuffed pair, whoever is further from it goes first, so neither has to run past it.
  let lead = bot;
  if (partner && (w.fleeRoute.length === 0 || stuck)) {
    lead = stuck || gap(partner, m) > gap(bot, m) ? partner : bot;
    w.checkFrom = { x: lead.x, y: lead.y };
  }
  w.leadId = lead.id;
  w.repathAtSec = now + 1.2;
  w.fleeRoute = findRoute(room.arena, walls, { x: lead.x, y: lead.y }, pickFleeSpot(room, lead), stuck);
}

/** The other half of a fleeing pair keeps up, then runs alongside. */
function fleeBehind(room: ManagedRoom, bot: ServerPlayer, lead: ServerPlayer, walls: readonly WallSegment[], w: BotWariness): void {
  const next = w.fleeRoute[0];
  if (gap(bot, lead) <= 60 && next && hasLineOfSight(bot.x, bot.y, next.x, next.y, walls)) steer(bot, next, 1);
  else if (hasLineOfSight(bot.x, bot.y, lead.x, lead.y, walls)) steer(bot, lead, 1);
  else steer(bot, findRoute(room.arena, walls, { x: bot.x, y: bot.y }, lead).find(p => gap(bot, p) > 14) ?? lead, 1);
}

/**
 * How a bot treats the Night Manager, using only what it can see or was alerted to. Returns true when it
 * has taken over the bot's movement for this tick.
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

  const dist = gap(m, bot);
  const now = room.elapsedSec;
  const mate = cuffPartner(room, bot.id);
  const partner = mate?.brain && !mate.inShaftId ? mate : null;
  let seen = dist <= SIGHT && hasLineOfSight(bot.x, bot.y, m.x, m.y, walls);
  if (seen && !w) {
    w = {
      untilSec: 0, seenAtSec: -1, huntedAtSec: -1, hidingSec: 0, hidTickAtSec: -1, fleeRoute: [],
      leadId: bot.id, repathAtSec: 0, nextNoticeSec: 0, checkAtSec: 0, checkFrom: { x: bot.x, y: bot.y }
    };
    m.waryBots.set(bot.id, w);
  }
  if (!w) return false;
  if (seen && now >= w.untilSec && !m.warned.has(bot.id)) {
    // Not on guard yet: a careless bot may overlook it for a moment.
    if (now < w.nextNoticeSec) seen = false;
    else if (!chance(noticeChance)) {
      w.nextNoticeSec = now + 0.5;
      seen = false;
    }
  }
  if (seen) {
    w.untilSec = now + WARY_SEC;
    w.seenAtSec = now;
    if ((m.mode === 'hunt' && m.target?.preyId === bot.id) || dist <= PANIC_RANGE) w.huntedAtSec = now;
    m.botSightings.set(bot.id, { atSec: now, roomName: roomNameAt(room, m.x, m.y) });
    // Chained together, so both react as one.
    if (partner) m.waryBots.set(partner.id, w);
  }
  if (now >= w.untilSec) {
    w.fleeRoute = [];
    if (bot.lightOff || bot.sneaking) calmDown(room, bot);
    return false;
  }

  bot.lightOff = true;
  const leader = cuffLeaderFor(room, bot);
  if (leader && !leader.isBot) {
    // On a human's chain it can only go where they go, at their pace.
    bot.sneaking = leader.sneaking;
    return false;
  }

  const nearby = now - w.seenAtSec <= FRESH_SEC;
  const hunted = now - w.huntedAtSec <= FRESH_SEC;
  if (hunted || w.fleeRoute.length > 0) {
    bot.sneaking = !nearby;
    w.hidingSec = 0;
    if (bot.activeTask) cancelTask(bot);
    bot.repairActive = false;
    const ahead = partner && w.leadId === partner.id ? partner : null;
    if (hunted && now >= w.repathAtSec) startFleeing(room, ahead ?? bot, ahead ? bot : partner, walls, w);
    const lead = partner && w.leadId === partner.id ? partner : bot;
    while (w.fleeRoute.length > 0 && gap(w.fleeRoute[0], lead) < 16) w.fleeRoute.shift();
    if (w.fleeRoute.length > 0) {
      brain.route = [];
      if (lead !== bot) fleeBehind(room, bot, lead, walls, w);
      else steer(bot, w.fleeRoute[0], partner && gap(bot, partner) > CHAIN_SLACK ? 0.6 : 1);
      return true;
    }
  }

  bot.sneaking = true;
  // Working at a console is already quiet and still.
  if (bot.activeTask || bot.repairActive) return false;
  if (nearby && gap(m, bot) <= HIDE_RANGE + (partner ? NIGHT_CONSTANTS.CUFF_LENGTH : 0) && w.hidingSec < MAX_HIDE_SEC) {
    if (w.hidTickAtSec !== now) w.hidingSec += dtSec;
    w.hidTickAtSec = now;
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
