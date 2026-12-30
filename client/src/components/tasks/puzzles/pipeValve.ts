export const PIPE_COUNT = 4;

/** How far the wheel has to turn before the pipe is quiet. */
export const SHUT_DEG = 450;
/** Turning speed while the button is held. Held without a break, it bangs before the valve is shut. */
export const HOLD_DEG_PER_SEC = 150;

const NOISE_PER_DEG = 0.7;
const SETTLE_PER_SEC = 60;
const BANG_AT = 100;
const BANG_SLIP_DEG = 90;

export interface Valve {
  /** Degrees turned towards shut, up to SHUT_DEG. */
  turned: number;
  /** 0 is silent. At 100 the pipe bangs. */
  noise: number;
}

export const OPEN_VALVE: Valve = { turned: 0, noise: 0 };

/** Turning makes noise. A bang knocks the wheel back a little, never all the way. */
export function turnValve(v: Valve, deg: number): { valve: Valve; banged: boolean } {
  if (deg <= 0) return { valve: v, banged: false };
  const noise = v.noise + deg * NOISE_PER_DEG;
  if (noise >= BANG_AT) {
    return { valve: { turned: Math.max(0, v.turned - BANG_SLIP_DEG), noise: 0 }, banged: true };
  }
  return { valve: { turned: Math.min(SHUT_DEG, v.turned + deg), noise }, banged: false };
}

/** The pipe calms down with time, whether or not the wheel is moving. */
export function settleValve(v: Valve, dtMs: number): Valve {
  return v.noise === 0 ? v : { ...v, noise: Math.max(0, v.noise - (SETTLE_PER_SEC * dtMs) / 1000) };
}

/** Shortest turn between two pointer angles, in degrees. Clockwise is above zero. */
export function turnBetween(fromDeg: number, toDeg: number): number {
  return ((((toDeg - fromDeg + 180) % 360) + 360) % 360) - 180;
}

export function pickRattlingPipe(rnd: () => number = Math.random): number {
  return Math.floor(rnd() * PIPE_COUNT);
}
