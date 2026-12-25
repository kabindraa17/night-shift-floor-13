import { describe, expect, it } from 'vitest';
import type { MatchPlayerStats } from '@ns13/shared';
import { computeAwards } from '../server/src/MatchLog';
import { setup } from './server-helpers';

const base: MatchPlayerStats = {
  playerId: '',
  tasksCompleted: 0,
  tasksAssigned: 6,
  takedowns: 0,
  bodiesReported: 0,
  votesCast: 0,
  correctVotes: 0,
  sabotagesFixed: 0,
  haunts: 0,
  distancePx: 1000,
  diedAtSec: null
};
const cand = (id: string, stats: Partial<MatchPlayerStats> = {}, isProtagonist = true) => ({
  id,
  isProtagonist,
  stats: { ...base, playerId: id, ...stats }
});

describe('awards', () => {
  it('gives nothing when nobody earned anything', () => {
    expect(computeAwards([cand('a'), cand('b')])).toEqual([]);
  });

  it('is deterministic and gives ties to the earlier seat', () => {
    const list = [
      cand('a', { tasksCompleted: 4, distancePx: 9000 }),
      cand('b', { tasksCompleted: 4, haunts: 2, diedAtSec: 30 }),
      cand('c', { takedowns: 2, distancePx: 100 }, false)
    ];
    const got = computeAwards(list);
    expect(got).toEqual(computeAwards(list));
    expect(Object.fromEntries(got.map(a => [a.id, a.playerId]))).toEqual({
      employee_of_the_month: 'a',
      serial_offender: 'c',
      marathon: 'a',
      poltergeist: 'b',
      first_out: 'b',
      wallflower: 'c'
    });
  });
});

it('records a disguised takedown under the real name, reveals it only at the end, and resets', () => {
  const s = setup({ gameMode: 'vanilla', shiftClock: false });
  const people = ['amy', 'ben', 'cat', 'dan', 'eve'].map(n => s.join(n));
  const [amy, ben, cat, dan, eve] = people;
  const start = () => {
    s.rm.startMatch('host');
    s.rm.debugSetRoles(s.code, {
      [s.host.playerId]: 'employee',
      [amy.playerId]: 'mimic',
      ...Object.fromEntries([ben, cat, dan, eve].map(p => [p.playerId, 'employee' as const]))
    });
  };
  start();
  for (const n of ['host', 'cat', 'dan', 'eve']) s.rm.setPlayerPositionForTest(n, 900, 600);
  s.rm.setPlayerPositionForTest('amy', 310, 230);
  s.rm.setPlayerPositionForTest('ben', 330, 230);
  expect(s.rm.actionPrimary('amy', ben.playerId).ok).toBe(true);
  expect(s.rm.actionQ('amy', ben.playerId).ok).toBe(true);
  s.tick(0.1);
  s.rm.setPlayerPositionForTest('host', 310, 230);
  expect(s.rm.meetingReport('host').ok).toBe(true);
  expect(s.states.every(x => x.outcome === null)).toBe(true);
  expect(JSON.stringify([...s.snapshots.values(), ...s.privates.values()])).not.toContain('took down');

  s.tick(31);
  for (const n of ['host', 'cat', 'dan', 'eve']) expect(s.rm.meetingVote(n, amy.playerId).ok).toBe(true);
  s.rm.meetingVote('amy', 'skip');
  s.tick(7);

  const outcome = s.debug().outcome;
  expect(outcome?.winner).toBe('protagonists');
  expect(outcome?.timeline.map(t => t.kind)).toEqual(['takedown', 'body_found', 'ejected', 'match_end']);
  expect(outcome?.timeline[0]).toMatchObject({ actorId: amy.playerId, targetId: ben.playerId, clockLabel: null });
  expect(outcome?.timeline[0].text).toMatch(/^amy \(disguised as ben\) took down ben/);
  const stats = new Map(outcome?.playerStats.map(p => [p.playerId, p]));
  expect(stats.get(amy.playerId)).toMatchObject({ takedowns: 1, votesCast: 0 });
  expect(stats.get(s.host.playerId)).toMatchObject({ bodiesReported: 1, votesCast: 1, correctVotes: 1 });
  expect(stats.get(ben.playerId)?.diedAtSec).not.toBeNull();
  expect(outcome?.awards.map(a => a.id)).toEqual(expect.arrayContaining(['sharp_eye', 'first_out']));

  s.rm.returnToLobby('host');
  start();
  s.rm.debugDownPlayer(s.code, amy.playerId);
  s.tick(0.1);
  expect(s.debug().outcome?.timeline.map(t => t.kind)).toEqual(['match_end']);
});
