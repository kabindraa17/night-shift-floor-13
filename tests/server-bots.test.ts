import { describe, expect, it } from 'vitest';
import { getPlayableArena, type BotDifficulty, type TaskType } from '@ns13/shared';
import { BOT_SKILLS } from '../server/src/botSkill';
import { MAPS, setup } from './server-helpers';

const NEW_TASKS: TaskType[] = ['badge_pattern', 'stock_vending', 'tune_intercom'];

/** Runs one match that only bots play (the host stands still) and tracks how long any bot is pinned. */
function runMatch(mapId: (typeof MAPS)[number], botDifficulty: BotDifficulty) {
  const s = setup(
    { mapId, botDifficulty, votingSec: 30, discussionSec: 15 },
    mapId === 'floor13' || mapId === 'penthouse14' ? 10 : 7
  );
  s.rm.startMatch('host');
  const anchor = new Map<string, { x: number; y: number; at: number }>();
  let worst = { sec: 0, who: '' };
  let t = 0;
  while (s.debug().phase !== 'ended' && t < 1200) {
    s.tick(0.25);
    t += 0.25;
    const d = s.debug();
    if (d.phase !== 'playing') {
      anchor.clear();
      continue;
    }
    for (const p of d.players) {
      if (!p.isBot || !p.alive) continue;
      const a = anchor.get(p.id);
      if (!a || Math.hypot(p.x - a.x, p.y - a.y) > 30) {
        anchor.set(p.id, { x: p.x, y: p.y, at: t });
      } else if (t - a.at > worst.sec) {
        worst = { sec: t - a.at, who: `${p.name} (${p.role}) at ${Math.round(p.x)},${Math.round(p.y)}` };
      }
    }
  }
  return { d: s.debug(), worst };
}

describe.each(MAPS)('full bot match on %s', mapId => {
  it.each(['trainee', 'regular', 'veteran'] as const)('%s bots reach an outcome without getting stuck', skill => {
    for (let i = 0; i < 2; i++) {
      const { d, worst } = runMatch(mapId, skill);
      expect(d.phase).toBe('ended');
      expect(d.outcome?.timeline.at(-1)?.kind).toBe('match_end');
      expect(d.outcome?.playerStats).toHaveLength(d.players.length);
      // Legitimate waits (a lockdown, a long task, a repair) can add up to about 20s.
      expect(worst.sec, worst.who).toBeLessThan(30);
    }
  });

  it('has bots that can finish the three new tasks', () => {
    const s = setup({ mapId, gameMode: 'sandbox', shiftClock: false }, 5);
    s.rm.startMatch('host');
    const bots = s.debug().players.filter(p => p.isBot);
    s.rm.debugSetRoles(s.code, Object.fromEntries(bots.map(b => [b.id, 'employee'])));
    NEW_TASKS.forEach((task, i) => s.rm.debugGiveTask(s.code, bots[i].id, task));
    s.rm.handleSandboxCommand('host', { kind: 'toggle_bots_frozen' });
    s.tick(60);
    const after = s.debug().players;
    NEW_TASKS.forEach((task, i) => {
      const got = after.find(p => p.id === bots[i].id)?.tasks.find(t => t.taskType === task);
      expect(got, task).toMatchObject({ completed: true });
    });
    expect(getPlayableArena(mapId).id).toBe(mapId);
  });
});

it('keeps regular bots at the values the game shipped with', () => {
  expect(BOT_SKILLS.regular).toEqual({
    thinkSec: 0.5,
    reportDelayMinSec: 0.6,
    reportDelayRandSec: 0.8,
    noticeChance: 1,
    memorySize: 12,
    sightingSize: 16,
    recallSec: 18,
    wildVoteChance: 0,
    distrustsAccused: false,
    cautionScale: 1,
    huntLeadSec: 3,
    huntDistanceWeight: 0.25,
    taskExtraMinSec: 0.3,
    taskExtraRandSec: 0.9
  });
});
