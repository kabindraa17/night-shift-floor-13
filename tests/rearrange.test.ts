import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  arenaLayoutKey,
  buildFloorVariant,
  computeAllDoorways,
  computeRoomDoorways,
  getFloorVariantSpecs,
  getPlayableArena,
  roomsBesideDoor,
  segmentClearance,
  validateArena,
  type ArenaBlueprint,
  type DoorLine,
  type RoomSummaryState,
  type WallSegment
} from '@ns13/shared';
import { rearrangeFloor } from '../server/src/ArenaRearranger';
import { findRoute, isReachable } from '../server/src/botNav';
import { endMeeting, startMeeting } from '../server/src/MeetingEngine';
import { triggerSabotage } from '../server/src/SabotageEngine';
import type { ManagedRoom } from '../server/src/serverTypes';
import { DT, MAPS, setup } from './server-helpers';

type Setup = ReturnType<typeof setup>;

function roomOf(s: Setup): ManagedRoom {
  const room = (s.rm as unknown as { rooms: Map<string, ManagedRoom> }).rooms.get(s.code);
  if (!room) throw new Error('room is gone');
  return room;
}

const key = (d: { x1: number; y1: number; x2: number; y2: number }): string =>
  [Math.min(d.x1, d.x2), Math.min(d.y1, d.y2), Math.max(d.x1, d.x2), Math.max(d.y1, d.y2)].join();
const doorKeys = (a: ArenaBlueprint): Set<string> => new Set(computeAllDoorways(a).map(key));
const asWall = ([x1, y1, x2, y2]: DoorLine): WallSegment => ({ id: 'd', x1, y1, x2, y2, kind: 'SOLID' });

const originals = new Map(MAPS.map(m => [m, JSON.stringify(getPlayableArena(m))]));
afterAll(() => {
  for (const m of MAPS) expect(JSON.stringify(getPlayableArena(m)), `${m} was changed`).toBe(originals.get(m));
});

describe.each(MAPS)('arrangements of %s', mapId => {
  const base = getPlayableArena(mapId);
  const specs = getFloorVariantSpecs(mapId);

  it('offers several, all different', () => {
    expect(specs.length).toBeGreaterThanOrEqual(6);
    expect(new Set(specs.map(s => s.id)).size).toBe(specs.length);
    expect(new Set(specs.map(s => JSON.stringify([s.close, s.open]))).size).toBe(specs.length);
  });

  it.each(specs.map(s => [s.id, s] as const))('%s is playable', (_id, spec) => {
    const arena = buildFloorVariant(base, spec);
    if (!arena) throw new Error('does not fit the map');
    expect(validateArena(arena)).toEqual([]);
    expect(arena.id).toBe(base.id);
    expect(arenaLayoutKey(arena)).not.toBe(arenaLayoutKey(base));

    expect([1, 2]).toContain(spec.close.length);
    expect([1, 2]).toContain(spec.open.length);
    const before = doorKeys(base);
    const after = doorKeys(arena);
    for (const d of spec.close) {
      expect(before.has(d.join())).toBe(true);
      expect(after.has(d.join())).toBe(false);
    }
    const narrowest = Math.min(...computeAllDoorways(base).map(d => Math.hypot(d.x2 - d.x1, d.y2 - d.y1)));
    for (const d of spec.open) {
      expect(before.has(d.join())).toBe(false);
      expect(after.has(d.join())).toBe(true);
      expect(roomsBesideDoor(base, d)).toHaveLength(2);
      expect(d[2] - d[0] + d[3] - d[1]).toBeGreaterThanOrEqual(narrowest);
    }

    // Nothing important stands against a doorway that changed, and only loose furniture leaves.
    const nodes = [...base.taskNodes, ...base.sabotageNodes, ...base.shafts, ...base.spawnPoints];
    for (const p of [base.bellPos, base.cctvDeskPos]) if (p) nodes.push(p);
    for (const d of [...spec.open, ...spec.close]) {
      for (const n of nodes) expect(segmentClearance(n.x, n.y, n.x, n.y, [asWall(d)])).toBeGreaterThanOrEqual(45);
    }
    const loose = ['barrel', 'bench', 'bookshelf', 'crate', 'filing_cabinet', 'plant', 'planter', 'sofa'];
    for (const p of base.props) if (!arena.props.some(q => q.id === p.id)) expect(loose).toContain(p.kind);

    // Bots can walk from the hub to every console without a single step through a wall.
    const from = { x: arena.botWaypoints[0].x, y: arena.botWaypoints[0].y };
    for (const n of [...arena.taskNodes, ...arena.sabotageNodes]) {
      expect(isReachable(arena, arena.botWaypoints.find(w => w.roomId === n.roomId) ?? n)).toBe(true);
      const route = findRoute(arena, arena.walls, from, n);
      const end = route[route.length - 1];
      expect(Math.hypot(end.x - n.x, end.y - n.y), n.id).toBeLessThan(45);
      let at = from;
      for (const step of route) {
        expect(segmentClearance(at.x, at.y, step.x, step.y, arena.walls), n.id).toBeGreaterThanOrEqual(18.9);
        at = step;
      }
    }

    // Lockdown and the 13th Hour seal rooms with this, so new doorways need doors and old ones do not.
    for (const d of spec.open) {
      for (const r of roomsBesideDoor(arena, d)) {
        expect(computeRoomDoorways(arena, r.id).map(key)).toContain(d.join());
      }
    }
  });
});

