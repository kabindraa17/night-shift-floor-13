import { describe, expect, it } from 'vitest';
import {
  NIGHT_CONSTANTS,
  PLAYER_SPEED,
  hasLineOfSight,
  type HostSettings,
  type RoleId,
  type Vec2
} from '@ns13/shared';
import { isReachable } from '../server/src/botNav';
import { MANAGER_RULES } from '../server/src/NightManagerEngine';
import type { ManagedRoom, ServerPlayer } from '../server/src/serverTypes';
import { DT, MAPS, setup } from './server-helpers';

type Setup = ReturnType<typeof setup>;

function start(roles: Record<string, RoleId> = {}, settings: Partial<HostSettings> = {}) {
  const s = setup({ nightManager: true, shiftClock: false, mapId: 'floor13', ...settings });
  for (const name of ['Ana', 'Ben', 'Cy', 'Dee', 'Eli', 'Fay']) s.join(name);
  s.rm.startMatch('host');
  const room = (s.rm as unknown as { rooms: Map<string, ManagedRoom> }).rooms.get(s.code) as ManagedRoom;
  const byName = (name: string) => [...room.players.values()].find(p => p.name === name) as ServerPlayer;
  const all: Record<string, RoleId> = {
    Hana: 'employee', Ana: 'employee', Ben: 'employee', Cy: 'employee', Dee: 'employee', Eli: 'saboteur', Fay: 'employee',
    ...roles
  };
  s.rm.debugSetRoles(s.code, Object.fromEntries(Object.entries(all).map(([n, r]) => [byName(n).id, r])));
  return { ...s, room, m: room.night.manager, byName };
}

type Game = ReturnType<typeof start>;

/** Long enough to be warned and then caught by one that is already there. */
const CATCH = MANAGER_RULES.WARNING_SEC + 2 * DT;

let seq = 0;
function input(g: Setup | Game, name: string, packet: { moveX?: number; moveY?: number; sneak?: boolean; lightOff?: boolean }) {
  g.rm.applyPlayerInput(name === 'Hana' ? 'host' : name, { seq: ++seq, moveX: 0, moveY: 0, aimAngle: 0, ...packet });
}

/** A long straight stretch of open floor, so nothing but the rule under test matters. */
function openLane(room: ManagedRoom, length: number): Vec2 {
  const { arena } = room;
  for (const r of arena.rooms) {
    for (let y = r.y + 60; y < r.y + r.height - 60; y += 24) {
      for (let x = r.x + 60; x + length < r.x + r.width - 40; x += 24) {
        const clear = Array.from({ length: Math.ceil(length / 12) + 1 }, (_, i) => ({ x: x + i * 12, y })).every(
          p =>
            isReachable(arena, p) &&
            hasLineOfSight(x, y, p.x, p.y, arena.walls) &&
            !arena.props.some(
              o => o.solid && p.x > o.x - 45 && p.x < o.x + o.width + 45 && p.y > o.y - 45 && p.y < o.y + o.height + 45
            )
        );
        if (clear) return { x, y };
      }
    }
  }
  throw new Error('no open lane');
}

function place(p: ServerPlayer, at: Vec2) {
  p.x = at.x;
  p.y = at.y;
}

/** Everyone in a vent (out of reach) but `name`, who stands `gap` from an awake, resting manager. */
function stage(g: Game, name: string, gap: number): ServerPlayer {
  const lane = openLane(g.room, 330);
  for (const p of g.room.players.values()) {
    p.spawnProtectionSec = 0;
    p.inShaftId = p.name === name ? null : g.room.arena.shafts[0].id;
  }
  const p = g.byName(name);
  place(p, { x: lane.x + gap, y: lane.y });
  Object.assign(g.m, { active: true, mode: 'roam', arena: g.room.arena, x: lane.x, y: lane.y, pauseSec: 1000 });
  return p;
}

