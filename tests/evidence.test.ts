import { describe, expect, it } from 'vitest';
import {
  NIGHT_CONSTANTS,
  SHIFT_BOT_MAP,
  type EvidenceKind,
  type NightAction,
  type RoleId
} from '@ns13/shared';
import { isReachable } from '../server/src/botNav';
import { evidenceSuspicion } from '../server/src/botEvidence';
import {
  evidencePrivateFor,
  pickupsFor,
  presentedEvidence,
  type EvidenceItem
} from '../server/src/EvidenceEngine';
import { buildMeetingView } from '../server/src/MeetingEngine';
import { downPlayer } from '../server/src/PowerEngine';
import type { ManagedRoom, ServerPlayer } from '../server/src/serverTypes';
import { couldSee } from '../server/src/Visibility';
import { MAPS, setup } from './server-helpers';

const NAMES = ['amy', 'ben', 'cat', 'dan', 'eve'];

/** Six people, amy the antagonist, everyone parked in the hub. */
function game(amyRole: RoleId = 'saboteur', settings: Parameters<typeof setup>[0] = {}) {
  const s = setup({ gameMode: 'vanilla', shiftClock: false, evidence: true, takedownCooldownSec: 15, ...settings });
  const joined = NAMES.map(n => s.join(n));
  s.rm.startMatch('host');
  s.rm.debugSetRoles(s.code, {
    [s.host.playerId]: 'employee',
    ...Object.fromEntries(joined.map((p, i) => [p.playerId, i === 0 ? amyRole : ('employee' as const)]))
  });
  const room = (s.rm as unknown as { rooms: Map<string, ManagedRoom> }).rooms.get(s.code) as ManagedRoom;
  const who = (name: string) => [...room.players.values()].find(p => p.name === name) as ServerPlayer;
  const act = (name: string, action: NightAction) => s.rm.nightAction(name === 'Hana' ? 'host' : name, action);
  const put = (name: string, x: number, y: number) =>
    s.rm.setPlayerPositionForTest(name === 'Hana' ? 'host' : name, x, y);
  const ev = () => room.night.evidence;
  /** Puts a real item straight into someone's hands. */
  const give = (name: string, over: Partial<EvidenceItem> = {}) => {
    const item: EvidenceItem = {
      id: `ev_test_${Math.random()}`,
      kind: 'badge_log',
      title: 'Badge log: Archive',
      detail: 'Last badges into Archive: ben (9s).',
      pointsTo: [who('ben').id],
      roomId: null,
      forgedBy: null,
      ...over
    };
    ev().carried.set(who(name).id, [...(ev().carried.get(who(name).id) ?? []), item]);
    return item;
  };
  const meet = () => {
    const bell = room.arena.bellPos as { x: number; y: number };
    room.emergencyCooldownSec = 0;
    who('Hana').emergencyUsesLeft = 1;
    put('Hana', bell.x, bell.y);
    const res = s.rm.meetingEmergency('host');
    expect(res.ok, res.error).toBe(true);
  };
  return { ...s, room, who, act, put, ev, give, meet };
}

const inZone = (room: ManagedRoom, id: string) => {
  const r = room.arena.rooms.find(z => z.id === id) as ManagedRoom['arena']['rooms'][number];
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, name: r.name };
};

/** Two spots inside a room that furniture will not push anyone out of. */
function standNear(room: ManagedRoom, zone: ManagedRoom['arena']['rooms'][number]) {
  const inside = (p: { x: number; y: number }) =>
    p.x > zone.x && p.x < zone.x + zone.width && p.y > zone.y && p.y < zone.y + zone.height;
  const free: Array<{ x: number; y: number }> = [];
  // Reachable spots sit on a 12px grid
  for (let x = Math.ceil(zone.x / 12) * 12; x < zone.x + zone.width; x += 12) {
    for (let y = Math.ceil(zone.y / 12) * 12; y < zone.y + zone.height; y += 12) {
      if (inside({ x, y }) && isReachable(room.arena, { x, y })) free.push({ x, y });
    }
  }
  for (const benAt of free) {
    const amyAt = free.find(p => {
      const d = Math.hypot(p.x - benAt.x, p.y - benAt.y);
      return d >= 45 && d <= 55;
    });
    if (amyAt) return { benAt, amyAt };
  }
  throw new Error(`no room to stand in ${zone.id}`);
}

