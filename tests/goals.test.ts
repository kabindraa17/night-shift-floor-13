import { describe, expect, it } from 'vitest';
import type { HostSettings, SecretGoalKind } from '@ns13/shared';
import { GOAL_RULES, debugGiveGoal, goalFor, type GoalEntry } from '../server/src/GoalEngine';
import type { ManagedRoom, ServerPlayer } from '../server/src/serverTypes';
import { DT, MAPS, setup } from './server-helpers';

function roomIn(s: ReturnType<typeof setup>): ManagedRoom {
  const room = (s.rm as unknown as { rooms: Map<string, ManagedRoom> }).rooms.get(s.code);
  if (!room) throw new Error('no room');
  return room;
}

/** The host owns the goal under test in the Dispatch Hub; everyone else waits in the cold vault. */
function match(kind: SecretGoalKind, settings: Partial<HostSettings> = {}) {
  const s = setup({
    mapId: 'basement_b2', gameMode: 'sandbox', shiftClock: false, autoFillBots: false, visionStyle: 'classic_360',
    secretGoals: true, nightManager: true, ...settings
  });
  const names = ['amy', 'ben', 'cal', 'dee', 'eve', 'fay'] as const;
  const ids = Object.fromEntries(names.map(n => [n, s.join(n).playerId])) as Record<(typeof names)[number], string>;
  expect(s.rm.startMatch('host').ok).toBe(true);
  const room = roomIn(s);
  // The Night Manager is on only so that the flashlight can be switched off.
  room.night.manager.active = false;
  room.night.manager.dormantSec = Infinity;
  const at = (id: string): ServerPlayer => {
    const p = room.players.get(id);
    if (!p) throw new Error('no such player');
    return p;
  };
  const place = (p: ServerPlayer, x: number, y: number) => Object.assign(p, { x, y, vx: 0, vy: 0, moveX: 0, moveY: 0 });
  for (const p of room.players.values()) {
    Object.assign(p, { role: 'employee', faction: 'protagonist' });
    place(p, 180, 320);
  }
  const host = at(s.host.playerId);
  place(host, 800, 780);
  const p = {
    amy: at(ids.amy), ben: at(ids.ben), cal: at(ids.cal), dee: at(ids.dee), eve: at(ids.eve), fay: at(ids.fay)
  };
  const give = (extra: Partial<GoalEntry> = {}) => {
    const entry = debugGiveGoal(room, host, kind);
    if (!entry) throw new Error('goal not possible');
    return Object.assign(entry, extra);
  };
  const view = () => {
    const v = goalFor(room, host);
    if (!v) throw new Error('no goal');
    return v;
  };
  const hub = { id: 'dispatch_hub', name: 'Dispatch Hub' };
  const sendAway = (who: ServerPlayer) => place(who, 180, 320);
  /** The exact progress a player's screen shows after each half second. */
  const trace = (sec: number) => {
    const out: number[] = [];
    for (let t = 0; t < sec; t += 0.5) {
      s.tick(0.5);
      out.push(view().progress);
    }
    return out;
  };
  return { ...s, room, host, p, place, sendAway, give, view, hub, trace };
}

function disguiseAs(mimic: ServerPlayer, original: ServerPlayer): void {
  Object.assign(mimic, {
    role: 'mimic', faction: 'antagonist', disguisedAsBotId: original.botId, disguisedName: original.name,
    disguiseRemainingSec: 600, takedownCooldownSec: 600
  });
}

describe('handing out goals', () => {
  it('gives everyone a varied goal that fits the settings', () => {
    for (const nightManager of [true, false]) {
      const s = setup({ secretGoals: true, nightManager }, 6);
      s.rm.startMatch('host');
      const room = roomIn(s);
      const kinds = [...room.players.values()].map(p => goalFor(room, p)?.kind);
      expect(kinds).not.toContain(undefined);
      expect(new Set(kinds).size).toBe(nightManager ? 7 : 6);
      expect(kinds.includes('lights_out')).toBe(nightManager);
    }
  });

  it('sends nothing when goals are off', () => {
    const s = setup({}, 6);
    s.rm.startMatch('host');
    s.tick(1);
    expect(s.privates.get('host')?.night.goal).toBeNull();
    expect(roomIn(s).night.goals.goals.size).toBe(0);
  });
});

