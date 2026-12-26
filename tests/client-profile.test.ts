import { describe, expect, it } from 'vitest';
import type { MatchOutcome, MatchPlayerStats, RoleId } from '@ns13/shared';
import { emptyProfile, matchKey, recordMatch, sanitizeProfile, type Profile } from '../client/src/profile/profile';

const ME = 'me';

function match(opts: {
  role?: RoleId;
  won?: boolean;
  alive?: boolean;
  stats?: Partial<MatchPlayerStats>;
  thirteenth?: boolean;
  durationSec?: number;
}): MatchOutcome {
  const { role = 'employee', won = false, alive = true, stats, thirteenth = false, durationSec = 100 } = opts;
  return {
    winner: 'protagonists',
    reason: '',
    winnerIds: won ? [ME] : ['other'],
    stats: { durationSec, taskBarPct: 0, meetingsHeld: 0, takedowns: 0, ejectedNames: [], endedAtLabel: null },
    roleReveal: [{ playerId: ME, name: 'Me', botId: 'elena', role, alive }],
    timeline: thirteenth
      ? [{ atSec: 1, clockLabel: null, kind: 'thirteenth_hour', actorId: null, targetId: null, roomName: null, text: '' }]
      : [],
    goals: [],
    playerStats: [
      {
        playerId: ME,
        tasksCompleted: 0,
        tasksAssigned: 6,
        takedowns: 0,
        bodiesReported: 0,
        votesCast: 0,
        correctVotes: 0,
        sabotagesFixed: 0,
        haunts: 0,
        distancePx: 0,
        diedAtSec: null,
        ...stats
      }
    ],
    awards: []
  };
}

function play(profile: Profile, outcome: MatchOutcome, key: string) {
  const res = recordMatch(profile, outcome, ME, key, 1);
  return { profile: res.profile, ids: res.unlocked.map(a => a.id) };
}

describe('recordMatch', () => {
  it('adds up wins, tasks and takedowns by faction and role', () => {
    const { profile } = play(
      emptyProfile(),
      match({ role: 'saboteur', won: true, stats: { takedowns: 2, tasksCompleted: 1 } }),
      'a'
    );
    expect(profile).toMatchObject({ matches: 1, wins: 1, streak: 1, tasks: 1, takedowns: 2 });
    expect(profile.byFaction.antagonist).toEqual({ played: 1, won: 1 });
    expect(profile.byRole.saboteur).toEqual({ played: 1, won: 1 });
  });

  it('counts the same match only once', () => {
    const outcome = match({ won: true });
    const key = matchKey('FL13-AA', ME, outcome);
    const first = play(emptyProfile(), outcome, key);
    const resent = structuredClone(outcome);
    const again = play(first.profile, resent, matchKey('FL13-AA', ME, resent));
    expect(again.profile).toBe(first.profile);
    expect(again.ids).toEqual([]);
  });

  it('gives different matches in one room different keys', () => {
    expect(matchKey('R', ME, match({ durationSec: 100 }))).not.toBe(matchKey('R', ME, match({ durationSec: 101 })));
  });

  it('ignores a match the player was not in', () => {
    const p = emptyProfile();
    expect(recordMatch(p, match({}), 'stranger', 'k', 1).profile).toBe(p);
  });

  it('breaks the streak on a loss but keeps the best', () => {
    let p = emptyProfile();
    p = play(p, match({ won: true }), '1').profile;
    p = play(p, match({ won: true }), '2').profile;
    p = play(p, match({ won: false }), '3').profile;
    expect(p.streak).toBe(0);
    expect(p.bestStreak).toBe(2);
  });
});

describe('achievements', () => {
  it('unlocks each one only once', () => {
    const a = play(emptyProfile(), match({ won: true }), '1');
    expect(a.ids).toEqual(['first_shift', 'first_win']);
    expect(play(a.profile, match({ won: true }), '2').ids).toEqual([]);
  });

  it('unlocks a hot streak on the third straight win', () => {
    const a = play(emptyProfile(), match({ won: true }), '1');
    const b = play(a.profile, match({ won: true }), '2');
    expect(play(b.profile, match({ won: true }), '3').ids).toContain('hot_streak');
  });

  it('needs a win on every side', () => {
    const a = play(emptyProfile(), match({ won: true }), '1');
    const b = play(a.profile, match({ won: true, role: 'mimic' }), '2');
    expect(b.ids).not.toContain('every_side');
    expect(play(b.profile, match({ won: true, role: 'scapegoat' }), '3').ids).toContain('every_side');
  });

  it('does not reward an Antagonist for finishing fake tasks', () => {
    const stats = { tasksCompleted: 6, tasksAssigned: 6 };
    expect(play(emptyProfile(), match({ stats }), '1').ids).toContain('perfect_shift');
    expect(play(emptyProfile(), match({ role: 'saboteur', stats }), '1').ids).not.toContain('perfect_shift');
  });

  it('requires surviving for The 13th Hour and Never Caught', () => {
    expect(play(emptyProfile(), match({ thirteenth: true }), '1').ids).toContain('thirteenth_hour');
    expect(play(emptyProfile(), match({ thirteenth: true, alive: false }), '1').ids).not.toContain('thirteenth_hour');
    expect(play(emptyProfile(), match({ role: 'mimic', won: true, alive: false }), '1').ids).not.toContain('never_caught');
  });
});

describe('secret goal achievement', () => {
  const withGoal = (playerId: string, done: boolean): MatchOutcome => ({
    ...match({}),
    goals: [{ playerId, text: 'Visit the archive.', done }]
  });

  it('unlocks only for your own finished goal', () => {
    expect(play(emptyProfile(), withGoal(ME, true), '1').ids).toContain('side_hustle');
    expect(play(emptyProfile(), withGoal(ME, false), '1').ids).not.toContain('side_hustle');
    expect(play(emptyProfile(), withGoal('other', true), '1').ids).not.toContain('side_hustle');
  });

  it('accepts an outcome without goals', () => {
    const { goals: _goals, ...old } = match({});
    expect(play(emptyProfile(), old as MatchOutcome, '1').ids).toEqual(['first_shift']);
  });

  it('can still be earned on a profile saved before goals existed', () => {
    const old = sanitizeProfile({ matches: 5, achievements: { first_shift: 1 } });
    expect(play(old, withGoal(ME, true), '1').ids).toEqual(['side_hustle']);
  });
});

describe('sanitizeProfile', () => {
  it('round-trips a real profile', () => {
    const { profile } = play(emptyProfile(), match({ won: true }), '1');
    expect(sanitizeProfile(JSON.parse(JSON.stringify(profile)))).toEqual(profile);
  });

  it('survives junk', () => {
    expect(sanitizeProfile('nope')).toEqual(emptyProfile());
    expect(sanitizeProfile({ matches: -4, wins: 'x', byRole: null, counted: [1, 'a'] })).toEqual({
      ...emptyProfile(),
      counted: ['a']
    });
  });
});
