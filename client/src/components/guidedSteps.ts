import type { HostSettings, MeetingView, PlayerPrivateState, RoomPhase, Vec2 } from '@ns13/shared';

export type GuidedStep = 'move' | 'task' | 'pair' | 'report' | 'vote' | 'done';
export const GUIDED_STEPS: readonly GuidedStep[] = ['move', 'task', 'pair', 'report', 'vote', 'done'];

export const GUIDED_VOTE_TIP =
  'Say what you saw. When voting opens, vote someone out, or skip if you are not sure: they may be innocent.';

/** A quiet floor, so each rule can be met one at a time. */
export const GUIDED_SETTINGS: Partial<HostSettings> = {
  gameMode: 'sandbox',
  autoFillBots: true,
  mapId: 'basement_b2',
  tasksPerEmployee: 4,
  discussionSec: 15,
  votingSec: 45,
  shiftClock: false,
  nightManager: false,
  rearrange: false,
  evidence: false,
  altPunishments: false,
  secretGoals: false,
  radio: false,
  pairJobs: true
};

export interface GuidedFacts {
  walkedPx: number;
  phase: RoomPhase;
  priv: PlayerPrivateState | null;
  meeting: MeetingView | null;
}

const WALK_PX = 160;
const JUMP_PX = 90;

/** Distance walked between two positions. Being moved, such as from the lobby to the floor, is not walking. */
export function walkedBetween(from: Vec2 | null, to: Vec2 | null): number {
  if (!from || !to) return 0;
  const px = Math.hypot(to.x - from.x, to.y - from.y);
  return px <= JUMP_PX ? px : 0;
}

/** Whether the player has done what the step asks. */
export function stepDone(step: GuidedStep, { walkedPx, phase, priv, meeting }: GuidedFacts): boolean {
  switch (step) {
    case 'move':
      return walkedPx >= WALK_PX;
    case 'task':
      return priv?.tasks.some(t => !t.pair && (t.completed || t.stepIndex > 0)) ?? false;
    case 'pair':
      return priv ? !priv.tasks.some(t => t.pair && !t.completed) : false;
    case 'report':
      return phase === 'meeting';
    case 'vote':
      return phase !== 'meeting' || Boolean(meeting?.myVote) || meeting?.stage === 'reveal';
    case 'done':
      return false;
  }
}

/** The step after `step` once that is done, otherwise `step` itself. */
export function advance(step: GuidedStep, facts: GuidedFacts): GuidedStep {
  return stepDone(step, facts) ? GUIDED_STEPS[GUIDED_STEPS.indexOf(step) + 1] : step;
}