describe('each kind of goal', () => {
  it('alone_with needs the named player in view and nobody else', () => {
    const m = match('alone_with');
    m.give({ targetId: m.p.amy.id });
    m.tick(4);
    expect(m.view().progress).toBe(0);
    m.place(m.p.amy, 880, 780);
    m.place(m.p.ben, 800, 700);
    m.tick(4);
    expect(m.view().progress).toBe(0);
    m.sendAway(m.p.ben);
    m.tick(GOAL_RULES.SEEN_SEC + 10.5);
    expect(m.view()).toMatchObject({ progress: 10, done: true });
  });

  it('visit_room counts separate visits, not steps in the doorway', () => {
    const m = match('visit_room');
    m.give({ zone: m.hub });
    m.tick(2);
    expect(m.view().progress).toBe(0);
    for (let i = 0; i < 5; i++) {
      m.place(m.host, 680, 700);
      m.tick(1);
      m.place(m.host, 800, 700);
      m.tick(1);
    }
    expect(m.view().progress).toBe(0);
    for (let i = 1; i <= 3; i++) {
      m.place(m.host, 680, 700);
      m.tick(6);
      m.place(m.host, 800, 700);
      m.tick(1);
      expect(m.view().progress).toBe(i);
    }
    expect(m.view().done).toBe(true);
  });

  it('stand_still pauses while moving, working or elsewhere', () => {
    const m = match('stand_still');
    const entry = m.give({ zone: m.hub });
    m.tick(8.4);
    expect(m.view().progress).toBe(8);
    const before = entry.raw;
    m.host.moveX = 0.5;
    m.tick(2);
    m.host.moveX = 0;
    m.host.repairActive = true;
    expect(entry.raw - before).toBeLessThan(0.5);
    m.place(m.host, 680, 700);
    m.tick(3);
    expect(entry.raw - before).toBeLessThan(0.5);
    m.host.repairActive = false;
    m.place(m.host, 800, 700);
    m.tick(12.5);
    expect(m.view().done).toBe(true);
  });

  it('follow accepts company but not distance', () => {
    const m = match('follow');
    m.give({ targetId: m.p.amy.id });
    m.place(m.p.amy, 1080, 780);
    m.tick(10);
    expect(m.view().progress).toBe(0);
    m.place(m.p.amy, 900, 780);
    m.place(m.p.ben, 800, 700);
    m.tick(30.5);
    expect(m.view().done).toBe(true);
  });

  it('crowd needs three others in view', () => {
    const m = match('crowd');
    m.give();
    m.place(m.p.amy, 900, 780);
    m.place(m.p.ben, 800, 700);
    m.tick(5);
    expect(m.view().progress).toBe(0);
    m.place(m.p.cal, 860, 700);
    m.tick(25.5);
    expect(m.view().done).toBe(true);
  });

  it('lights_out counts only while the flashlight is off', () => {
    const m = match('lights_out');
    m.give();
    m.tick(10);
    expect(m.view().progress).toBe(0);
    m.host.lightOff = true;
    m.tick(40.5);
    expect(m.view().done).toBe(true);
  });

  it('last_to_leave needs company that left first', () => {
    const m = match('last_to_leave');
    m.give({ zone: m.hub });
    const leave = () => {
      m.place(m.host, 680, 700);
      m.tick(2);
      m.place(m.host, 800, 700);
    };
    m.tick(2);
    leave();
    expect(m.view().progress).toBe(0);
    m.place(m.p.amy, 860, 700);
    m.tick(2);
    leave();
    expect(m.view().progress).toBe(0);
    for (let i = 1; i <= 2; i++) {
      m.place(m.p.amy, 860, 700);
      m.tick(2);
      m.sendAway(m.p.amy);
      m.tick(3);
      leave();
      expect(m.view().progress).toBe(i);
    }
    expect(m.view().done).toBe(true);
  });
});

