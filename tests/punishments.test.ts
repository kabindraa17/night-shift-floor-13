import { describe, expect, it } from 'vitest';
import {
  NIGHT_CONSTANTS,
  PLAYER_RADIUS,
  resolveCirclePropCollisions,
  resolveCircleWallCollisions,
  segmentClearance,
  stepCircleMovement,
  type PunishmentKind,
  type RoleId,
  type RoomSnapshot,
  type Vec2,
  type WallSegment
} from '@ns13/shared';
import { SnapshotInterpolator } from '../client/src/engine/Interpolator';
import { castVote, finishVoting, startMeeting } from '../server/src/MeetingEngine';
import { toggleShaft, usePrimary, useQ } from '../server/src/PowerEngine';
import {
  cuffPartner,
  enforceCuffs,
  handcuffPlayer,
  isSuspended,
  pickPunishment,
  punishmentViewFor,
  suspendPlayer
} from '../server/src/PunishmentEngine';
import { triggerSabotage } from '../server/src/SabotageEngine';
import type { ManagedRoom, ServerPlayer } from '../server/src/serverTypes';
import { evaluateWinCondition } from '../server/src/WinChecker';
import { DT, MAPS, setup } from './server-helpers';

const L = NIGHT_CONSTANTS.CUFF_LENGTH;
type Settings = Parameters<typeof setup>[0];

function roomOf(s: ReturnType<typeof setup>): ManagedRoom {
  const room = (s.rm as unknown as { rooms: Map<string, ManagedRoom> }).rooms.get(s.code);
  if (!room) throw new Error('room is gone');
  return room;
}

/** Seven humans; amy is the Mimic and everyone else an Employee. */
function match(settings: Settings = {}, roles: Record<string, RoleId> = {}) {
  const s = setup({ altPunishments: true, gameMode: 'vanilla', shiftClock: false, mapId: 'floor13', ...settings });
  const names = ['amy', 'ben', 'cat', 'dan', 'eve', 'fay'];
  const ids: Record<string, string> = { host: s.host.playerId };
  for (const n of names) ids[n] = s.join(n).playerId;
  s.rm.startMatch('host');
  const all: Record<string, RoleId> = { amy: 'mimic', ...roles };
  s.rm.debugSetRoles(s.code, Object.fromEntries(Object.keys(ids).map(n => [ids[n], all[n] ?? 'employee'])));
  const room = roomOf(s);
  const p = (n: string): ServerPlayer => {
    const found = room.players.get(ids[n]);
    if (!found) throw new Error(n);
    return found;
  };
  /** Holds a vote and stops at the reveal. */
  const vote = (votes: Array<[voter: string, target: string, how?: PunishmentKind]>) => {
    startMeeting(room, 'emergency', p('host'), null);
    if (!room.meeting) throw new Error('no meeting');
    room.meeting.stage = 'voting';
    for (const [voter, target, how] of votes) {
      expect(castVote(room, p(voter), ids[target] ?? 'skip', how).ok).toBe(true);
    }
    finishVoting(room);
    if (!room.meeting.result) throw new Error('no result');
    return room.meeting.result;
  };
  const kill = (...who: string[]) => who.forEach(n => s.rm.debugDownPlayer(s.code, ids[n], false));
  const gap = (a: string, b: string) => Math.hypot(p(a).x - p(b).x, p(a).y - p(b).y);
  const cuff = (a: string, b: string) => {
    handcuffPlayer(room, p(a), [{ targetId: ids[b], count: 1 }]);
    room.lockdownWalls = [];
  };
  return { ...s, ids, room, p, vote, kill, gap, cuff };
}

/** The most open waypoint, so that nothing is in the way for 200px either side. */
function openSpot(room: ManagedRoom) {
  const { walls, props, width, height } = room.arena;
  for (const w of room.arena.botWaypoints) {
    let ok = true;
    for (let dx = -200; dx <= 200 && ok; dx += 10) ok = isFree(room, w.x + dx, w.y);
    if (ok) return w;
  }
  throw new Error(`no open spot in ${walls.length}/${props.length}/${width}/${height}`);
}

function overlapAt(room: ManagedRoom, x: number, y: number): number {
  const { props, width, height } = room.arena;
  const walls = [...room.arena.walls, ...room.lockdownWalls];
  const a = resolveCircleWallCollisions(x, y, PLAYER_RADIUS, walls, width, height);
  const b = resolveCirclePropCollisions(x, y, PLAYER_RADIUS, props);
  return Math.max(Math.hypot(a.x - x, a.y - y), Math.hypot(b.x - x, b.y - y));
}

