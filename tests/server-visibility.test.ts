import { describe, expect, it } from 'vitest';
import type { RoomManager } from '../server/src/RoomManager';
import type { ManagedRoom, ServerPlayer } from '../server/src/serverTypes';
import { DT, setup } from './server-helpers';

/** Places real players by hand; the public API has no way to teleport anyone. */
function roomOf(rm: RoomManager, code: string): ManagedRoom {
  const room = (rm as unknown as { rooms: Map<string, ManagedRoom> }).rooms.get(code);
  if (!room) throw new Error('room is gone');
  return room;
}

function match(names: string[]) {
  const s = setup({ mapId: 'basement_b2', gameMode: 'sandbox', shiftClock: false, autoFillBots: false });
  const ids = Object.fromEntries(names.map(n => [n, s.join(n).playerId]));
  for (let i = names.length + 1; i < 6; i++) s.rm.addBot('host');
  const started = s.rm.startMatch('host');
  if (!started.ok) throw new Error(started.error);
  const room = roomOf(s.rm, s.code);
  room.sandboxBotsFrozen = true;
  const player = (id: string): ServerPlayer => {
    const p = room.players.get(id);
    if (!p) throw new Error('no such player');
    return p;
  };
  for (const p of room.players.values()) Object.assign(p, { role: 'employee', faction: 'protagonist' });
  const place = (id: string, x: number, y: number) => Object.assign(player(id), { x, y, vx: 0, vy: 0, moveX: 0, moveY: 0 });
  // Everyone waits in the cold vault, far from the hub where the tests happen.
  for (const p of room.players.values()) place(p.id, 180, 320);
  const seen = (viewer: string) => {
    s.tick(DT);
    return s.snapshots.get(viewer)?.players ?? [];
  };
  return { ...s, ids, room, player, place, seen, hostId: s.host.playerId };
}

describe('what a living player is sent', () => {
  it('leaves out players behind walls or out of range, and brings them back in view', () => {
    const m = match(['amy']);
    m.place(m.hostId, 800, 780);
    expect(m.seen('host').map(p => p.id)).toEqual([m.hostId]);
    m.place(m.ids.amy, 900, 780);
    expect(m.seen('host').map(p => p.id)).toContain(m.ids.amy);
  });

  it('leaves out bodies until they are in view', () => {
    const m = match(['amy']);
    m.place(m.hostId, 800, 780);
    m.rm.debugDownPlayer(m.code, m.ids.amy);
    m.seen('host');
    expect(m.snapshots.get('host')?.bodies).toEqual([]);
    m.place(m.hostId, 260, 320);
    m.seen('host');
    expect(m.snapshots.get('host')?.bodies).toHaveLength(1);
  });

  it('still shows ghosts everyone', () => {
    const m = match(['amy']);
    m.place(m.hostId, 800, 780);
    m.rm.debugDownPlayer(m.code, m.hostId);
    expect(m.seen('host')).toHaveLength(m.room.players.size);
  });
});

describe('a disguised mimic', () => {
  function disguised() {
    const m = match(['amy', 'mia']);
    Object.assign(m.player(m.ids.mia), {
      role: 'mimic',
      faction: 'antagonist',
      disguisedAsBotId: m.player(m.ids.amy).botId,
      disguisedName: 'amy',
      disguiseRemainingSec: 60
    });
    m.place(m.hostId, 800, 780);
    m.place(m.ids.mia, 860, 780);
    return m;
  }

  it('is sent exactly like the player it copied', () => {
    const m = disguised();
    const copy = m.seen('host').find(p => p.id !== m.hostId);
    expect(copy).toMatchObject({ id: m.ids.amy, name: 'amy', disguisedAsBotId: null, disguisedName: null });
    expect(JSON.stringify(m.snapshots.get('host'))).not.toContain(m.ids.mia);
  });

  it('gets a stand-in id when the original walks in, and can still be targeted', () => {
    const m = disguised();
    m.seen('host');
    m.place(m.ids.amy, 740 + 40, 700);
    const others = m.seen('host').filter(p => p.id !== m.hostId);
    expect(others).toHaveLength(2);
    expect(new Set(others.map(p => p.id)).size).toBe(2);
    // The mimic was seen first, so it keeps the name it was already known by.
    expect(others.find(p => p.x === 860)?.id).toBe(m.ids.amy);

    Object.assign(m.player(m.hostId), { role: 'night_guard', stunShotAvailable: true });
    for (const p of m.room.players.values()) p.spawnProtectionSec = 0;
    m.rm.actionQ('host', m.ids.amy);
    expect(m.player(m.ids.mia).alive).toBe(false);
    expect(m.player(m.ids.amy).alive).toBe(true);
  });

  it('never takes the id of the player looking at it', () => {
    const m = disguised();
    m.place(m.hostId, 180, 320);
    m.place(m.ids.amy, 800, 780);
    const list = m.seen('amy');
    expect(list.filter(p => p.id === m.ids.amy)).toHaveLength(1);
    expect(list.find(p => p.id === m.ids.amy)?.x).toBe(800);
  });

  it('does not reveal itself to its victim', () => {
    const m = disguised();
    for (const p of m.room.players.values()) p.spawnProtectionSec = 0;
    m.player(m.ids.mia).takedownCooldownSec = 0;
    expect(m.rm.actionQ('mia', m.hostId).ok).toBe(true);
    m.tick(DT);
    const hit = (id: string) => m.fx.find(f => f.socketId === id && f.fx.kind === 'takedown')?.fx;
    expect(hit('host')).toMatchObject({ victimId: m.hostId, attackerName: 'amy' });
    expect(hit('host')?.attackerId).toBeUndefined();
    expect(hit('mia')?.attackerId).toBe(m.ids.mia);
  });
});

it('keeps a removed player out of that room only', () => {
  const { rm, code } = setup();
  const first = rm.joinRoom('s1', code, 'Amy', undefined, 'browser-a');
  if (!first.ok) throw new Error(first.error);
  expect(rm.kickPlayer('host', first.data.playerId).ok).toBe(true);
  expect(rm.joinRoom('s2', code, 'Not Amy', undefined, 'browser-a').ok).toBe(false);
  expect(rm.joinRoom('s2', code, 'Nameless').ok).toBe(false);
  expect(rm.joinRoom('s3', code, 'Ben', undefined, 'browser-b').ok).toBe(true);
  const other = rm.createRoom('h2', 'Hal');
  expect(rm.joinRoom('s2', other.roomCode, 'Amy', undefined, 'browser-a').ok).toBe(true);
});
