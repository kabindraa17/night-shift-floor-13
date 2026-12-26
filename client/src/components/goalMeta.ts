import type { SecretGoalView } from '@ns13/shared';

export type GoalNews = 'done' | 'new';

/** What changed between two views of the goal in one match. Null means nothing worth a toast. */
export function goalNews(prev: SecretGoalView | null, next: SecretGoalView | null): GoalNews | null {
  if (!prev || !next) return null;
  if (next.done) return prev.done && prev.text === next.text ? null : 'done';
  return prev.text === next.text ? null : 'new';
}

/** The dead can no longer work on a goal, so they only keep one they finished. */
export function visibleGoal(goal: SecretGoalView | null | undefined, alive: boolean): SecretGoalView | null {
  return goal && (alive || goal.done) ? goal : null;
}

export function goalPct({ progress, target, done }: SecretGoalView): number {
  if (done) return 100;
  return target > 0 ? Math.min(100, Math.max(0, (progress / target) * 100)) : 0;
}

export function goalProgressText({ progress, target, unit, done }: SecretGoalView): string {
  if (done) return 'Done';
  const shown = Math.min(target, Math.max(0, Math.floor(progress)));
  return unit === 'sec' ? `${shown}/${target}s` : `${shown}/${target}`;
}