const isFree = (room: ManagedRoom, x: number, y: number): boolean => overlapAt(room, x, y) < 1;

function segmentCrosses(a: Vec2, b: Vec2, walls: readonly WallSegment[]): boolean {
  return segmentClearance(a.x, a.y, b.x, b.y, walls) === 0;
}

describe('choosing the punishment', () => {
  it('takes the most common choice and gives ties to the mildest', () => {
    expect(pickPunishment({ eject: 2, suspend: 1, handcuff: 1 })).toBe('eject');
    expect(pickPunishment({ eject: 1, suspend: 0, handcuff: 1 })).toBe('handcuff');
    expect(pickPunishment({ eject: 1, suspend: 1, handcuff: 1 })).toBe('suspend');
  });

  it('counts only the voters for the punished player', () => {
    const m = match();
    const res = m.vote([
      ['host', 'amy', 'suspend'], ['ben', 'amy', 'suspend'], ['cat', 'amy', 'eject'],
      ['dan', 'ben', 'eject'], ['eve', 'ben', 'eject']
    ]);
    expect(res).toMatchObject({
      reason: 'suspended', ejectedId: null, punishedNames: ['amy'], punishmentVotes: { suspend: 2, eject: 1, handcuff: 0 }
    });
    expect(m.p('amy').alive).toBe(true);
    expect(res.revealText).toBe('amy is suspended until the next meeting.');
    expect(m.room.log.timeline.map(t => t.kind)).toContain('suspended');
  });

  it('does nothing on a tie or a skip', () => {
    for (const votes of [
      [['host', 'amy', 'suspend'], ['ben', 'cat', 'handcuff']],
      [['host', 'skip'], ['ben', 'skip'], ['cat', 'amy', 'suspend']]
    ] as Array<Array<[string, string, PunishmentKind?]>>) {
      const m = match();
      expect(['tie', 'skipped']).toContain(m.vote(votes).reason);
      expect(m.room.night.punish).toEqual({ suspendedId: null, cuffs: null });
    }
  });

  it('always ejects when the setting is off or the choice is not a real one', () => {
    const off = match({ altPunishments: false });
    expect(off.vote([['host', 'amy', 'suspend']])).toMatchObject({ reason: 'ejected', punishmentVotes: null });
    const bogus = match();
    expect(bogus.vote([['host', 'amy', 'banish' as PunishmentKind]]).reason).toBe('ejected');
  });

  it('falls back to ejecting with three or fewer alive', () => {
    const four = match();
    four.kill('dan', 'eve', 'fay');
    expect(four.vote([['host', 'amy', 'handcuff']]).reason).toBe('handcuffed');
    const three = match();
    three.kill('cat', 'dan', 'eve', 'fay');
    const res = three.vote([['host', 'amy', 'handcuff']]);
    expect(res).toMatchObject({ reason: 'ejected', ejectedName: 'amy' });
    expect(res.revealText).toMatch(/^Too few crew left/);
  });

  it('never lets the Scapegoat win by suspension', () => {
    const m = match({}, { ben: 'scapegoat' });
    m.vote([['host', 'ben', 'suspend']]);
    m.tick(8);
    expect(m.room.phase).toBe('playing');
    expect(evaluateWinCondition(m.room)).toBeNull();
  });
});

describe('suspension', () => {
  it('blocks every ability at engine level, but not tasks, movement, reports or votes', () => {
    const m = match({}, { ben: 'security_lead' });
    const amy = m.p('amy');
    suspendPlayer(m.room, amy);
    const shaft = m.room.arena.shafts[0];
    Object.assign(amy, { x: shaft.x, y: shaft.y });
    m.room.elapsedSec = 200;
    expect(useQ(m.room, amy).error).toMatch(/suspended/);
    expect(usePrimary(m.room, amy).error).toMatch(/suspended/);
    expect(toggleShaft(m.room, amy).error).toMatch(/suspended/);
    expect(triggerSabotage(m.room, amy, 'power', undefined, () => {}).error).toMatch(/suspended/);

    suspendPlayer(m.room, m.p('ben'));
    expect(m.rm.openCctv('ben', 'portable').error).toMatch(/suspended/);
    const task = m.p('ben').tasks.find(t => !t.completed);
    const node = m.room.arena.taskNodes.find(n => n.id === task?.nodeIds[task.stepIndex]);
    if (!node) throw new Error('no task');
    m.rm.setPlayerPositionForTest('ben', node.x, node.y);
    expect(m.rm.taskStart('ben', node.id).ok).toBe(true);
    m.kill('cat');
    m.room.bodies.push({
      id: 'b', victimId: m.ids.cat, victimBotId: m.p('cat').botId, victimName: 'cat',
      x: node.x, y: node.y, atSec: 0, killerId: 'debug'
    });
    expect(m.rm.meetingReport('ben').ok).toBe(true);
    expect(isSuspended(m.room, m.ids.ben)).toBe(false);
  });
});