describe('real evidence is true', () => {
  it('describes what happened at a takedown without naming the killer outright', () => {
    const kinds = new Set<EvidenceKind>();
    for (let i = 0; i < 40; i++) {
      const g = game();
      g.tick(0.3);
      const zones = g.room.arena.rooms.filter(r => r.kind !== 'corridor');
      const zone = zones[i % zones.length];
      const { benAt, amyAt } = standNear(g.room, zone);
      g.put('ben', benAt.x, benAt.y);
      g.tick(0.3);
      g.put('amy', amyAt.x, amyAt.y);
      g.who('amy').takedownCooldownSec = 0;
      g.who('ben').spawnProtectionSec = 0;
      g.tick(0.3);
      const before = new Set(g.ev().floor);
      const kill = g.rm.actionQ('amy', g.who('ben').id);
      expect(kill.ok, kill.error).toBe(true);
      expect(g.who('ben').alive).toBe(false);
      const items = g.ev().floor.filter(f => !before.has(f)).map(f => f.item);
      expect(items.length).toBeGreaterThanOrEqual(1);
      expect(items.length).toBeLessThanOrEqual(2);
      for (const item of items) {
        kinds.add(item.kind);
        expect(item.forgedBy).toBeNull();
        expect(item.detail).not.toMatch(/kill|took down|murder/i);
        if (item.kind === 'badge_log') {
          expect(item.detail).toContain(zone.name);
          // Only these two walked in; everyone else stayed put.
          for (const id of item.pointsTo) expect([g.who('amy').id, g.who('ben').id]).toContain(id);
        } else if (item.kind === 'footprint_cast') {
          if (item.pointsTo.length > 0) {
            expect(item.pointsTo).toHaveLength(2);
            expect(item.pointsTo).toContain(g.who('amy').id);
            expect(item.pointsTo).not.toContain(g.who('ben').id);
          } else {
            expect(item.detail).toMatch(/lead in from the [a-z-]+\.$/);
          }
        } else {
          const shown = g.room.players.get(item.pointsTo[0]) as ServerPlayer;
          expect(item.detail).toContain(SHIFT_BOT_MAP[shown.botId].colorName);
        }
      }
    }
    expect(kinds.has('badge_log')).toBe(true);
    expect(kinds.has('footprint_cast')).toBe(true);
  });

  it('gives the direction the killer walked in from', () => {
    for (let i = 0; i < 30; i++) {
      const g = game();
      const ben = g.who('ben');
      const amy = g.who('amy');
      g.ev().trails.set(amy.id, [{ x: ben.x, y: ben.y + 200 }]);
      amy.x = ben.x;
      amy.y = ben.y;
      downPlayer(g.room, ben, amy.id);
      const cast = g.ev().floor.find(f => f.item.kind === 'footprint_cast' && f.item.pointsTo.length === 0);
      if (cast) {
        expect(cast.item.detail).toContain('lead in from the south.');
        return;
      }
    }
    throw new Error('no direction clue in 30 tries');
  });

  it('counts only the people a camera could see, and nothing in a blackout', () => {
    const g = game();
    const cam = g.room.arena.cctvCameras[0];
    for (const n of ['amy', 'cat', 'dan', 'eve', 'Hana']) g.put(n, 40, 40);
    g.put('ben', cam.x, cam.y);
    g.tick(1.1);
    const still = g.ev().stills.filter(st => st.cameraId === cam.id).at(-1);
    expect(still?.seen.map(l => l.name)).toEqual(['ben']);
    g.ev().stills = [];
    g.rm.setPowerOutage(g.code, true);
    g.tick(1.1);
    expect(g.ev().stills).toEqual([]);
  });

  it('records a disguised Mimic as its disguise', () => {
    const g = game('mimic');
    g.tick(0.3);
    const amy = g.who('amy');
    const cat = g.who('cat');
    amy.disguisedAsBotId = cat.botId;
    amy.disguisedName = cat.name;
    amy.disguiseRemainingSec = 12;
    const rooms = g.room.arena.rooms.filter(r => r.kind !== 'corridor');
    const start = g.ev().roomOf.get(amy.id);
    const spot = inZone(g.room, rooms.find(r => r.id !== start)?.id ?? '');
    g.put('amy', spot.x, spot.y);
    g.put('ben', spot.x + 20, spot.y);
    g.tick(0.3);
    const seen = g.ev().entries.map(e => e.name);
    expect(seen).toContain('cat');
    expect(seen).not.toContain('amy');
    downPlayer(g.room, g.who('ben'), amy.id);
    for (const { item } of g.ev().floor) {
      expect(item.detail).not.toContain('amy');
      if (item.kind === 'footprint_cast' && item.pointsTo.length > 0) expect(item.pointsTo).toContain(cat.id);
    }
  });

  it('points at no bot when the Night Manager did it', () => {
    for (let i = 0; i < 25; i++) {
      const g = game();
      g.tick(1.2);
      downPlayer(g.room, g.who('ben'), NIGHT_CONSTANTS.MANAGER_KILLER_ID);
      expect(g.ev().floor.length).toBeGreaterThan(0);
      for (const { item } of g.ev().floor) {
        for (const id of item.pointsTo) expect(id).toBe(g.who('ben').id);
        if (item.kind === 'footprint_cast') expect(item.detail).toContain('match nobody on this shift');
      }
    }
  });

  it('logs no badge for someone climbing out of a shaft', () => {
    const g = game();
    g.tick(0.3);
    const amy = g.who('amy');
    const shaft = g.room.arena.shafts[0];
    amy.inShaftId = shaft.id;
    g.put('amy', shaft.x, shaft.y);
    g.tick(0.3);
    amy.inShaftId = null;
    g.tick(0.6);
    expect(g.ev().entries.some(e => e.playerId === amy.id)).toBe(false);
  });
});

