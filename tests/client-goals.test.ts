import { describe, expect, it } from 'vitest';
import type { SecretGoalView } from '@ns13/shared';
import { goalNews, goalPct, goalProgressText, visibleGoal } from '../client/src/components/goalMeta';

const goal = (patch: Partial<SecretGoalView> = {}): SecretGoalView => ({
  kind: 'stand_still',
  text: 'Stand still for 10 seconds.',
  progress: 0,
  target: 10,
  unit: 'sec',
  done: false,
  ...patch
});

describe('goalNews', () => {
  it('stays quiet for the first goal seen, even a finished one', () => {
    expect(goalNews(null, goal())).toBeNull();
    expect(goalNews(null, goal({ done: true }))).toBeNull();
    expect(goalNews(goal(), null)).toBeNull();
  });

  it('reports finishing once and ignores plain progress', () => {
    expect(goalNews(goal(), goal({ progress: 4 }))).toBeNull();
    expect(goalNews(goal({ progress: 9 }), goal({ done: true }))).toBe('done');
    expect(goalNews(goal({ done: true }), goal({ done: true }))).toBeNull();
  });

  it('reports a replaced goal', () => {
    expect(goalNews(goal(), goal({ text: 'Visit the archive.' }))).toBe('new');
  });
});

describe('goal display', () => {
  it('writes progress with its unit and never past the target', () => {
    expect(goalProgressText(goal({ progress: 3.9 }))).toBe('3/10s');
    expect(goalProgressText(goal({ progress: 5, target: 3, unit: 'times' }))).toBe('3/3');
    expect(goalProgressText(goal({ done: true }))).toBe('Done');
  });

  it('keeps the bar between 0 and 100', () => {
    expect(goalPct(goal({ progress: 5 }))).toBe(50);
    expect(goalPct(goal({ progress: 50 }))).toBe(100);
    expect(goalPct(goal({ target: 0 }))).toBe(0);
    expect(goalPct(goal({ done: true }))).toBe(100);
  });

  it('hides an unfinished goal from the dead', () => {
    expect(visibleGoal(goal(), false)).toBeNull();
    expect(visibleGoal(goal({ done: true }), false)).not.toBeNull();
    expect(visibleGoal(goal(), true)).not.toBeNull();
    expect(visibleGoal(undefined, true)).toBeNull();
  });
});