describe('handcuffs', () => {
  it('pairs with the runner-up, or with any other living player', () => {
    const m = match();
    const res = m.vote([['host', 'amy', 'handcuff'], ['ben', 'amy', 'handcuff'], ['cat', 'dan', 'eject'], ['eve', 'skip']]);
    expect(res).toMatchObject({ reason: 'handcuffed', punishedNames: ['amy', 'dan'] });
    expect(res.revealText).not.toMatch(/mimic|antagonist/i);
    m.tick(8);
    expect(m.gap('amy', 'dan')).toBeLessThanOrEqual(75);
    expect(isFree(m.room, m.p('dan').x, m.p('dan').y)).toBe(true);
    expect(m.privates.get('dan')?.night.cuffedToName).toBe('amy');

    const alone = match();
    alone.vote([['host', 'amy', 'handcuff']]);
    const partner = cuffPartner(alone.room, alone.ids.amy);
    expect(partner?.alive).toBe(true);
    expect(partner?.id).not.toBe(alone.ids.amy);
  });

  it('shares the pull fairly and settles without jitter', () => {
    const m = match();
    const spot = openSpot(m.room);
    const [amy, ben] = [m.p('amy'), m.p('ben')];
    Object.assign(amy, { x: spot.x - 60, y: spot.y });
    Object.assign(ben, { x: spot.x + 40, y: spot.y });
    m.cuff('amy', 'ben');
    amy.moveX = -1;
    m.tick(0.5);
    expect(m.gap('amy', 'ben')).toBeLessThanOrEqual(L + 0.5);
    expect(ben.x).toBeLessThan(spot.x + 20);

    ben.moveX = 1;
    m.tick(0.5);
    const held = { a: amy.x, b: ben.x };
    m.tick(1);
    expect(Math.abs(amy.x - held.a)).toBeLessThan(0.5);
    expect(Math.abs(ben.x - held.b)).toBeLessThan(0.5);
  });

  it.each(MAPS)('never pushes anyone into a wall, a prop or a lockdown door on %s', mapId => {
    const m = match({ mapId });
    const [amy, ben] = [m.p('amy'), m.p('ben')];
    Object.assign(ben, { x: amy.x, y: amy.y });
    m.cuff('amy', 'ben');
    const { width, height, props } = m.room.arena;
    let pulls = 0;
    for (let i = 0; i < 1500; i++) {
      const walls = [...m.room.arena.walls, ...m.room.lockdownWalls];
      const before = [amy, ben].map(q => {
        if (i % 10 === 0) {
          const angle = Math.random() * Math.PI * 2;
          Object.assign(q, { moveX: Math.cos(angle), moveY: Math.sin(angle) });
        }
        // Walking alone can already squeeze between furniture and a wall, so compare with that.
        Object.assign(q, stepCircleMovement(q.x, q.y, q.moveX, q.moveY, DT, walls, width, height, undefined, undefined, props));
        return { x: q.x, y: q.y, overlap: overlapAt(m.room, q.x, q.y) };
      });
      const wide = m.gap('amy', 'ben');
      enforceCuffs(m.room);
      [amy, ben].forEach((q, k) => {
        if (q.x === before[k].x && q.y === before[k].y) return;
        pulls += 1;
        expect(overlapAt(m.room, q.x, q.y), `${q.x},${q.y}`).toBeLessThanOrEqual(Math.max(0.5, before[k].overlap));
        expect(segmentCrosses(before[k], q, walls)).toBe(false);
      });
      expect(m.gap('amy', 'ben')).toBeLessThanOrEqual(Math.max(wide, L) + 0.01);
      if (i === 750) triggerSabotage(m.room, amy, 'lockdown', m.room.arena.rooms[0].id, () => {}, true);
    }
    expect(pulls).toBeGreaterThan(50);
    expect(m.gap('amy', 'ben')).toBeLessThan(L * 2);
  });

  it('lets a busy partner finish, then pulls them away', () => {
    const m = match();
    const [amy, ben] = [m.p('amy'), m.p('ben')];
    const spot = openSpot(m.room);
    Object.assign(amy, { x: spot.x - 60, y: spot.y });
    Object.assign(ben, { x: spot.x + 45, y: spot.y });
    m.cuff('amy', 'ben');
    ben.watchingCctv = true;
    ben.cctvSource = 'desk';
    ben.cctvRemainingSec = 60;
    m.room.arena = { ...m.room.arena, cctvDeskPos: { x: ben.x, y: ben.y } };
    amy.moveX = -1;
    m.tick(4);
    expect(ben).toMatchObject({ watchingCctv: true, x: spot.x + 45 });
    expect(m.gap('amy', 'ben')).toBeLessThanOrEqual(L + 0.5);
    m.tick(3);
    expect(ben.watchingCctv).toBe(false);
    expect(ben.x).toBeLessThan(spot.x + 40);
  });

  it('drags a disconnected partner along', () => {
    const m = match();
    const spot = openSpot(m.room);
    const [amy, ben] = [m.p('amy'), m.p('ben')];
    Object.assign(amy, { x: spot.x, y: spot.y });
    Object.assign(ben, { x: spot.x + 100, y: spot.y });
    m.cuff('amy', 'ben');
    ben.connected = false;
    amy.moveX = -1;
    m.tick(0.6);
    expect(amy.x).toBeLessThan(spot.x - 130);
    expect(m.gap('amy', 'ben')).toBeLessThanOrEqual(L + 0.5);
  });

  it('leads someone standing still around corners', () => {
    const m = match();
    const [amy, ben] = [m.p('amy'), m.p('ben')];
    const { walls, props, width, height } = m.room.arena;
    m.cuff('amy', 'ben');
    let worst = 0;
    for (const goal of m.room.arena.botWaypoints.slice(0, 25)) {
      Object.assign(amy, { x: goal.x, y: goal.y, moveX: 0, moveY: 0 });
      Object.assign(ben, { x: goal.x, y: goal.y });
      enforceCuffs(m.room);
      const target = m.room.arena.botWaypoints.find(w => {
        const d = Math.hypot(w.x - goal.x, w.y - goal.y);
        return d > 250 && d < 500;
      });
      if (!target) continue;
      for (let t = 0; t < 200; t++) {
        const d = Math.hypot(target.x - amy.x, target.y - amy.y);
        if (d < 20) break;
        amy.moveX = (target.x - amy.x) / d;
        amy.moveY = (target.y - amy.y) / d;
        const next = stepCircleMovement(amy.x, amy.y, amy.moveX, amy.moveY, DT, walls, width, height, undefined, undefined, props);
        amy.x = next.x;
        amy.y = next.y;
        enforceCuffs(m.room);
        worst = Math.max(worst, m.gap('amy', 'ben'));
      }
    }
    expect(worst).toBeLessThan(L * 2.5);
  });

  it('blocks shafts and disguises, and ends when a killer takes down their partner', () => {
    const m = match();
    m.cuff('amy', 'ben');
    const [amy, ben] = [m.p('amy'), m.p('ben')];
    const shaft = m.room.arena.shafts[0];
    Object.assign(amy, { x: shaft.x, y: shaft.y, takedownCooldownSec: 0 });
    Object.assign(ben, { x: shaft.x, y: shaft.y, spawnProtectionSec: 0 });
    expect(toggleShaft(m.room, amy).error).toMatch(/handcuffed/);
    expect(usePrimary(m.room, amy, undefined, m.ids.ben).error).toMatch(/handcuffed/);
    expect(useQ(m.room, amy, m.ids.ben).ok).toBe(true);
    expect(cuffPartner(m.room, m.ids.amy)).toBeNull();
    expect(m.room.night.punish.cuffs).toBeNull();
  });

  it('ends when a partner leaves, at the next meeting, or for a meltdown with three left', () => {
    const left = match();
    left.cuff('amy', 'ben');
    left.rm.leaveRoom('ben');
    left.tick(0.1);
    expect(left.room.night.punish.cuffs).toBeNull();

    const next = match();
    next.cuff('amy', 'ben');
    startMeeting(next.room, 'emergency', next.p('host'), null);
    expect(next.room.night.punish.cuffs).toBeNull();

    const few = match();
    few.cuff('host', 'ben');
    few.kill('cat', 'dan', 'eve', 'fay');
    triggerSabotage(few.room, few.p('amy'), 'meltdown', undefined, () => {}, true);
    few.tick(0.1);
    expect(few.room.night.punish.cuffs).toBeNull();
  });
});

