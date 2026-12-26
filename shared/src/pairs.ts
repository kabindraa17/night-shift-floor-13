import { TASK_DEFS } from './tasks.js';
import type { TaskType } from './types.js';

/** Contracts for two-person jobs: one task on each list that is quick with help and slow alone. */

export const PAIR_RULES = {
  /** Seconds of work with a helper. */
  WORK_SEC: 5,
  /** Working alone is this fraction of the speed, so a job can always be finished without trusting anyone. */
  SOLO_RATE: 0.25
} as const;

/** Tasks with proof lights are left out: the light would clear the helper too. */
export function canBePairTask(type: TaskType): boolean {
  const def = TASK_DEFS[type];
  return def.steps === 1 && def.tier !== 'common' && def.visualProof === null;
}

/** The job this player is working on or helping with. */
export interface PairJobView {
  taskName: string;
  /** True for the player whose task it is. */
  mine: boolean;
  /** Who is working with them, as they look. Null while alone. */
  partnerName: string | null;
  /** 0 to 1. */
  progress: number;
  secondsLeft: number;
}

/** Someone in reach who could use a hand. */
export interface PairOfferView {
  ownerName: string;
  x: number;
  y: number;
}
