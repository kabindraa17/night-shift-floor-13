/** Rules for the 12 AM → 6 AM Shift Clock. The server owns the time; everything here is pure. */

export const SHIFT_CLOCK_CONSTANTS = {
  HOURS: 6,
  /** Range the host can pick for one in-game hour. */
  MIN_HOUR_SEC: 20,
  MAX_HOUR_SEC: 90,
  LIGHTS_FAIL_HOUR: 2,
  /** In-game hours between one room going dark and the next. */
  LIGHTS_FAIL_INTERVAL_HOURS: 0.3,
  /** Share of rooms that can go dark outside The 13th Hour, so there is always somewhere to recharge. */
  LIGHTS_FAIL_MAX_SHARE: 0.6,
  /** The clock stops at the start of this hour until The 13th Hour is over. */
  THIRTEENTH_HOUR: 3,
  THIRTEENTH_HOUR_SEC: 60,
  DOOR_SLAM_INTERVAL_SEC: 12,
  DOOR_SLAM_SEC: 5,
  /** Staff Task Bar percentage needed for the crew to win at 6 AM. */
  QUOTA_PCT: 75,
  BATTERY_DRAIN_SEC: 40,
  BATTERY_RECHARGE_SEC: 12,
  BATTERY_MIN_BEAM: 0.45,
  DARK_ROOM_BEAM: 0.7
} as const;

export interface ShiftHourSpec {
  label: string;
  headline: string;
  /** Speed at which takedown cooldowns recharge (1 = host setting). */
  takedownRate: number;
}

export const SHIFT_HOURS: readonly ShiftHourSpec[] = [
  { label: '12 AM', headline: 'Shift starts. Takedowns recharge slowly.', takedownRate: 0.8 },
  { label: '1 AM', headline: 'The building settles in for the night.', takedownRate: 1 },
  { label: '2 AM', headline: 'Lights are failing. Batteries drain in dark rooms.', takedownRate: 1 },
  { label: '3 AM', headline: 'Meetings are back. Some lights are not.', takedownRate: 1 },
  { label: '4 AM', headline: 'Everyone is tired. Takedowns recharge faster.', takedownRate: 1.15 },
  { label: '5 AM', headline: 'Last hour. Hit the task quota before 6 AM.', takedownRate: 1.3 }
];

export interface ShiftClockView {
  /** 0 = 12 AM … 5 = 5 AM, 6 = 6 AM. */
  hour: number;
  minute: number;
  running: boolean;
  /** Seconds left in The 13th Hour, or 0 when it is not active. */
  thirteenthHourSec: number;
  darkRoomIds: string[];
  sealedRoomId: string | null;
}

export function shiftHourAt(clockSec: number, hourSec: number): number {
  return Math.min(SHIFT_CLOCK_CONSTANTS.HOURS, Math.floor(clockSec / hourSec + 1e-6));
}

/** Number of rooms whose lights have failed, ignoring The 13th Hour (which darkens everything). */
export function failedRoomCount(clockSec: number, hourSec: number, roomCount: number): number {
  const intoHours = clockSec / hourSec - SHIFT_CLOCK_CONSTANTS.LIGHTS_FAIL_HOUR;
  if (intoHours < -1e-6) return 0;
  const max = Math.floor(roomCount * SHIFT_CLOCK_CONSTANTS.LIGHTS_FAIL_MAX_SHARE);
  return Math.min(max, 1 + Math.floor(intoHours / SHIFT_CLOCK_CONSTANTS.LIGHTS_FAIL_INTERVAL_HOURS));
}

/** Multiplier for a player's vision radius from the room lights and their battery (0–100). */
export function beamScale(inDarkRoom: boolean, batteryPct: number): number {
  const min = SHIFT_CLOCK_CONSTANTS.BATTERY_MIN_BEAM;
  // The beam holds steady until half charge, then fades.
  const charge = Math.min(1, Math.max(0, batteryPct) / 50);
  return (min + (1 - min) * charge) * (inDarkRoom ? SHIFT_CLOCK_CONSTANTS.DARK_ROOM_BEAM : 1);
}

export function formatShiftTime(hour: number, minute: number): string {
  return `${hour === 0 ? 12 : hour}:${String(minute).padStart(2, '0')} AM`;
}
