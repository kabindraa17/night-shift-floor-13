import {
  GHOST_CONSTANTS,
  NIGHT_CONSTANTS,
  ROLE_SPECS,
  SOCIAL_CONSTANTS,
  doorwayToKnock,
  nearestWhiteboard,
  type GhostWord,
  type MapProp
} from '@ns13/shared';
import { energyOf, handleGhostAction, waitOf } from './GhostEngine.js';
import { cryptoRandomInt } from './rng.js';
import { haunt } from './SocialEngine.js';
import type { ManagedRoom, ServerPlayer } from './serverTypes.js';

const ACT_CHANCE_PER_SEC = 0.05;
const WRITE_CHANCE_PER_SEC = 0.35;
const VISIT_BOARD_CHANCE_PER_SEC = 0.02;
/** Bots stay quiet for this long after any haunt, so they never crowd out human ghosts. */
const QUIET_SEC = 15;

/** Hints at the surroundings only. Bots never use a word to pass on what they know about a player. */
function wordFor(room: ManagedRoom, board: MapProp): GhostWord {
  const near = (p: { x: number; y: number }) => Math.hypot(p.x - board.x, p.y - board.y) <= 320;
  const options: GhostWord[] = ['RUN', 'HIDE', 'BEHIND', 'LISTEN'];
  if (room.powerOutage) options.push('DARK', 'DARK');
  if (room.arena.shafts.some(near)) options.push('VENT', 'VENT');
  if (room.arena.cctvCameras.some(near)) options.push('CAMERA', 'CAMERA');
  const living = [...room.players.values()].filter(p => p.alive).length;
  options.push(...(living <= 5 ? (['ALONE', 'TOGETHER'] as const) : (['TRUST', 'LIAR'] as const)));
  return options[cryptoRandomInt(options.length)];
}

export function tickBotHaunting(room: ManagedRoom, bot: ServerPlayer, dtSec: number): void {
  if (!room.settings.ghostHaunts || waitOf(room, bot) > 0) return;
  const lastAct = room.night.ghosts.recentActs.at(-1);
  if (lastAct !== undefined && room.realSec - lastAct < QUIET_SEC) return;

  const energy = energyOf(room, bot);
  const cost = NIGHT_CONSTANTS.GHOST_COST;
  const roll = (perSec: number) => Math.random() < perSec * dtSec;

  if (energy >= cost.write) {
    const board = nearestWhiteboard(room.arena, bot);
    if (board && !room.night.ghosts.words.has(board.prop.id)) {
      if (board.dist <= GHOST_CONSTANTS.WRITE_REACH) {
        if (roll(WRITE_CHANCE_PER_SEC)) {
          handleGhostAction(room, bot, { kind: 'ghost_write', word: wordFor(room, board.prop) });
          return;
        }
      } else if (bot.brain && !hasTasksLeft(bot) && roll(VISIT_BOARD_CHANCE_PER_SEC)) {
        const { x, y, width, height } = board.prop;
        bot.brain.goal = { kind: 'wander', x: x + width / 2, y: y + height / 2 };
      }
    }
  }

  if (!roll(ACT_CHANCE_PER_SEC)) return;
  const livingWithin = (at: { x: number; y: number }, radius: number) =>
    [...room.players.values()].some(p => p.alive && Math.hypot(p.x - at.x, p.y - at.y) <= radius);
  const door = doorwayToKnock(room.arena, bot);
  const canKnock =
    energy >= cost.knock && door !== null && livingWithin(door, GHOST_CONSTANTS.KNOCK_HEAR_RADIUS);
  const canFlicker =
    energy >= cost.flicker && bot.hauntCooldownSec <= 0 && livingWithin(bot, SOCIAL_CONSTANTS.HAUNT_RADIUS);
  if (canKnock && (!canFlicker || Math.random() < 0.5)) handleGhostAction(room, bot, { kind: 'ghost_knock' });
  else if (canFlicker) haunt(room, bot);
}

function hasTasksLeft(bot: ServerPlayer): boolean {
  return ROLE_SPECS[bot.role].countsTowardTaskBar && bot.tasks.some(t => !t.completed);
}
