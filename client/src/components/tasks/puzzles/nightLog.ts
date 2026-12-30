/** The wall clock and the log only cover the shift, 12:00 AM to 5:55 AM, counted in minutes. */
const LAST_MINUTE = 355;
const STEP = 5;
const MAX_ERROR_STEPS = 5;

export interface NightLogPuzzle {
  /** The time the player has to write down. */
  realMin: number;
  /** What the clock on the wall says. */
  shownMin: number;
  /** Above zero when the clock runs fast, below zero when it runs slow. Never zero. */
  errorMin: number;
}

/** Where the log's own dials start. The real time is always later than this. */
export const LOG_START_MIN = 0;

export function makeNightLog(rnd: () => number = Math.random): NightLogPuzzle {
  const size = (1 + Math.floor(rnd() * MAX_ERROR_STEPS)) * STEP;
  const errorMin = rnd() < 0.5 ? size : -size;
  const earliest = Math.max(STEP, -errorMin);
  const latest = Math.min(LAST_MINUTE, LAST_MINUTE - errorMin);
  const realMin = earliest + Math.floor(rnd() * ((latest - earliest) / STEP + 1)) * STEP;
  return { realMin, shownMin: realMin + errorMin, errorMin };
}

/** Turns one dial of the log. Hours stay inside the shift and minutes never carry into the hour. */
export function turnDial(min: number, dial: 'hour' | 'minute', dir: 1 | -1): number {
  const hour = Math.floor(min / 60);
  const minute = min % 60;
  if (dial === 'hour') return ((hour + dir + 6) % 6) * 60 + minute;
  return hour * 60 + ((minute + dir * STEP + 60) % 60);
}

export function hourText(min: number): string {
  return String(Math.floor(min / 60) || 12);
}

export function minuteText(min: number): string {
  return String(min % 60).padStart(2, '0');
}

/** Hand angles in degrees, clockwise from 12. */
export function handAngles(min: number): { hour: number; minute: number } {
  return { hour: min * 0.5, minute: (min % 60) * 6 };
}
