import { expect, it } from 'vitest';
import type { PlayerPrivateState, SandboxCommand } from '@ns13/shared';
import { GUIDED_SETTINGS, advance, stepDone, walkedBetween, type GuidedFacts } from '../client/src/components/guidedSteps';
import { toReachable } from '../server/src/botNav';
import type { ManagedRoom, ServerPlayer } from '../server/src/serverTypes';
import { setup } from './server-helpers';

const priv = (single: boolean, pair: boolean) =>
  ({ tasks: [{ pair: false, stepIndex: 0, completed: single }, { pair: true, stepIndex: 0, completed: pair }] }) as unknown as PlayerPrivateState;
const facts = (f: Partial<GuidedFacts>): GuidedFacts => ({ walkedPx: 0, phase: 'playing', priv: priv(false, false), meeting: null, ...f });

it('moves on only when a step has been done', () => {
  expect(advance('move', facts({}))).toBe('move');
  expect(advance('move', facts({ walkedPx: 500 }))).toBe('task');
  expect(advance('task', facts({ priv: priv(false, true) }))).toBe('task');
  expect(advance('task', facts({ priv: priv(true, false) }))).toBe('pair');
  expect(advance('pair', facts({ priv: priv(true, false) }))).toBe('pair');
  expect(advance('pair', facts({ priv: priv(true, true) }))).toBe('report');
  expect(advance('report', facts({}))).toBe('report');
  expect(advance('report', facts({ phase: 'meeting' }))).toBe('vote');
  expect(advance('vote', facts({ phase: 'meeting' }))).toBe('vote');
  expect(advance('vote', facts({}))).toBe('done');
  expect(stepDone('done', facts({}))).toBe(false);
});

it('does not count being moved to the floor as walking', () => {
  expect(walkedBetween({ x: 0, y: 0 }, { x: 30, y: 40 })).toBe(50);
  expect(walkedBetween({ x: 0, y: 0 }, { x: 900, y: 700 })).toBe(0);
  expect(walkedBetween(null, { x: 900, y: 700 })).toBe(0);
});

it('can always be finished: there is an ordinary task, a two-person job, a helper and a body', () => {
  for (let i = 0; i < 40; i++) {
    const s = setup(GUIDED_SETTINGS);
    expect(s.rm.startMatch('host').ok).toBe(true);
    s.tick(0.3);
    const room = [...(s.rm as unknown as { rooms: Map<string, ManagedRoom> }).rooms.values()][0];
    const me = room.players.get(room.hostId) as ServerPlayer;
    const cmd = (c: SandboxCommand) => s.rm.handleSandboxCommand('host', c).ok;
    const job = me.tasks.find(t => t.pairWork !== null);
    const node = room.arena.taskNodes.find(n => n.id === job?.nodeIds[0]);
    expect(me.tasks.some(t => t.pairWork === null)).toBe(true);
    if (!job || !node) throw new Error('no two-person job');

    expect(cmd({ kind: 'call_helper' })).toBe(false);
    const { x, y } = toReachable(room.arena, node);
    Object.assign(me, { x, y });
    expect(s.rm.taskStart('host', node.id).ok).toBe(true);
    expect(cmd({ kind: 'call_helper' }), node.id).toBe(true);
    s.tick(5.2);
    expect(job.completed).toBe(true);

    expect(cmd({ kind: 'summon_dummy', asRole: 'employee' })).toBe(true);
    expect(cmd({ kind: 'down_nearest_dummy' })).toBe(true);
    expect(s.rm.meetingReport('host').ok).toBe(true);
    s.tick(0.1);
    expect(room.phase).toBe('meeting');
  }
});