describe.each(MAPS)('placement on %s', mapId => {
  it('leaves evidence only where a player can walk', () => {
    const g = game('saboteur', { mapId });
    for (const zone of g.room.arena.rooms) {
      const ben = g.who('ben');
      Object.assign(ben, { alive: true, x: zone.x + zone.width / 2, y: zone.y + zone.height / 2 });
      downPlayer(g.room, ben, NIGHT_CONSTANTS.MANAGER_KILLER_ID);
      for (const f of g.ev().floor) {
        expect(isReachable(g.room.arena, f), `${zone.id} ${f.x},${f.y}`).toBe(true);
        const inside = g.room.arena.props.some(
          p => p.solid && f.x > p.x && f.x < p.x + p.width && f.y > p.y && f.y < p.y + p.height
        );
        expect(inside).toBe(false);
      }
    }
  });
});

describe('collecting', () => {
  const drop = (g: ReturnType<typeof game>, n: number) => {
    const at = g.who('cat');
    g.ev().floor = [];
    for (let i = 0; i < n; i++) {
      g.give('cat');
    }
    const items = g.ev().carried.get(at.id) ?? [];
    g.ev().carried.delete(at.id);
    g.ev().floor = items.map(item => ({ item, x: at.x, y: at.y }));
    return g.ev().floor.map(f => f.item.id);
  };

  it('checks range, carry limit, state and malformed input', () => {
    const g = game();
    const ids = drop(g, 3);
    const cat = g.who('cat');
    expect(g.act('cat', { kind: 'evidence_collect', id: ids[0] }).ok).toBe(true);
    expect(g.act('cat', { kind: 'evidence_collect', id: ids[0] }).ok).toBe(false);
    expect(g.act('cat', { kind: 'evidence_collect', id: ids[1] }).ok).toBe(true);
    expect(g.act('cat', { kind: 'evidence_collect', id: ids[2] }).ok).toBe(false);
    expect(evidencePrivateFor(g.room, cat).carried).toHaveLength(NIGHT_CONSTANTS.EVIDENCE_CARRY_MAX);

    const dan = g.who('dan');
    g.put('dan', cat.x + NIGHT_CONSTANTS.EVIDENCE_PICKUP_RADIUS + 5, cat.y);
    expect(g.act('dan', { kind: 'evidence_collect', id: ids[2] }).ok).toBe(false);
    g.put('dan', cat.x, cat.y);
    dan.inShaftId = g.room.arena.shafts[0].id;
    expect(g.act('dan', { kind: 'evidence_collect', id: ids[2] }).ok).toBe(false);
    dan.inShaftId = null;
    dan.alive = false;
    expect(g.act('dan', { kind: 'evidence_collect', id: ids[2] }).ok).toBe(false);
    dan.alive = true;

    const bad = [
      { kind: 'evidence_collect' },
      { kind: 'evidence_collect', id: 5 },
      { kind: 'evidence_present', id: null },
      { kind: 'evidence_destroy', id: {} },
      { kind: 'evidence_forge', evidence: 'constructor', targetId: g.who('ben').id },
      { kind: 'evidence_forge', evidence: 'badge_log', targetId: ['x'] }
    ] as unknown as NightAction[];
    for (const action of bad) expect(g.act('amy', action).ok).toBe(false);
    expect(evidencePrivateFor(g.room, g.who('amy')).forgeLeft).toBe(1);
  });

  it('does nothing while the setting is off', () => {
    const g = game('saboteur', { evidence: false });
    g.tick(40);
    downPlayer(g.room, g.who('ben'), g.who('amy').id);
    expect(g.ev().floor).toEqual([]);
    expect(g.act('amy', { kind: 'evidence_forge', evidence: 'badge_log', targetId: g.who('cat').id }).ok).toBe(false);
    expect(evidencePrivateFor(g.room, g.who('amy'))).toEqual({ carried: [], forgeLeft: 0, destroyLeft: 0 });
  });

  it('shows pickups only in range and line of sight', () => {
    const g = game();
    drop(g, 1);
    const f = g.ev().floor[0];
    const walls = g.room.arena.walls;
    const dan = g.who('dan');
    let seen = 0;
    let hidden = 0;
    for (const wp of g.room.arena.botWaypoints) {
      Object.assign(dan, { x: wp.x, y: wp.y });
      const expected = couldSee(g.room, dan, { x: f.x, y: f.y }, walls);
      expect(pickupsFor(g.room, dan).length === 1).toBe(expected);
      if (expected) seen++;
      else hidden++;
    }
    expect(seen).toBeGreaterThan(0);
    expect(hidden).toBeGreaterThan(0);
  });
});