describe('waking up', () => {
  it('sleeps at first, then appears far from everyone', () => {
    const g = start();
    g.tick(MANAGER_RULES.START_DELAY_SEC - 0.5);
    expect(g.m.active).toBe(false);
    const people = [...g.room.players.values()].map(p => ({ x: p.x, y: p.y }));
    g.tick(1);
    expect(g.m.active).toBe(true);
    for (const p of people) expect(Math.hypot(p.x - g.m.x, p.y - g.m.y)).toBeGreaterThan(200);
  });

  it('never appears when the setting is off', () => {
    const g = start({}, { nightManager: false });
    g.tick(60);
    expect(g.m.active).toBe(false);
    expect(g.rm.nightAction('Eli', { kind: 'lure' }).ok).toBe(false);
  });

  it.each(MAPS)('roams between rooms on %s, slower than a walking player', mapId => {
    const g = start({}, { mapId });
    for (const p of g.room.players.values()) p.inShaftId = g.room.arena.shafts[0].id;
    g.tick(MANAGER_RULES.START_DELAY_SEC + 0.5);
    expect(g.m.active).toBe(true);
    const visited = new Set<string>();
    let fastest = 0;
    for (let t = 0; t < 120; t += DT) {
      const from = { x: g.m.x, y: g.m.y };
      g.tick(DT);
      fastest = Math.max(fastest, Math.hypot(g.m.x - from.x, g.m.y - from.y) / DT);
      const at = g.room.arena.rooms.find(
        r => g.m.x >= r.x && g.m.x <= r.x + r.width && g.m.y >= r.y && g.m.y <= r.y + r.height
      );
      if (at) visited.add(at.id);
      expect(g.m.mode).toBe('roam');
    }
    expect(visited.size).toBeGreaterThanOrEqual(4);
    expect(fastest).toBeLessThan(PLAYER_SPEED);
    expect(isReachable(g.room.arena, g.m)).toBe(true);
  });
});

describe('what draws it in', () => {
  it('hunts a walking player and catches one who does not break contact', () => {
    const g = start();
    const p = stage(g, 'Ana', 150);
    input(g, 'Ana', { moveX: 0.8, lightOff: true });
    g.tick(0.2);
    expect(g.m.mode).toBe('hunt');
    expect(g.m.target?.preyId).toBe(p.id);
    expect(MANAGER_RULES.HUNT_SPEED).toBeGreaterThan(PLAYER_SPEED);
    g.tick(8);
    expect(p.alive).toBe(false);
  });

  it('does not hear a sneaking player, who moves at half speed', () => {
    const g = start();
    const p = stage(g, 'Ana', 150);
    input(g, 'Ana', { moveX: 1, sneak: true, lightOff: true });
    const x = p.x;
    g.tick(1);
    expect(p.x - x).toBeCloseTo(PLAYER_SPEED / 2, 0);
    expect(g.m.mode).toBe('roam');
    expect(g.m.target).toBeNull();
  });

  it('ignores a player who stands still with the light off', () => {
    const g = start();
    const p = stage(g, 'Ana', 60);
    input(g, 'Ana', { lightOff: true });
    g.tick(20);
    expect(p.alive).toBe(true);
    expect(g.m.target).toBeNull();
  });

  it('ignores a still player in the dark, even with the light on', () => {
    const g = start();
    const p = stage(g, 'Ana', 60);
    input(g, 'Ana', {});
    g.room.powerOutage = true;
    g.tick(20);
    expect(p.alive).toBe(true);
    expect(g.m.target).toBeNull();
  });

  it('comes for a lit flashlight it can see, but not through a wall', () => {
    const g = start();
    const p = stage(g, 'Ana', 200);
    input(g, 'Ana', {});
    g.tick(0.1);
    expect(g.m.mode).toBe('hunt');

    const h = start();
    const q = stage(h, 'Ana', 200);
    input(h, 'Ana', {});
    h.room.lockdownWalls = [{ id: 'w', x1: h.m.x + 100, y1: h.m.y - 400, x2: h.m.x + 100, y2: h.m.y + 400, kind: 'SOLID' }];
    h.tick(0.1);
    expect(h.m.target).toBeNull();
    expect(p.id).not.toBe(q.id);
  });

  it('loses a player who freezes in the dark, and leaves without touching them', () => {
    const g = start();
    const p = stage(g, 'Ana', 150);
    input(g, 'Ana', { moveX: 0.6, lightOff: true });
    g.tick(0.3);
    expect(g.m.mode).toBe('hunt');
    input(g, 'Ana', { lightOff: true });
    g.tick(1.5);
    expect(g.m.mode).toBe('investigate');
    g.tick(MANAGER_RULES.LOSE_INTEREST_SEC);
    expect(g.m.mode).toBe('roam');
    expect(p.alive).toBe(true);
  });

  it('finds a hidden player it stays on top of, but can brush past one', () => {
    const g = start();
    const p = stage(g, 'Ana', 30);
    input(g, 'Ana', { lightOff: true });
    g.tick(MANAGER_RULES.HIDDEN_TOUCH_SEC + MANAGER_RULES.WARNING_SEC + 2 * DT);
    expect(p.alive).toBe(false);

    const h = start();
    const q = stage(h, 'Ana', 150);
    input(h, 'Ana', { lightOff: true });
    h.m.pauseSec = 0;
    h.m.roamTo = { x: h.m.x + 300, y: h.m.y };
    h.tick(1.9);
    expect(h.m.x).toBeGreaterThan(q.x + 60);
    expect(q.alive).toBe(true);
  });

  it('looks into a failed task, rate-limited and only while a task is open', () => {
    const g = start();
    const p = stage(g, 'Ana', 300);
    input(g, 'Ana', { lightOff: true });
    expect(g.rm.nightAction('Ana', { kind: 'task_failed' }).ok).toBe(false);
    p.activeTask = { nodeId: 'x', startedAtSec: g.room.elapsedSec };
    expect(g.rm.nightAction('Ana', { kind: 'task_failed' }).ok).toBe(true);
    expect(g.rm.nightAction('Ana', { kind: 'task_failed' }).ok).toBe(false);
    p.activeTask = null;
    g.tick(DT);
    expect(g.m.mode).toBe('investigate');
    expect(g.m.target).toMatchObject({ x: p.x, y: p.y });
    g.tick(8);
    expect(p.alive).toBe(true);
    expect(g.m.mode).toBe('roam');
  });

  it('prefers the louder noise', () => {
    const g = start();
    const near = stage(g, 'Ana', 250);
    input(g, 'Ana', { moveX: 0.6, lightOff: true });
    g.m.noises.push({ x: g.m.x, y: g.m.y + 10, radius: MANAGER_RULES.LURE_NOISE });
    g.tick(DT);
    expect(g.m.target?.preyId).toBeNull();
    expect(near.alive).toBe(true);
  });
});

