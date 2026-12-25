import { describe, expect, it } from 'vitest';
import { MAP_CATALOG, getPlayableArena, validateArena } from '@ns13/shared';

describe.each(MAP_CATALOG.map(m => m.id))('%s', mapId => {
  it('passes every playability check', () => {
    expect(validateArena(getPlayableArena(mapId))).toEqual([]);
  });
});