describe('after a meeting', () => {
  function match(settings: Parameters<typeof setup>[0] = {}, bots = 6) {
    const s = setup({ rearrange: true, mapId: 'floor13', gameMode: 'vanilla', shiftClock: false, ...settings }, bots);
    s.rm.startMatch('host');
    return { ...s, room: roomOf(s) };
  }
  function meet(room: ManagedRoom): void {
    const host = room.players.get(room.hostId);
    if (!host) throw new Error('no host');
    startMeeting(room, 'emergency', host, null);
    endMeeting(room);
  }

  it('uses every arrangement before repeating one, and never the same twice in a row', () => {
    const { room } = match();
    const total = getFloorVariantSpecs('floor13').length;
    const seen: string[] = [];
    let prev = room.arena;
    for (let i = 0; i < total * 3; i++) {
      rearrangeFloor(room);
      const change = room.night.arrange.change;
      if (!change) throw new Error('no change');
      expect(room.arena.variantId).not.toBe(prev.variantId);
      expect(change.count).toBe(i + 1);
      expect(change.roomNames.length).toBeGreaterThan(0);
      expect(change.roomNames.length).toBeLessThanOrEqual(3);
      // The announced changes are exactly the difference from the floor players just left.
      const was = doorKeys(prev);
      const now = doorKeys(room.arena);
      expect(change.opened.map(key).sort()).toEqual([...now].filter(k => !was.has(k)).sort());
      expect(change.closed.map(key).sort()).toEqual([...was].filter(k => !now.has(k)).sort());
      expect(room.arena.walls.length).toBeLessThanOrEqual(getPlayableArena('floor13').walls.length + 4);
      seen.push(room.arena.variantId ?? '');
      prev = room.arena;
    }
    expect(new Set(seen.slice(0, total)).size).toBe(total);
  });

  it('spawns everyone clear of the new walls, drops bot routes and logs it', () => {
    for (const spawnMode of ['classic_hub', 'hybrid', 'scattered'] as const) {
      const { room } = match({ spawnMode });
      for (let i = 0; i < 4; i++) {
        meet(room);
        for (const p of room.players.values()) {
          expect(segmentClearance(p.x, p.y, p.x, p.y, room.arena.walls)).toBeGreaterThanOrEqual(18);
          expect(isReachable(room.arena, p)).toBe(true);
          if (p.brain) expect(p.brain.route).toEqual([]);
        }
      }
      const lines = room.log.timeline.filter(e => e.kind === 'rearranged');
      expect(lines).toHaveLength(4);
      expect(lines[0].text).toMatch(/^The elevator arrived\. Doors moved near .+\.$/);
    }
  });

  it('sends the new floor before the first playing snapshot', () => {
    const s = match({ votingSec: 15 });
    const host = s.room.players.get(s.room.hostId);
    if (!host) throw new Error('no host');
    startMeeting(s.room, 'emergency', host, null);
    s.states.length = 0;
    const layoutAtSnapshot: Array<string | undefined> = [];
    s.snapshots.set = function (id, snap) {
      if (s.room.phase === 'playing') layoutAtSnapshot.push(s.states.at(-1)?.arena.variantId);
      return Map.prototype.set.call(this, id, snap) as typeof this;
    };
    for (let t = 0; t < 200 && s.room.phase === 'meeting'; t += DT) s.rm.tickAllRooms(DT);
    expect(s.room.phase).toBe('playing');
    const sent = s.states.at(-1) as RoomSummaryState;
    expect(sent.phase).toBe('playing');
    expect(sent.arena.variantId).toBe(s.room.arena.variantId);
    expect(sent.arena.walls).toEqual(s.room.arena.walls);
    expect(sent.floorChange?.count).toBe(1);
    expect(layoutAtSnapshot).toEqual([s.room.arena.variantId]);
  });

  it('locks down a room through its new doorways', () => {
    const { room } = match({ mapId: 'basement_b2' });
    rearrangeFloor(room);
    const spec = getFloorVariantSpecs('basement_b2').find(v => v.id === room.arena.variantId);
    if (!spec) throw new Error('no spec');
    const target = roomsBesideDoor(room.arena, spec.open[0])[0];
    const actor = [...room.players.values()][0];
    actor.faction = 'antagonist';
    actor.role = 'saboteur';
    room.sabotageCooldownSec = 0;
    room.elapsedSec = 100;
    expect(triggerSabotage(room, actor, 'lockdown', target.id, () => {})).toEqual({ ok: true });
    expect(room.lockdownWalls.map(key)).toContain(spec.open[0].join());
    for (const d of spec.close) expect(room.lockdownWalls.map(key)).not.toContain(d.join());
  });

  it('leaves the floor alone when the setting is off, and starts each match on the original', () => {
    const off = match({ rearrange: false });
    meet(off.room);
    expect(off.room.arena).toBe(getPlayableArena('floor13'));
    expect(off.room.night.arrange.change).toBeNull();

    const on = match({ gameMode: 'sandbox' });
    meet(on.room);
    expect(on.room.arena.variantId).toBeDefined();
    expect(on.rm.handleSandboxCommand('host', { kind: 'switch_map', mapId: 'penthouse14' }).ok).toBe(true);
    expect(on.room.arena).toBe(getPlayableArena('penthouse14'));
    expect(on.states.at(-1)?.floorChange).toBeNull();
    meet(on.room);
    expect(on.room.arena.id).toBe('penthouse14');
    on.rm.returnToLobby('host');
    on.rm.startMatch('host');
    expect(on.room.arena).toBe(getPlayableArena('penthouse14'));
    expect(on.states.at(-1)?.floorChange).toBeNull();
  });

  it('never stalls the server tick', () => {
    let worst = 0;
    for (const mapId of MAPS) {
      const { room } = match({ mapId, spawnMode: 'hybrid' });
      for (let i = 0; i < getFloorVariantSpecs(mapId).length; i++) {
        const t = performance.now();
        rearrangeFloor(room);
        isReachable(room.arena, room.arena.spawnPoints[0]);
        worst = Math.max(worst, performance.now() - t);
      }
    }
    console.log(`slowest rearrangement with bot navigation: ${worst.toFixed(1)}ms`);
    expect(worst).toBeLessThan(250);
  });
});