describe('what others are told', () => {
  it('names the pair to everyone but only sends positions that can be seen', () => {
    const m = match();
    const spot = openSpot(m.room);
    m.cuff('amy', 'ben');
    Object.assign(m.p('amy'), { x: spot.x - 40, y: spot.y });
    Object.assign(m.p('ben'), { x: spot.x + 40, y: spot.y });
    const [cat, dan] = [m.p('cat'), m.p('dan')];
    Object.assign(cat, { x: spot.x, y: spot.y });
    const far = m.room.arena.botWaypoints.find(w => Math.hypot(w.x - spot.x, w.y - spot.y) > 700);
    if (!far) throw new Error('map too small');
    Object.assign(dan, { x: far.x, y: far.y });

    expect(punishmentViewFor(m.room, dan)).toMatchObject({ cuffed: [{ name: 'amy' }, { name: 'ben' }], cuffLink: null });
    expect(punishmentViewFor(m.room, cat).cuffLink).not.toBeNull();
    expect(punishmentViewFor(m.room, m.p('ben')).cuffLink?.a.x).toBeCloseTo(spot.x + 40, 0);
    dan.alive = false;
    expect(punishmentViewFor(m.room, dan).cuffLink).not.toBeNull();
    dan.alive = true;

    // A wall right beside ben hides him: the chain sent must stop short of where he stands.
    const wallX = spot.x + 20;
    m.room.lockdownWalls = [{ x1: wallX, y1: spot.y - 300, x2: wallX, y2: spot.y + 300, kind: 'SOLID' }];
    const link = punishmentViewFor(m.room, cat).cuffLink;
    expect(link).not.toBeNull();
    expect(Math.max(link?.a.x ?? 0, link?.b.x ?? 0)).toBeLessThanOrEqual(wallX + 1);
  });
});