describe('what progress gives away', () => {
  it('moves in coarse steps and tells only the owner, once', () => {
    const m = match('stand_still');
    m.give({ zone: m.hub });
    // Goals are dealt at random, so amy could hold the same one. Give amy another, so a match can only be a leak.
    debugGiveGoal(m.room, m.p.amy, 'lights_out');
    const steps = new Set(m.trace(25));
    expect([...steps]).toEqual([0, 4, 8, 12, 16, 20]);
    expect(m.privates.get('host')?.night.goal?.done).toBe(true);
    expect(m.privates.get('amy')?.night.goal?.kind).toBe('lights_out');
    expect(JSON.stringify(m.privates.get('amy'))).not.toContain(m.view().text);
    expect(JSON.stringify([...m.snapshots.values(), ...m.states])).not.toContain(m.view().text);
  });

  it.each(['alone_with', 'follow'] as const)('%s treats a disguised Mimic like the player it copied', kind => {
    const run = (who: 'real' | 'mimic' | 'uncloaked') => {
      const m = match(kind);
      m.give({ targetId: m.p.amy.id });
      if (who !== 'real') disguiseAs(m.p.ben, m.p.amy);
      if (who === 'uncloaked') Object.assign(m.p.ben, { disguisedAsBotId: null, disguisedName: null });
      m.place(who === 'real' ? m.p.amy : m.p.ben, 880, 780);
      return m.trace(8);
    };
    expect(run('real').at(-1)).toBeGreaterThan(0);
    expect(run('mimic')).toEqual(run('real'));
    expect(run('uncloaked').at(-1)).toBe(0);
  });

  it('does not credit a named Mimic while it wears another face', () => {
    const m = match('follow');
    m.give({ targetId: m.p.ben.id });
    disguiseAs(m.p.ben, m.p.amy);
    m.place(m.p.ben, 880, 780);
    expect(m.trace(12).at(-1)).toBe(0);
  });

  it('lets a killer recognise a disguised ally, as their screen does', () => {
    const m = match('follow');
    m.give({ targetId: m.p.ben.id });
    m.host.faction = 'antagonist';
    disguiseAs(m.p.ben, m.p.amy);
    m.place(m.p.ben, 880, 780);
    expect(m.trace(9).at(-1)).toBe(6);
  });

  it('does not show that a Mimic and the original swapped out of sight', () => {
    const m = match('alone_with');
    const entry = m.give({ targetId: m.p.amy.id });
    disguiseAs(m.p.ben, m.p.amy);
    m.place(m.p.ben, 880, 780);
    m.tick(4);
    m.sendAway(m.p.ben);
    m.place(m.p.amy, 880, 760);
    const before = entry.raw;
    m.tick(2);
    expect(entry.raw - before).toBeCloseTo(2, 0);
  });

  it.each([
    ['behind a wall', { x: 800, y: 900 }, {}],
    ['in the dark behind the owner', { x: 1000, y: 780 }, { visionStyle: 'hybrid_flashlight' }],
    ['in a shaft', { x: 820, y: 760 }, { inShaft: true }]
  ] as const)('ignores someone %s', (_label, spot, how) => {
    const run = (lurker: boolean) => {
      const m = match('alone_with', 'visionStyle' in how ? { visionStyle: how.visionStyle } : {});
      m.give({ targetId: m.p.amy.id });
      m.host.aimAngle = Math.PI;
      m.place(m.p.amy, 800, 700);
      if (lurker) {
        m.place(m.p.ben, spot.x, spot.y);
        if ('inShaft' in how) m.p.ben.inShaftId = m.room.arena.shafts[0].id;
      }
      const trace = m.trace(8);
      // The dark case only means something while the snapshot does carry the lurker.
      const sent = m.snapshots.get('host')?.players.some(p => p.id === m.p.ben.id);
      expect(sent).toBe(lurker && 'visionStyle' in how);
      return trace;
    };
    expect(run(false).at(-1)).toBeGreaterThan(0);
    expect(run(true)).toEqual(run(false));
  });

  it('counts a crowd, and the last one out, only by who was seen', () => {
    const crowd = match('crowd', { visionStyle: 'hybrid_flashlight' });
    crowd.give();
    crowd.host.aimAngle = Math.PI;
    crowd.place(crowd.p.amy, 800, 700);
    crowd.place(crowd.p.ben, 860, 700);
    crowd.place(crowd.p.cal, 1000, 780);
    expect(crowd.trace(8).at(-1)).toBe(0);

    const last = match('last_to_leave', { visionStyle: 'hybrid_flashlight' });
    last.give({ zone: last.hub });
    last.host.aimAngle = Math.PI;
    last.place(last.p.amy, 800, 700);
    last.place(last.p.ben, 1150, 560);
    last.tick(2);
    last.sendAway(last.p.amy);
    last.tick(3);
    last.place(last.host, 680, 700);
    last.tick(2);
    expect(last.view().progress).toBe(1);
  });
});