describe('forging and destroying', () => {
  it.each(['badge_log', 'cctv_still', 'footprint_cast'] as const)('hides that a %s is forged from everyone else', kind => {
    const g = game();
    // A second antagonist, so the match goes on after amy is gone.
    g.rm.debugSetRoles(g.code, { [g.who('eve').id]: 'saboteur' });
    const ben = g.who('ben');
    expect(g.act('amy', { kind: 'evidence_forge', evidence: kind, targetId: ben.id }).ok).toBe(true);
    const mine = evidencePrivateFor(g.room, g.who('amy')).carried[0];
    expect(mine.forgedByMe).toBe(true);
    const pointer = kind === 'cctv_still' ? SHIFT_BOT_MAP[ben.botId].colorName : 'ben';
    expect(mine.detail).toContain(pointer);
    const wording = {
      badge_log: /^Last badges into .+: .+ \(\d+s\)\.$/,
      cctv_still: /^\d (person|people) near .+ at \d+s\. (They|One) wore .+\.$/,
      footprint_cast: /^Tracks found in .+ at \d+s match .+ or .+\.$/
    }[kind];
    expect(mine.detail).toMatch(wording);

    // On the floor, then in an innocent player's hands, then on the table.
    downPlayer(g.room, g.who('amy'), g.who('Hana').id);
    const lying = g.ev().floor.find(f => f.item.id === mine.id);
    if (!lying) throw new Error('forgery was not dropped');
    g.put('cat', lying.x, lying.y);
    const view = pickupsFor(g.room, g.who('cat')).find(p => p.id === mine.id);
    expect(Object.keys(view ?? {}).sort()).toEqual(['id', 'kind', 'x', 'y']);
    expect(g.act('cat', { kind: 'evidence_collect', id: mine.id }).ok).toBe(true);
    expect(evidencePrivateFor(g.room, g.who('cat')).carried).toEqual([{ ...mine, forgedByMe: false }]);
    g.tick(0.3);

    g.give('dan');
    g.meet();
    expect(g.act('cat', { kind: 'evidence_present', id: mine.id }).ok).toBe(true);
    const real = g.ev().carried.get(g.who('dan').id)?.[0] as EvidenceItem;
    expect(g.act('dan', { kind: 'evidence_present', id: real.id }).ok).toBe(true);
    const [forged, genuine] = presentedEvidence(g.room);
    expect(Object.keys(forged)).toEqual(Object.keys(genuine));
    g.tick(0.3);
    for (const p of g.room.players.values()) {
      const sent = JSON.stringify([
        buildMeetingView(g.room, p),
        g.snapshots.get(p.socketId ?? ''),
        g.privates.get(p.socketId ?? ''),
        g.states
      ]);
      expect(sent).not.toMatch(/"forgedByMe":true|forgedBy"|FORGED|pointsTo/);
    }
  });

  it('is limited per match, to antagonists, and to living targets', () => {
    const g = game();
    const ben = g.who('ben').id;
    const forge: NightAction = { kind: 'evidence_forge', evidence: 'badge_log', targetId: ben };
    expect(g.act('cat', forge).ok).toBe(false);
    expect(g.act('amy', { ...forge, targetId: g.who('amy').id }).ok).toBe(false);
    g.who('dan').publiclyDead = true;
    expect(g.act('amy', { ...forge, targetId: g.who('dan').id }).ok).toBe(false);
    g.give('amy');
    const spare = g.give('amy');
    expect(g.act('amy', forge).ok).toBe(false);
    expect(g.act('amy', { kind: 'evidence_destroy', id: spare.id }).ok).toBe(true);
    expect(g.act('amy', forge).ok).toBe(true);
    expect(g.act('amy', forge).ok).toBe(false);

    const [first, second] = evidencePrivateFor(g.room, g.who('amy')).carried;
    expect(g.act('cat', { kind: 'evidence_destroy', id: first.id }).ok).toBe(false);
    expect(g.act('amy', { kind: 'evidence_destroy', id: first.id }).ok).toBe(true);
    expect(g.act('amy', { kind: 'evidence_destroy', id: second.id }).ok).toBe(false);
    expect(evidencePrivateFor(g.room, g.who('amy'))).toMatchObject({ forgeLeft: 0, destroyLeft: 0 });
  });

  it('frames the player picked from the roster, even while a Mimic wears their face', () => {
    const g = game();
    const [ben, eve] = [g.who('ben'), g.who('eve')];
    g.rm.debugSetRoles(g.code, { [eve.id]: 'mimic' });
    Object.assign(eve, { disguisedAsBotId: ben.botId, disguisedName: 'ben', disguiseRemainingSec: 12 });
    const amy = g.who('amy');
    g.put('ben', 40, 40);
    g.put('eve', amy.x + 40, amy.y);
    g.tick(0.1);
    const listed = g.states.at(-1)?.players.find(p => p.name === 'ben');
    expect(g.act('amy', { kind: 'evidence_forge', evidence: 'badge_log', targetId: listed?.id ?? '' }).ok).toBe(true);
    const forged = g.ev().carried.get(amy.id)?.[0];
    expect(forged?.pointsTo).toContain(ben.id);
    expect(forged?.pointsTo).not.toContain(eve.id);
    expect(g.act('amy', { kind: 'evidence_forge', evidence: 'badge_log', targetId: `${ben.id}~1` }).ok).toBe(false);
  });

  it('is refused while suspended', () => {
    const g = game();
    g.room.night.punish.suspendedId = g.who('amy').id;
    expect(g.act('amy', { kind: 'evidence_forge', evidence: 'badge_log', targetId: g.who('ben').id })).toEqual({
      ok: false,
      error: 'You are suspended.'
    });
  });

  it("clears the floor with the Cleaner's Sweep Scene", () => {
    const g = game('cleaner');
    const [amy, ben] = [g.who('amy'), g.who('ben')];
    downPlayer(g.room, ben, amy.id);
    expect(g.ev().floor.length).toBeGreaterThan(0);
    Object.assign(amy, { x: ben.x, y: ben.y, primaryCooldownSec: 0, primaryCharges: 1 });
    expect(g.rm.actionPrimary('amy').ok).toBe(true);
    expect(g.ev().floor).toEqual([]);
  });

  it('reveals forgeries in the timeline only at the end', () => {
    const g = game();
    g.act('amy', { kind: 'evidence_forge', evidence: 'badge_log', targetId: g.who('ben').id });
    g.meet();
    const { id } = evidencePrivateFor(g.room, g.who('amy')).carried[0];
    g.act('amy', { kind: 'evidence_present', id });
    g.tick(0.2);
    expect(JSON.stringify([...g.snapshots.values(), ...g.privates.values(), ...g.states])).not.toContain('FORGED');
    g.room.phase = 'playing';
    g.room.meeting = null;
    downPlayer(g.room, g.who('amy'), g.who('Hana').id);
    g.tick(0.1);
    const texts = g.debug().outcome?.timeline.filter(t => t.kind === 'evidence').map(t => t.text) ?? [];
    expect(texts[0]).toBe('amy forged a badge log against ben.');
    expect(texts[1]).toMatch(/^amy showed a FORGED badge log: /);
  });
});

describe('dropping and meetings', () => {
  it('drops carried items on a takedown, a removal and a vote', () => {
    const g = game();
    g.tick(0.3);
    const cat = g.who('cat');
    const item = g.give('cat');
    downPlayer(g.room, cat, g.who('amy').id);
    const lying = g.ev().floor.find(f => f.item.id === item.id);
    expect(Math.hypot((lying?.x ?? 0) - cat.x, (lying?.y ?? 0) - cat.y)).toBeLessThanOrEqual(135);
    expect(evidencePrivateFor(g.room, cat).carried).toEqual([]);

    const left = g.give('dan');
    g.rm.leaveRoom('dan');
    g.tick(0.1);
    expect(g.ev().floor.some(f => f.item.id === left.id)).toBe(true);

    const voted = g.give('eve');
    g.who('eve').alive = false;
    g.tick(0.1);
    expect(g.ev().floor.some(f => f.item.id === voted.id)).toBe(true);
  });

  it('shows an item to all once, only in a meeting, and starts the next one empty', () => {
    const g = game();
    const item = g.give('cat');
    expect(g.act('cat', { kind: 'evidence_present', id: item.id }).ok).toBe(false);
    g.meet();
    g.tick(0.1);
    if (g.room.meeting) g.room.meeting.dirty = false;
    expect(g.act('dan', { kind: 'evidence_present', id: item.id }).ok).toBe(false);
    expect(g.act('cat', { kind: 'evidence_present', id: item.id }).ok).toBe(true);
    expect(g.act('cat', { kind: 'evidence_present', id: item.id }).ok).toBe(false);
    for (const p of g.room.players.values()) {
      expect(buildMeetingView(g.room, p)?.evidence).toEqual([
        {
          id: item.id,
          kind: 'badge_log',
          title: item.title,
          detail: item.detail,
          presenterId: g.who('cat').id,
          presenterName: 'cat'
        }
      ]);
    }
    expect(evidencePrivateFor(g.room, g.who('cat')).carried).toEqual([]);

    g.tick(35);
    for (const n of ['host', ...NAMES]) g.rm.meetingVote(n, 'skip');
    g.tick(8);
    expect(g.room.phase).toBe('playing');
    expect(presentedEvidence(g.room)).toEqual([]);
    g.meet();
    expect(buildMeetingView(g.room, g.who('cat'))?.evidence).toEqual([]);
  });

  it('sways bots, but never enough to eject on evidence alone', () => {
    const g = game();
    const ben = g.who('ben').id;
    for (const n of ['cat', 'dan', 'eve', 'Hana']) {
      g.give(n, { kind: 'footprint_cast', roomId: 'x' });
      g.give(n, { kind: 'footprint_cast', roomId: 'x' });
    }
    g.meet();
    if (g.room.meeting) g.room.meeting.reportedBodyRoomId = 'x';
    for (const n of ['cat', 'dan', 'eve', 'Hana']) {
      for (const i of [...(g.ev().carried.get(g.who(n).id) ?? [])]) g.act(n, { kind: 'evidence_present', id: i.id });
    }
    const weight = evidenceSuspicion(g.room, g.who('cat'), new Set()).get(ben) ?? 0;
    expect(weight).toBeGreaterThan(1);
    expect(weight).toBeLessThan(3);
  });
});

it('bot matches with evidence finish, and bots use it', () => {
  const texts: string[] = [];
  for (const mapId of MAPS) {
    for (let i = 0; i < 3; i++) {
      const s = setup({ mapId, evidence: true, votingSec: 30, discussionSec: 15 }, 9);
      s.rm.startMatch('host');
      for (let t = 0; t < 1200 && s.debug().phase !== 'ended'; t++) s.tick(1);
      expect(s.debug().phase).toBe('ended');
      texts.push(...(s.debug().outcome?.timeline ?? []).filter(e => e.kind === 'evidence').map(e => e.text));
    }
  }
  expect(texts.some(t => t.includes(' showed a '))).toBe(true);
  expect(texts.some(t => t.includes(' forged a ') || t.includes(' destroyed a '))).toBe(true);
}, 60_000);
