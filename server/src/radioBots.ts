import { roleCanTakedown, type RadioPhrase } from '@ns13/shared';
import { helperOf, openPairJob } from './PairEngine.js';
import { cuffPartner } from './PunishmentEngine.js';
import { jamRadio, sendRadio } from './RadioEngine.js';
import { chance, cryptoRandomInt } from './rng.js';
import type { ManagedRoom, ServerPlayer } from './serverTypes.js';
import { findRoomIdAt } from './SpawnResolver.js';

/** Seconds between bot messages, for the whole room, so they never drown out people. */
const QUIET_MIN_SEC = 18;
const QUIET_RAND_SEC = 25;
const ANSWER_RANGE = 1300;
const MAX_TAKERS = 2;

function answerCall(room: ManagedRoom, bot: ServerPlayer): void {
  const { calls } = room.night.radio;
  const call = calls.get(bot.id);
  const brain = bot.brain;
  if (!call || !brain) return;
  calls.delete(bot.id);
  const kind = brain.goal?.kind;
  const idle = kind === undefined || kind === 'task' || kind === 'fake_task' || kind === 'wander';
  if (!idle || bot.activeTask || brain.reportDelaySec !== null || cuffPartner(room, bot.id)) return;
  if (room.elapsedSec > call.untilSec || call.takers >= MAX_TAKERS || !chance(0.6)) return;
  const zone = room.arena.rooms.find(r => r.id === call.roomId);
  const spots = zone
    ? room.arena.botWaypoints.filter(
        w => w.x >= zone.x && w.x <= zone.x + zone.width && w.y >= zone.y && w.y <= zone.y + zone.height
      )
    : [];
  if (spots.length === 0) return;
  const spot = spots[cryptoRandomInt(spots.length)];
  if (Math.hypot(spot.x - bot.x, spot.y - bot.y) > ANSWER_RANGE) return;
  call.takers += 1;
  brain.goal = { kind: 'wander', x: spot.x, y: spot.y };
  brain.route = [];
  brain.pauseSec = 0;
  brain.travelSec = 0;
}

/** Runs every tick for a living bot, busy or not. Mostly honest, except for killers. */
export function useRadio(room: ManagedRoom, bot: ServerPlayer): void {
  if (!room.settings.radio) return;
  answerCall(room, bot);

  const { radio } = room.night;
  const killer = roleCanTakedown(bot.role) && bot.faction !== 'protagonist';
  // A killer with a fresh body on the floor would rather nobody could talk about it.
  if (killer && room.bodies.some(b => b.killerId === bot.id && room.elapsedSec - b.atSec < 10) && chance(0.01)) {
    jamRadio(room, bot);
  }

  if (room.elapsedSec < radio.nextBotSec || !chance(0.02)) return;
  const here = findRoomIdAt(room.arena, bot.x, bot.y);
  if (!here) return;
  const stuckAlone = openPairJob(room, bot) !== null && !helperOf(room, bot.id);
  const phrase: RadioPhrase = stuckAlone ? 'help' : 'at';
  const { rooms } = room.arena;
  const roomId = killer && phrase === 'at' && chance(0.7) ? rooms[cryptoRandomInt(rooms.length)].id : here;
  if (sendRadio(room, bot, { kind: 'radio_send', phrase, roomId, toId: null, personId: null }).ok) {
    radio.nextBotSec = room.elapsedSec + QUIET_MIN_SEC + cryptoRandomInt(QUIET_RAND_SEC);
  }
}