describe('getting caught', () => {
  it('leaves an ordinary body, tells only the victim, and keeps the cause for the end', () => {
    const g = start();
    const p = stage(g, 'Ana', 30);
    place(g.byName('Ben'), { x: p.x + 60, y: p.y });
    g.tick(CATCH);
    expect(p.alive).toBe(false);
    expect(g.room.bodies[0]).toMatchObject({ victimId: p.id, killerId: NIGHT_CONSTANTS.MANAGER_KILLER_ID });
    expect(Object.keys(g.snapshots.get('Ben')?.bodies[0] ?? {}).sort()).toEqual(
      ['fresh', 'id', 'victimBotId', 'victimId', 'victimName', 'x', 'y']
    );
    const attacks = g.fx.filter(f => f.fx.kind === 'manager_attack');
    expect(attacks.map(f => f.socketId)).toEqual(['Ana']);
    expect(attacks[0].fx.attackerId).toBeUndefined();
    expect(attacks[0].fx.attackerName).toBeUndefined();
    expect(g.room.log.timeline.at(-1)?.kind).toBe('manager_kill');
    expect(JSON.stringify([...g.snapshots.values()])).not.toContain(NIGHT_CONSTANTS.MANAGER_KILLER_ID);
  });

  it('goes away after a kill and stops at the round limit until the next meeting', () => {
    const g = start();
    stage(g, 'Ana', 30);
    g.tick(CATCH);
    expect(g.m.active).toBe(false);
    expect(g.m.killsThisRound).toBe(MANAGER_RULES.MAX_KILLS_PER_ROUND);
    g.tick(90);
    expect(g.m.active).toBe(false);

    for (const p of g.room.players.values()) p.inShaftId = null;
    const [body] = g.room.bodies;
    place(g.byName('Cy'), body);
    expect(g.rm.meetingReport('Cy').ok).toBe(true);
    g.tick(5);
    expect(g.m.active).toBe(false);
    expect(g.snapshots.get('Cy')?.night.manager).toBeNull();
    while (g.room.phase === 'meeting') g.tick(1);
    expect(g.m.killsThisRound).toBe(0);
    expect(g.m.active).toBe(false);
    g.tick(MANAGER_RULES.POST_MEETING_DELAY_SEC + 3);
    expect(g.m.active).toBe(g.m.cooldownSec === 0);
    g.m.cooldownSec = 0;
    g.tick(3);
    expect(g.m.active).toBe(true);
  });

  it('respects spawn protection, vents and the medic shield', () => {
    const g = start({ Ben: 'medic' });
    const p = stage(g, 'Ana', 30);
    p.spawnProtectionSec = 5;
    g.tick(1);
    expect(p.alive).toBe(true);

    p.spawnProtectionSec = 0;
    p.inShaftId = g.room.arena.shafts[0].id;
    g.tick(1);
    expect(p.alive).toBe(true);

    stage(g, 'Ana', 30);
    g.byName('Ben').shieldTargetId = p.id;
    g.tick(CATCH);
    expect(p.alive).toBe(true);
    expect(g.byName('Ben').shieldTargetId).toBeNull();
    expect(g.byName('Ben').intel[0].text).toContain('deflected an attack on Ana');
    expect(g.m.active).toBe(false);
  });

  it('kills killers too, which can win the match for the crew', () => {
    const g = start();
    const p = stage(g, 'Eli', 30);
    g.tick(CATCH);
    expect(p.alive).toBe(false);
    expect(g.room.outcome?.winner).toBe('protagonists');
    expect(g.room.outcome?.timeline.some(e => e.kind === 'manager_kill')).toBe(true);
  });

  it('gives the detective a true hint that names nobody', () => {
    const g = start({ Ben: 'detective' });
    stage(g, 'Ana', 30);
    g.tick(CATCH);
    const ben = g.byName('Ben');
    ben.inShaftId = null;
    place(ben, g.room.bodies[0]);
    expect(g.rm.actionPrimary('Ben').ok).toBe(true);
    expect(ben.intel[0].text).toContain('no Shift-Bot traces');
    expect(ben.intel[0].text).not.toContain('Manager');

    g.rm.debugDownPlayer(g.code, g.byName('Cy').id);
    place(ben, g.byName('Cy'));
    ben.primaryCooldownSec = 0;
    g.rm.actionPrimary('Ben');
    expect(ben.intel[0].text).not.toContain('no Shift-Bot traces');
  });
});

