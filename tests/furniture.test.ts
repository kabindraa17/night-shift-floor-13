import { expect, it } from 'vitest';
import { PLAYER_RADIUS, propOverlap, stepCircleMovement, type MapProp } from '@ns13/shared';
import type { ManagedRoom } from '../server/src/serverTypes';
import { MAPS, setup } from './server-helpers';

const walk = (x: number, y: number, dx: number, dy: number, walls: Parameters<typeof stepCircleMovement>[5], props: MapProp[], w = 600, h = 600) =>
  stepCircleMovement(x, y, dx, dy, 0.05, walls, w, h, undefined, undefined, props);

it.each(MAPS)('nobody can push into furniture on %s, or get stuck there', mapId => {
  const s = setup({ mapId }, 6);
  s.rm.startMatch('host');
  const { arena } = [...(s.rm as unknown as { rooms: Map<string, ManagedRoom> }).rooms.values()][0];
  let worst = 0;
  let stuck = 0;
  for (let i = 0; i < 40; i++) {
    const start = arena.spawnPoints[i % arena.spawnPoints.length];
    let at = { x: start.x, y: start.y };
    let angle = Math.random() * Math.PI * 2;
    for (let t = 0; t < 2000; t++) {
      if (Math.random() < 0.04) angle = Math.random() * Math.PI * 2;
      at = walk(at.x, at.y, Math.cos(angle), Math.sin(angle), arena.walls, arena.props, arena.width, arena.height);
      worst = Math.max(worst, propOverlap(at.x, at.y, PLAYER_RADIUS, arena.props));
    }
    const free = Array.from({ length: 16 }, (_, k) => (k * Math.PI) / 8).some(a => {
      const to = walk(at.x, at.y, Math.cos(a), Math.sin(a), arena.walls, arena.props, arena.width, arena.height);
      return Math.hypot(to.x - at.x, to.y - at.y) > 3;
    });
    if (!free) stuck += 1;
  }
  expect(worst).toBeLessThanOrEqual(0.51);
  expect(stuck).toBe(0);
});

it('lets someone who starts inside a gap that is too narrow walk back out', () => {
  const walls = [{ id: 'w', x1: 0, y1: 200, x2: 400, y2: 200, kind: 'SOLID' as const }];
  const desk = { id: 'd', kind: 'desk', x: 100, y: 230, width: 100, height: 40, solid: true } as unknown as MapProp;
  let at = { x: 150, y: 219 };
  for (let i = 0; i < 40; i++) at = walk(at.x, at.y, 1, 0, walls, [desk]);
  expect(at.x).toBeGreaterThan(220);
  let back = at;
  for (let i = 0; i < 40; i++) back = walk(back.x, back.y, -1, 0, walls, [desk]);
  expect(propOverlap(back.x, back.y, PLAYER_RADIUS, [desk])).toBeLessThanOrEqual(0.51);
});