describe.each(MAPS)('bot matches on %s with moving doors', mapId => {
  let outcome: { phase: string; moves: number; worst: number; who: string };
  beforeAll(() => {
    let moves = 0;
    let worst = 0;
    let who = '';
    let phase = '';
    for (let i = 0; i < 3; i++) {
      const s = setup({ mapId, rearrange: true, votingSec: 30, discussionSec: 15 }, mapId.startsWith('b') || mapId.startsWith('s') ? 7 : 10);
      s.rm.startMatch('host');
      const room = roomOf(s);
      const anchor = new Map<string, { x: number; y: number; at: number }>();
      for (let t = 0; s.debug().phase !== 'ended' && t < 1200; t++) {
        s.tick(1);
        for (const p of room.players.values()) {
          const a = anchor.get(p.id);
          if (!p.isBot || !p.alive || room.phase !== 'playing' || !a || Math.hypot(p.x - a.x, p.y - a.y) > 30) {
            anchor.set(p.id, { x: p.x, y: p.y, at: t });
          } else if (t - a.at > worst) {
            worst = t - a.at;
            who = `${p.name} at ${Math.round(p.x)},${Math.round(p.y)} on ${room.arena.variantId}`;
          }
        }
      }
      moves += room.night.arrange.change?.count ?? 0;
      phase = s.debug().phase;
      if (phase !== 'ended') break;
    }
    outcome = { phase, moves, worst, who };
  });
  it('finish, with nobody stuck', () => {
    expect(outcome.phase).toBe('ended');
    expect(outcome.moves).toBeGreaterThan(0);
    expect(outcome.worst, outcome.who).toBeLessThan(30);
  });
});
