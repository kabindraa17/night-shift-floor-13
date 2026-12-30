import { describe, expect, it } from 'vitest';
import { ALL_TASK_TYPES, CORE_TASK_TYPES, TASK_DEFS, getPlayableArena, type RoleId } from '@ns13/shared';
import { MAPS, setup } from './server-helpers';

const nodesFor = (mapId: (typeof MAPS)[number], type: string) =>
  getPlayableArena(mapId).taskNodes.filter(n => n.taskType === type);

it('lists every task once and describes every step', () => {
  expect([...ALL_TASK_TYPES].sort()).toEqual(Object.keys(TASK_DEFS).sort());
  for (const def of Object.values(TASK_DEFS)) expect(def.stepLabels).toHaveLength(def.steps);
  for (const tier of ['common', 'short', 'long']) {
    // Enough of each for the longest task list
    expect(CORE_TASK_TYPES.filter(t => TASK_DEFS[t].tier === tier).length).toBeGreaterThanOrEqual(2);
  }
});

it.each(MAPS)('spreads the switch panels over three rooms on %s', mapId => {
  const panels = nodesFor(mapId, 'trip_switches');
  expect(panels.map(n => n.step).sort()).toEqual([0, 1, 2]);
  expect(new Set(panels.map(n => n.roomId)).size).toBe(3);
});

it('has a darkroom on every map but the basement', () => {
  expect(MAPS.filter(m => nodesFor(m, 'develop_photo').length === 1)).toEqual(['skybridge_13', 'floor13', 'penthouse14']);
});

describe('developing the photo', () => {
  const develop = (role: RoleId, visualTaskProof = true) => {
    const s = setup({ gameMode: 'sandbox', mapId: 'floor13', shiftClock: false, visualTaskProof }, 3);
    expect(s.rm.startMatch('host').ok).toBe(true);
    s.rm.handleSandboxCommand('host', { kind: 'set_role', role });
    expect(s.rm.handleSandboxCommand('host', { kind: 'launch_task', taskType: 'develop_photo' }).ok).toBe(true);
    const [node] = nodesFor('floor13', 'develop_photo');
    s.tick(1);
    expect(s.rm.taskComplete('host', node.id).ok).toBe(false);
    s.tick(TASK_DEFS.develop_photo.minStepSec);
    expect(s.rm.taskComplete('host', node.id).ok).toBe(true);
    s.tick(0.2);
    const during = s.snapshots.get('host')?.visualProofs ?? [];
    s.tick(6);
    return { node, during, after: s.snapshots.get('host')?.visualProofs ?? [] };
  };

  it('lights the room red for a few seconds', () => {
    const { node, during, after } = develop('employee');
    expect(during).toMatchObject([{ kind: 'darkroom', nodeId: node.id, roomId: node.roomId }]);
    expect(after).toEqual([]);
  });

  it('proves nothing for a killer, or with proofs switched off', () => {
    expect(develop('saboteur').during).toEqual([]);
    expect(develop('employee', false).during).toEqual([]);
  });
});