describe('lures', () => {
  it('ring after a delay, draw it in and never say who planted them', () => {
    const g = start();
    const eli = stage(g, 'Eli', 320);
    input(g, 'Eli', { lightOff: true });
    g.room.elapsedSec = MANAGER_RULES.FIRST_LURE_SEC;
    const fay = g.byName('Fay');
    place(fay, { x: eli.x, y: eli.y });
    expect(g.rm.nightAction('Eli', { kind: 'lure' }).ok).toBe(true);
    expect(g.rm.nightAction('Eli', { kind: 'lure' }).ok).toBe(false);
    g.tick(NIGHT_CONSTANTS.LURE_DELAY_SEC - 0.2);
    expect(g.fx.some(f => f.fx.kind === 'lure')).toBe(false);
    g.tick(0.4);
    const heard = g.fx.filter(f => f.fx.kind === 'lure');
    expect(heard.map(f => f.socketId)).toContain('Fay');
    expect(Object.keys(heard[0].fx).sort()).toEqual(['kind', 'x', 'y']);
    expect(g.m.mode).toBe('investigate');
    expect(g.privates.get('Eli')?.night.lureCooldownSec).toBeGreaterThan(30);
    expect(g.privates.get('Fay')?.night.lureCooldownSec).toBeNull();
  });

  it('are refused to crew, the dead, and anyone in a vent or on CCTV', () => {
    const g = start();
    g.room.elapsedSec = 60;
    expect(g.rm.nightAction('Ana', { kind: 'lure' }).ok).toBe(false);
    const eli = g.byName('Eli');
    eli.inShaftId = g.room.arena.shafts[0].id;
    expect(g.rm.nightAction('Eli', { kind: 'lure' }).ok).toBe(false);
    eli.inShaftId = null;
    eli.watchingCctv = true;
    expect(g.rm.nightAction('Eli', { kind: 'lure' }).ok).toBe(false);
    eli.watchingCctv = false;
    eli.alive = false;
    expect(g.rm.nightAction('Eli', { kind: 'lure' }).ok).toBe(false);
  });
});

