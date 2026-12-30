export const BATH_NAMES = ['DEVELOP', 'STOP', 'FIX'] as const;

const READY_MIN_MS = 1500;
const READY_SPREAD_MS = 900;
/** Long enough to react to, even for someone who waits for the words to change. */
export const LIFT_WINDOW_MS = 1000;

export interface FilmBath {
  readyMs: number;
  ruinedMs: number;
}

/** Each bath needs its own time, so the rhythm of the last one is no help. */
export function makeBaths(rnd: () => number = Math.random): FilmBath[] {
  return BATH_NAMES.map(() => {
    const readyMs = Math.round(READY_MIN_MS + rnd() * READY_SPREAD_MS);
    return { readyMs, ruinedMs: readyMs + LIFT_WINDOW_MS };
  });
}

export function judgeLift(bath: FilmBath, ms: number): 'pale' | 'good' | 'dark' {
  return ms < bath.readyMs ? 'pale' : ms < bath.ruinedMs ? 'good' : 'dark';
}