it('predicts the pull on the client, so corrections stay small', () => {
  const m = match();
  const spot = openSpot(m.room);
  const [amy, ben] = [m.p('amy'), m.p('ben')];
  Object.assign(amy, { x: spot.x + 60, y: spot.y });
  Object.assign(ben, { x: spot.x + 150, y: spot.y });
  m.cuff('amy', 'ben');
  m.tick(DT);
  const client = new SnapshotInterpolator();
  const queue: RoomSnapshot[] = [];
  let worst = 0;
  let prev: number | null = null;
  for (let i = 0; i < 24; i++) {
    amy.moveX = -1;
    m.tick(DT);
    const snap = m.snapshots.get('amy');
    if (snap) queue.push(structuredClone(snap));
    // Two ticks of delay stands in for the network.
    if (queue.length > 2) {
      const s = queue.shift();
      if (s) client.pushSnapshot(s, m.ids.amy, i * 50);
    }
    for (let f = 0; f < 3; f++) client.predictLocal(-1, 0, Math.PI, DT / 3, m.room.arena);
    const x = client.getLocalPosition()?.x ?? null;
    if (x !== null && prev !== null && i > 6) worst = Math.max(worst, x - prev);
    prev = x;
  }
  // Never thrown backwards while walking forwards.
  expect(worst).toBeLessThan(1);
  expect(Math.abs((client.getLocalPosition()?.x ?? 0) - amy.x)).toBeLessThan(45);
});

describe.each(MAPS)('bot matches with punishments on %s', mapId => {
  it('finish, and use punishments', () => {
    const reasons = new Set<string>();
    for (let i = 0; i < 4; i++) {
      const s = setup({ mapId, altPunishments: true, votingSec: 30, discussionSec: 15 }, 8);
      s.rm.startMatch('host');
      const room = roomOf(s);
      let farthest = 0;
      for (let t = 0; t < 1200 && room.phase !== 'ended'; t += 0.25) {
        s.tick(0.25);
        const cuffs = room.night.punish.cuffs;
        if (room.meeting?.result) reasons.add(room.meeting.result.reason);
        if (room.phase !== 'playing' || !cuffs) continue;
        const [a, b] = cuffs.ids.map(id => room.players.get(id));
        if (a?.alive && b?.alive) farthest = Math.max(farthest, Math.hypot(a.x - b.x, a.y - b.y));
      }
      expect(room.phase).toBe('ended');
      expect(farthest).toBeLessThan(L * 2.5);
    }
    expect(reasons.size).toBeGreaterThan(0);
  });
});
