import { describe, expect, it } from 'vitest';
import { MAP_CATALOG, getPlayableArena } from '@ns13/shared';
import { ventArrow, ventInDirection } from '../client/src/engine/ventSteer';

const PUSH: Record<string, { x: number; y: number }> = {
  '↑': { x: 0, y: -1 },
  '↓': { x: 0, y: 1 },
  '←': { x: -1, y: 0 },
  '→': { x: 1, y: 0 }
};

describe('steering between vents', () => {
  it.each(MAP_CATALOG.map(m => m.id))('reaches every linked vent on %s with the arrow shown for it', mapId => {
    const { shafts } = getPlayableArena(mapId);
    expect(shafts.length).toBeGreaterThan(0);
    for (const shaft of shafts) {
      const arrows = shaft.linksTo.map(id => ventArrow(shafts, shaft.id, id));
      expect(new Set(arrows).size, shaft.id).toBe(shaft.linksTo.length);
      shaft.linksTo.forEach((id, i) => {
        expect(arrows[i], `${shaft.id} to ${id}`).not.toBe('');
        expect(ventInDirection(shafts, shaft.id, PUSH[arrows[i]])).toBe(id);
      });
    }
  });

  it('stays put when no linked vent lies that way', () => {
    const shafts = [
      { id: 'a', roomId: 'r', x: 0, y: 0, linksTo: ['b', 'c'] },
      { id: 'b', roomId: 'r', x: 500, y: 0, linksTo: ['a'] },
      { id: 'c', roomId: 'r', x: 0, y: 500, linksTo: ['a'] }
    ];
    expect(ventInDirection(shafts, 'a', PUSH['→'])).toBe('b');
    expect(ventInDirection(shafts, 'a', PUSH['↓'])).toBe('c');
    expect(ventInDirection(shafts, 'a', PUSH['←'])).toBeNull();
    expect(ventInDirection(shafts, 'a', PUSH['↑'])).toBeNull();
    expect(ventInDirection(shafts, 'a', { x: 0, y: 0 })).toBeNull();
    expect(ventInDirection(shafts, 'missing', PUSH['→'])).toBeNull();
  });
});