describe('when a goal can no longer be finished', () => {
  it.each(['alone_with', 'follow'] as const)('%s keeps quiet about an unreported death', kind => {
    const m = match(kind);
    const entry = m.give({ targetId: m.p.amy.id });
    const run = () => {
      m.tick(5);
      return { view: m.view(), intel: m.privates.get('host')?.intel };
    };
    const before = run();
    m.rm.debugDownPlayer(m.code, m.p.amy.id);
    expect(run()).toEqual(before);
    m.p.amy.publiclyDead = true;
    m.tick(1);
    expect(m.room.night.goals.goals.get(m.host.id)).not.toBe(entry);
    expect(m.room.night.goals.goals.get(m.host.id)?.targetId).not.toBe(m.p.amy.id);
    expect(m.privates.get('host')?.night.goal?.text).toBe(m.view().text);
  });

  it('can still name someone whose death is unreported when it picks again', () => {
    const m = match('follow');
    for (const p of [m.p.ben, m.p.cal, m.p.dee, m.p.eve, m.p.fay]) p.alive = false;
    const named = new Set(Array.from({ length: 60 }, () => m.give().targetId));
    expect(named.size).toBe(6);
  });

  it('replaces the goal when the target leaves, and forgets the one who left', () => {
    const m = match('follow');
    m.give({ targetId: m.p.amy.id });
    m.rm.leaveRoom('amy');
    m.tick(1);
    expect(m.room.night.goals.goals.has(m.p.amy.id)).toBe(false);
    expect(m.room.night.goals.goals.get(m.host.id)?.targetId).not.toBe(m.p.amy.id);
  });

  it('keeps a finished goal finished', () => {
    const m = match('alone_with');
    m.give({ targetId: m.p.amy.id });
    m.place(m.p.amy, 880, 780);
    m.tick(11);
    const done = m.view();
    expect(done.done).toBe(true);
    m.p.amy.alive = false;
    m.p.amy.publiclyDead = true;
    m.tick(1);
    expect(m.view()).toEqual(done);
  });

  it('gives a new goal when the sandbox moves to a map without that room', () => {
    const m = match('stand_still');
    m.give({ zone: m.hub });
    expect(m.rm.handleSandboxCommand('host', { kind: 'switch_map', mapId: 'floor13' }).ok).toBe(true);
    m.tick(1);
    const zone = m.room.night.goals.goals.get(m.host.id)?.zone;
    if (zone) expect(m.room.arena.rooms.map(r => r.id)).toContain(zone.id);
    expect(m.view().text).not.toContain('Dispatch Hub');
  });
});

it('stops for the dead, on CCTV and while disconnected', () => {
  const m = match('stand_still');
  const entry = m.give({ zone: m.hub });
  for (const [key, on, off] of [['alive', false, true], ['connected', false, true], ['watchingCctv', true, false]] as const) {
    Object.assign(m.host, { [key]: on, cctvRemainingSec: 60 });
    m.tick(3);
    expect(entry.raw).toBe(0);
    Object.assign(m.host, { [key]: off });
  }
  m.tick(3);
  expect(entry.raw).toBeGreaterThan(2);
});

it('survives a reconnect', () => {
  const m = match('stand_still');
  m.give({ zone: m.hub });
  m.tick(8.5);
  const before = m.view();
  m.rm.handleDisconnect('host');
  m.tick(3);
  const back = m.rm.reconnectPlayer('host2', m.code, m.host.reconnectToken);
  expect(back.ok).toBe(true);
  m.tick(DT);
  expect(m.privates.get('host2')?.night.goal).toEqual(before);
});

describe.each(MAPS)('bot matches with every night feature on %s', mapId => {
  it('end with a goal for everyone, and rooms that still exist', () => {
    let done = 0;
    // Bots finish no goal at all in about a third of matches, so an unlucky start gets more tries.
    for (let i = 0; i < 4 || (done === 0 && i < 12); i++) {
      const s = setup(
        {
          mapId, secretGoals: true, nightManager: true, rearrange: true, evidence: true, altPunishments: true,
          discussionSec: 15, votingSec: 30
        },
        9
      );
      expect(s.rm.startMatch('host').ok).toBe(true);
      const room = roomIn(s);
      for (let t = 0; t < 1200 && room.phase !== 'ended'; t++) {
        s.tick(1);
        if (room.phase !== 'playing') continue;
        const names = new Set(room.arena.rooms.map(r => r.name));
        for (const g of room.night.goals.goals.values()) {
          if (g.zone) expect(names.has(g.zone.name)).toBe(true);
          expect(g.view.progress).toBeLessThanOrEqual(g.view.target);
        }
      }
      expect(room.phase).toBe('ended');
      expect(room.outcome?.goals.map(g => g.playerId).sort()).toEqual([...room.players.keys()].sort());
      done += room.outcome?.goals.filter(g => g.done).length ?? 0;
    }
    expect(done).toBeGreaterThan(0);
  });
});
