import { describe, expect, it } from 'vitest';
import { arenaLayoutKey } from '@ns13/shared';
import { isReachable } from '../server/src/botNav';
import type { ManagedRoom } from '../server/src/serverTypes';
import { MAPS, setup } from './server-helpers';

const ALL_ON = { nightManager: true, rearrange: true, evidence: true, altPunishments: true, discussionSec: 15, votingSec: 30 };

describe.each(MAPS)('every night feature together on %s', mapId => {
  it('finishes bot matches and keeps players and evidence on walkable floor', () => {
    let meetings = 0;
    let itemsSeen = 0;
    for (let match = 0; match < 4; match++) {
      const s = setup({ ...ALL_ON, mapId }, 9);
      const room = (s.rm as unknown as { rooms: Map<string, ManagedRoom> }).rooms.get(s.code);
      if (!room) throw new Error('no room');
      expect(s.rm.startMatch('host').ok).toBe(true);
      const layouts = new Set([arenaLayoutKey(room.arena)]);
      for (let t = 0; t < 1200 && room.phase !== 'ended'; t++) {
        s.tick(1);
        if (room.phase !== 'playing') continue;
        layouts.add(arenaLayoutKey(room.arena));
        for (const item of room.night.evidence.floor) {
          itemsSeen += 1;
          expect(isReachable(room.arena, item), `${item.x},${item.y} on ${arenaLayoutKey(room.arena)}`).toBe(true);
        }
        for (const p of room.players.values()) expect(Number.isFinite(p.x) && Number.isFinite(p.y)).toBe(true);
      }
      expect(room.phase).toBe('ended');
      const held = room.outcome?.stats.meetingsHeld ?? 0;
      if (held > 1) expect(layouts.size).toBeGreaterThan(1);
      meetings += held;
    }
    expect(meetings).toBeGreaterThan(0);
    expect(itemsSeen).toBeGreaterThan(0);
  });
});
