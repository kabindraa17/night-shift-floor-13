import {
  OFFER_HOURS,
  SHIFT_CLOCK_CONSTANTS,
  SHIFT_HOURS,
  computeRoomDoorways,
  failedRoomCount,
  formatShiftTime,
  shiftHourAt,
  type ArenaBlueprint,
  type HostSettings,
  type ShiftClockView
} from '@ns13/shared';
import { logEvent } from './MatchLog.js';
import { adjustDarkRooms } from './OfferEngine.js';
import { cryptoRandomInt, shuffle } from './rng.js';
import { clearSabotage } from './SabotageEngine.js';
import { findRoomIdAt } from './SpawnResolver.js';
import type { ManagedRoom, ServerShiftClock } from './serverTypes.js';

export function createShiftClock(
  arena: ArenaBlueprint,
  settings: HostSettings
): ServerShiftClock | null {
  if (!settings.shiftClock) return null;
  return {
    sec: 0,
    hourSec: settings.shiftHourSec,
    // The sandbox clock waits at 12 AM until the tester jumps to an hour.
    running: settings.gameMode !== 'sandbox',
    failOrder: shuffle(arena.rooms.map(r => r.id)),
    thirteenthHourActive: false,
    thirteenthHourDone: false,
    thirteenthHourSec: 0,
    doorTimerSec: 0,
    sealedRoomId: null
  };
}

export function isThirteenthHour(room: ManagedRoom): boolean {
  return room.clock?.thirteenthHourActive ?? false;
}

export function takedownRechargeRate(room: ManagedRoom): number {
  if (!room.clock) return 1;
  return SHIFT_HOURS[shiftHourAt(room.clock.sec, room.clock.hourSec)]?.takedownRate ?? 1;
}

export function hasShiftEnded(room: ManagedRoom): boolean {
  const c = room.clock;
  return c !== null && shiftHourAt(c.sec, c.hourSec) >= SHIFT_CLOCK_CONSTANTS.HOURS;
}

function darkRoomIds(room: ManagedRoom, clock: ServerShiftClock): string[] {
  if (clock.thirteenthHourActive) return clock.failOrder;
  const failed = failedRoomCount(clock.sec, clock.hourSec, room.arena.rooms.length);
  return adjustDarkRooms(room, clock.failOrder.slice(0, failed));
}

function releaseDoors(room: ManagedRoom, clock: ServerShiftClock): void {
  if (clock.sealedRoomId === null) return;
  clock.sealedRoomId = null;
  room.lockdownWalls = [];
}

function endThirteenthHour(room: ManagedRoom, clock: ServerShiftClock): void {
  clock.thirteenthHourActive = false;
  clock.thirteenthHourDone = true;
  clock.thirteenthHourSec = 0;
  clock.sealedRoomId = null;
  clearSabotage(room);
}

function tickThirteenthHour(room: ManagedRoom, clock: ServerShiftClock, dtSec: number): void {
  if (!clock.thirteenthHourActive) {
    // The floor takes over: any player-made sabotage is dropped, including a Meltdown.
    clearSabotage(room);
    clock.thirteenthHourActive = true;
    clock.thirteenthHourSec = SHIFT_CLOCK_CONSTANTS.THIRTEENTH_HOUR_SEC;
    clock.doorTimerSec = 0;
    clock.sealedRoomId = null;
    logEvent(room, 'thirteenth_hour', 'The 13th Hour began.');
    room.outbox.notices.push({
      kind: 'error',
      message: `🕒 THE 13TH HOUR — no meetings for ${SHIFT_CLOCK_CONSTANTS.THIRTEENTH_HOUR_SEC}s. Stay together.`
    });
  }

  clock.thirteenthHourSec -= dtSec;
  if (clock.thirteenthHourSec <= 0) {
    endThirteenthHour(room, clock);
    announceHour(room, SHIFT_CLOCK_CONSTANTS.THIRTEENTH_HOUR);
    return;
  }

  // The outage flag gives the event its blackout, dead CCTV and heartbeat.
  room.powerOutage = true;

  clock.doorTimerSec += dtSec;
  if (clock.sealedRoomId !== null) {
    if (clock.doorTimerSec >= SHIFT_CLOCK_CONSTANTS.DOOR_SLAM_SEC) releaseDoors(room, clock);
  } else if (clock.doorTimerSec >= SHIFT_CLOCK_CONSTANTS.DOOR_SLAM_INTERVAL_SEC) {
    clock.doorTimerSec = 0;
    // Sealing a corridor only blocks a passage; the event is about being shut in a room.
    const sealable = room.arena.rooms.filter(r => r.kind !== 'corridor');
    const target = sealable[cryptoRandomInt(sealable.length)];
    clock.sealedRoomId = target.id;
    room.lockdownWalls = computeRoomDoorways(room.arena, target.id);
  }
}