describe('what a viewer is told', () => {
  it('shows it only in range and in sight, but always to ghosts, with dread by distance', () => {
    const g = start();
    const ana = stage(g, 'Ana', 150);
    ana.spawnProtectionSec = 99;
    const night = (name: string) => {
      const n = g.snapshots.get(name)?.night;
      if (!n) throw new Error('no snapshot');
      return n;
    };
    g.tick(DT);
    expect(night('Ana').manager).toMatchObject({ mode: 'roam' });
    const close = night('Ana').managerDread;
    expect(close).toBeGreaterThan(0.6);

    input(g, 'Ana', { lightOff: true });
    place(ana, { x: g.m.x + 250, y: g.m.y });
    g.tick(DT);
    expect(night('Ana').manager).toBeNull();
    expect(night('Ana').managerDread).toBeLessThan(close);
    expect(night('Ana').managerDread).toBeGreaterThan(0);

    input(g, 'Ana', {});
    g.room.lockdownWalls = [{ id: 'w', x1: g.m.x + 90, y1: g.m.y - 400, x2: g.m.x + 90, y2: g.m.y + 400, kind: 'SOLID' }];
    g.tick(DT);
    expect(night('Ana').manager).toBeNull();

    ana.alive = false;
    g.tick(DT);
    expect(night('Ana').manager).not.toBeNull();
    expect(night('Ana').managerDread).toBe(0);
  });

  it('does not give away its position in an alert to prey who cannot see it', () => {
    const g = start();
    const p = stage(g, 'Ana', 250);
    input(g, 'Ana', { moveX: 0.9, lightOff: true });
    g.tick(0.2);
    const alert = g.fx.find(f => f.socketId === 'Ana' && f.fx.kind === 'manager_alert');
    expect(alert).toBeDefined();
    expect(Math.hypot((alert?.fx.x ?? 0) - p.x, (alert?.fx.y ?? 0) - p.y)).toBeLessThan(60);
  });
});

describe('flashlight off', () => {
  it('shrinks what the server shows that player, whatever their role', () => {
    for (const role of ['employee', 'saboteur'] as const) {
      const g = start({ Ana: role });
      const ana = stage(g, 'Ana', 0);
      g.m.active = false;
      const ben = g.byName('Ben');
      ben.inShaftId = null;
      place(ben, { x: ana.x + 250, y: ana.y });
      const names = () => g.snapshots.get('Ana')?.players.map(p => p.name) ?? [];
      g.tick(DT);
      expect(names()).toContain('Ben');
      input(g, 'Ana', { lightOff: true });
      g.tick(DT);
      expect(names()).not.toContain('Ben');
      place(ben, { x: ana.x + 80, y: ana.y });
      g.tick(DT);
      expect(names()).toContain('Ben');
    }
  });
});

