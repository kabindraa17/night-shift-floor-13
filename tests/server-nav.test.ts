import { describe, expect, it } from 'vitest';
import { PLAYER_RADIUS, computeRoomDoorways, getPlayableArena, stepCircleMovement, type Vec2 } from '@ns13/shared';
import { findRoute, isReachable } from '../server/src/botNav';
import {
  getRoomSafeCandidates,
  resolveClassicHubSpawns,
  resolveHybridPostMeetingSpawns,
  resolveScatteredSpawns
} from '../server/src/SpawnResolver';
import type { ServerPlayer } from '../server/src/serverTypes';
import { MAPS, setup } from './server-helpers';

/** Walks a route with the real movement code, as a bot would. Returns the closest it got to `to`. */
function walk(arena: ReturnType<typeof getPlayableArena>, from: Vec2, to: Vec2): number {
  const route = findRoute(arena, arena.walls, from, to);
  let p = { ...from };
  let best = Infinity;
  for (let i = 0; i < 2400 && route.length > 0 && best > 50; i++) {
    const next = route[0];
    const d = Math.hypot(next.x - p.x, next.y - p.y);
    if (d < 14) {
      route.shift();
      continue;
    }
    const s = ((next.x - p.x) / d) * 0.72;
    const t = ((next.y - p.y) / d) * 0.72;
    p = stepCircleMovement(
      p.x, p.y, s, t, 0.05, arena.walls, arena.width, arena.height, undefined, PLAYER_RADIUS, arena.props
    );
    best = Math.min(best, Math.hypot(p.x - to.x, p.y - to.y));
  }
  return best;
}

describe.each(MAPS)('%s', mapId => {
  const arena = getPlayableArena(mapId);
  const bell = arena.bellPos as Vec2;

  it('lets a bot walk from the bell to every console and back out to every other one', () => {
    const consoles = [...arena.taskNodes, ...arena.sabotageNodes];
    const lost: string[] = [];
    let from: Vec2 = arena.spawnPoints[0];
    for (const c of consoles) {
      if (walk(arena, arena.spawnPoints[0], c) > 54) lost.push(`spawn -> ${c.id}`);
      const wp = arena.botWaypoints.find(w => w.roomId === c.roomId) as Vec2;
      if (walk(arena, from, c) > 54) lost.push(`(${from.x},${from.y}) -> ${c.id}`);
      from = wp;
    }
    expect(lost).toEqual([]);
  });

  it('only resolves spawns that can walk to the bell, and never scatters into a corridor', () => {
    const people = Array.from({ length: 12 }, (_, i) => {
      const room = arena.rooms[i % arena.rooms.length];
      return {
        id: `p${i}`,
        role: i < 3 ? 'saboteur' : 'employee',
        preMeetingPos: { x: room.x + 30, y: room.y + 30, roomId: i % 4 === 0 ? null : room.id }
      } as unknown as ServerPlayer;
    });
    const canReachBell = (p: Vec2) => {
      if (!isReachable(arena, p)) return false;
      const end = findRoute(arena, arena.walls, p, bell).at(-1) as Vec2;
      return Math.hypot(end.x - bell.x, end.y - bell.y) <= 90;
    };
    for (let round = 0; round < 15; round++) {
      const scattered = [...resolveScatteredSpawns(arena, people).values()];
      const all = [
        ...scattered,
        ...resolveClassicHubSpawns(arena, people).values(),
        ...resolveHybridPostMeetingSpawns(arena, people).values()
      ];
      expect(all).toHaveLength(36);
      expect(all.filter(p => !canReachBell(p))).toEqual([]);
      const corridors = arena.rooms.filter(r => r.kind === 'corridor');
      expect(
        scattered.filter(p =>
          corridors.some(r => p.x > r.x && p.x < r.x + r.width && p.y > r.y && p.y < r.y + r.height)
        )
      ).toEqual([]);
    }
    for (const r of arena.rooms) expect(getRoomSafeCandidates(arena, r).filter(p => !canReachBell(p))).toEqual([]);
  });

  it('leads to the door, not into a wall, when the goal room is locked down', () => {
    const node = arena.taskNodes.find(n => Math.hypot(n.x - bell.x, n.y - bell.y) > 500);
    if (!node) throw new Error('no far node');
    const doors = computeRoomDoorways(arena, node.roomId);
    const end = findRoute(arena, [...arena.walls, ...doors], arena.spawnPoints[0], node).at(-1) as Vec2;
    expect(isReachable(arena, end)).toBe(true);
    expect(Math.hypot(end.x - node.x, end.y - node.y)).toBeGreaterThan(PLAYER_RADIUS);
  });

  it('never seals a corridor in The 13th Hour and always reopens the doors', () => {
    const s = setup({ mapId, gameMode: 'sandbox' }, 5);
    s.rm.startMatch('host');
    s.rm.handleSandboxCommand('host', { kind: 'set_shift_hour', hour: 3 });
    const sealed = new Set<string>();
    let shut = 0;
    let longest = 0;
    for (let i = 0; i < 59 / 0.05; i++) {
      s.tick(0.05);
      const id = s.snapshots.get('host')?.clock?.sealedRoomId;
      shut = id ? shut + 0.05 : 0;
      longest = Math.max(longest, shut);
      if (id) sealed.add(id);
    }
    expect(sealed.size).toBeGreaterThan(0);
    expect([...sealed].filter(id => arena.rooms.find(r => r.id === id)?.kind === 'corridor')).toEqual([]);
    expect(longest).toBeLessThanOrEqual(5.2);
  });
});