function tickBatteries(room: ManagedRoom, clock: ServerShiftClock, dtSec: number): void {
  const dark = new Set(darkRoomIds(room, clock));
  for (const p of room.players.values()) {
    if (!p.alive) continue;
    const roomId = findRoomIdAt(room.arena, p.x, p.y);
    const inDark = clock.thirteenthHourActive || (roomId !== null && dark.has(roomId));
    const delta = inDark
      ? -100 / SHIFT_CLOCK_CONSTANTS.BATTERY_DRAIN_SEC
      : 100 / SHIFT_CLOCK_CONSTANTS.BATTERY_RECHARGE_SEC;
    p.batteryPct = Math.min(100, Math.max(0, p.batteryPct + delta * dtSec));
  }
}

/** Runs only in the `playing` phase, so meetings pause the night. */
export function tickShiftClock(room: ManagedRoom, dtSec: number): void {
  const clock = room.clock;
  if (!clock || !clock.running) return;

  const eventStartSec = SHIFT_CLOCK_CONSTANTS.THIRTEENTH_HOUR * clock.hourSec;
  if (!clock.thirteenthHourDone && clock.sec + dtSec >= eventStartSec) {
    // Time stands still at 3:00 AM until the event is over.
    clock.sec = eventStartSec;
    tickThirteenthHour(room, clock, dtSec);
  } else {
    const prevHour = shiftHourAt(clock.sec, clock.hourSec);
    clock.sec = Math.min(clock.sec + dtSec, clock.hourSec * SHIFT_CLOCK_CONSTANTS.HOURS);
    const hour = shiftHourAt(clock.sec, clock.hourSec);
    if (hour !== prevHour) announceHour(room, hour);
  }

  tickBatteries(room, clock, dtSec);
}

function announceHour(room: ManagedRoom, hour: number): void {
  const spec = SHIFT_HOURS[hour];
  if (!spec) return;
  room.outbox.notices.push({ kind: 'info', message: `🕒 ${spec.label} — ${room.offer ? OFFER_HOURS[hour] : spec.headline}` });
}

/** Sandbox only: move the clock to the start of an hour and let it run. */
export function jumpToHour(room: ManagedRoom, hour: number): boolean {
  const clock = room.clock;
  if (!clock || !Number.isInteger(hour) || hour < 0 || hour >= SHIFT_CLOCK_CONSTANTS.HOURS) {
    return false;
  }
  if (clock.thirteenthHourActive) endThirteenthHour(room, clock);
  clock.sec = hour * clock.hourSec;
  clock.running = true;
  clock.thirteenthHourDone = hour > SHIFT_CLOCK_CONSTANTS.THIRTEENTH_HOUR;
  if (hour !== SHIFT_CLOCK_CONSTANTS.THIRTEENTH_HOUR) announceHour(room, hour);
  return true;
}

export function shiftTimeLabel(room: ManagedRoom): string | null {
  const view = buildShiftClockView(room);
  return view ? formatShiftTime(view.hour, view.minute) : null;
}

export function buildShiftClockView(room: ManagedRoom): ShiftClockView | null {
  const clock = room.clock;
  if (!clock) return null;
  const hour = shiftHourAt(clock.sec, clock.hourSec);
  const into = Math.max(0, clock.sec - hour * clock.hourSec);
  return {
    hour,
    // Five-minute steps keep the client HUD from re-rendering every tick.
    minute: Math.min(55, Math.floor(((into / clock.hourSec) * 60) / 5) * 5),
    running: clock.running,
    thirteenthHourSec: Math.ceil(clock.thirteenthHourSec),
    darkRoomIds: darkRoomIds(room, clock),
    sealedRoomId: clock.sealedRoomId
  };
}