describe('when the floor changes', () => {
  it('leaves if the arena is swapped under it, and comes back on the new one', () => {
    const g = start();
    stage(g, 'Ana', 300);
    g.room.arena = { ...g.room.arena };
    g.tick(DT);
    expect(g.m.active).toBe(false);
    g.tick(MANAGER_RULES.POST_MEETING_DELAY_SEC + 3);
    expect(g.m.active).toBe(true);
    expect(g.m.arena).toBe(g.room.arena);
  });

  it('cannot walk through lockdown doors', () => {
    const g = start();
    const lane = openLane(g.room, 330);
    stage(g, 'Ana', 300);
    // A box around the manager
    const [x1, y1, x2, y2] = [lane.x - 40, lane.y - 40, lane.x + 90, lane.y + 40];
    g.room.lockdownWalls = [
      { id: 'a', x1, y1, x2, y2: y1, kind: 'SOLID' },
      { id: 'b', x1: x2, y1, x2, y2, kind: 'SOLID' },
      { id: 'c', x1: x2, y1: y2, x2: x1, y2, kind: 'SOLID' },
      { id: 'd', x1, y1: y2, x2: x1, y2: y1, kind: 'SOLID' }
    ];
    g.m.noises.push({ x: lane.x + 300, y: lane.y, radius: 900 });
    g.tick(20);
    expect(g.m.x).toBeGreaterThan(x1);
    expect(g.m.x).toBeLessThan(x2);
    expect(g.m.y).toBeGreaterThan(y1);
    expect(g.m.y).toBeLessThan(y2);
  });

  it('hears further during The 13th Hour', () => {
    const g = start({}, { shiftClock: true });
    const p = stage(g, 'Ana', 300);
    if (!g.room.clock) throw new Error('no clock');
    g.room.clock.running = false;
    input(g, 'Ana', { moveX: -0.8, lightOff: true });
    p.vx = 0.8 * PLAYER_SPEED;
    g.tick(DT);
    expect(g.m.target).toBeNull();
    place(p, { x: g.m.x + 300, y: g.m.y });
    g.room.clock.thirteenthHourActive = true;
    g.tick(DT);
    expect(g.m.target?.preyId).toBe(p.id);
  });
});

describe('bots', () => {
  function botGame() {
    const s = setup({ nightManager: true, shiftClock: false, mapId: 'floor13' }, 6);
    s.rm.startMatch('host');
    const room = (s.rm as unknown as { rooms: Map<string, ManagedRoom> }).rooms.get(s.code) as ManagedRoom;
    const bots = [...room.players.values()].filter(p => p.isBot);
    s.rm.debugSetRoles(s.code, Object.fromEntries(bots.map((b, i) => [b.id, i === 5 ? 'saboteur' : 'employee'])));
    for (const p of room.players.values()) {
      p.spawnProtectionSec = 0;
      p.inShaftId = p === bots[0] ? null : room.arena.shafts[0].id;
      if (p.brain) p.brain.waitSec = 1000;
    }
    const lane = openLane(room, 330);
    const m = room.night.manager;
    Object.assign(m, { active: true, mode: 'roam', arena: room.arena, x: lane.x, y: lane.y, pauseSec: 1000 });
    return { ...s, room, m, bot: bots[0], lane };
  }

  it('hide with the light off when it is near and has not noticed them', () => {
    const g = botGame();
    place(g.bot, { x: g.lane.x + 200, y: g.lane.y });
    g.bot.lightOff = true; // Otherwise it is spotted before it can react
    g.tick(DT);
    expect(g.bot.lightOff).toBe(true);
    const x = g.bot.x;
    g.tick(1);
    expect(g.bot.x).toBeCloseTo(x, 0);
    expect(g.bot.alive).toBe(true);
  });

  it('run when they are hunted, then calm down once it is gone', () => {
    const g = botGame();
    place(g.bot, { x: g.lane.x + 200, y: g.lane.y });
    g.m.mode = 'hunt';
    g.m.target = { x: g.bot.x, y: g.bot.y, score: 100, preyId: g.bot.id };
    g.tick(0.3);
    expect(Math.hypot(g.bot.vx, g.bot.vy)).toBeGreaterThan(PLAYER_SPEED * 0.9);
    g.m.active = false;
    g.m.dormantSec = 100;
    g.tick(DT);
    expect(g.bot.lightOff).toBe(false);
    expect(g.bot.sneaking).toBe(false);
  });

  it.each(MAPS)('finish full matches on %s', mapId => {
    for (let i = 0; i < 3; i++) {
      const s = setup({ nightManager: true, mapId, votingSec: 30, discussionSec: 15 }, 8);
      s.rm.startMatch('host');
      for (let t = 0; t < 1200 && s.debug().phase !== 'ended'; t += 1) s.tick(1);
      expect(s.debug().phase).toBe('ended');
    }
  });
});
