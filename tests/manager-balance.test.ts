import { describe, expect, it } from 'vitest';
import { NIGHT_CONSTANTS, PLAYER_SPEED, hasLineOfSight, type ManagerAggression, type MapId, type Vec2 } from '@ns13/shared';
import { isReachable } from '../server/src/botNav';
import { MANAGER_PROFILES, MANAGER_RULES, managerRules } from '../server/src/NightManagerEngine';
import { handcuffPlayer } from '../server/src/PunishmentEngine';
import type { ManagedRoom, ServerPlayer } from '../server/src/serverTypes';
import { DT, MAPS, setup } from './server-helpers';

const LEVELS: ManagerAggression[] = ['calm', 'normal', 'relentless'];
let seq = 0;

/** Seven people in vents, out of reach until a test takes them out. */
function game(level: ManagerAggression, bots = 0, mapId: MapId = 'floor13') {
  const s = setup({ nightManager: true, managerAggression: level, shiftClock: false, gameMode: 'vanilla', mapId }, bots);
  const names = ['Ana', 'Ben', 'Cy', 'Dee', 'Eli', 'Fay'].slice(bots);
  for (const n of names) s.join(n);
  s.rm.startMatch('host');
  const room = (s.rm as unknown as { rooms: Map<string, ManagedRoom> }).rooms.get(s.code) as ManagedRoom;
  const everyone = [...room.players.values()];
  s.rm.debugSetRoles(s.code, Object.fromEntries(everyone.map((p, i) => [p.id, i === everyone.length - 1 ? 'saboteur' : 'employee'])));
  for (const p of everyone) {
    p.spawnProtectionSec = 0;
    p.inShaftId = room.arena.shafts[0].id;
    if (p.brain) p.brain.waitSec = 1000;
  }
  const m = room.night.manager;
  const at = lane(room);
  const wake = () => Object.assign(m, { active: true, mode: 'roam', arena: room.arena, x: at.x, y: at.y, pauseSec: 1000 });
  const put = (p: ServerPlayer, gap: number) => Object.assign(p, { inShaftId: null, x: at.x + gap, y: at.y });
  const player = (name: string) => everyone.find(p => p.name === name) as ServerPlayer;
  const input = (name: string, packet: { moveX?: number; sneak?: boolean; lightOff?: boolean }) =>
    s.rm.applyPlayerInput(name === 'Hana' ? 'host' : name, { seq: ++seq, moveX: 0, moveY: 0, aimAngle: 0, ...packet });
  const alerts = (name: string) => s.fx.filter(f => f.socketId === name && f.fx.kind === 'manager_alert').length;
  return { ...s, room, m, at, wake, put, player, input, alerts, everyone };
}

function lane(room: ManagedRoom): Vec2 {
  const { arena } = room;
  for (const r of arena.rooms) {
    for (let y = r.y + 60; y < r.y + r.height - 60; y += 24) {
      for (let x = r.x + 60; x + 330 < r.x + r.width - 40; x += 24) {
        const clear = Array.from({ length: 28 }, (_, i) => x + i * 12).every(
          px =>
            isReachable(arena, { x: px, y }) &&
            hasLineOfSight(x, y, px, y, arena.walls) &&
            !arena.props.some(o => o.solid && px > o.x - 45 && px < o.x + o.width + 45 && y > o.y - 45 && y < o.y + o.height + 45)
        );
        if (clear) return { x, y };
      }
    }
  }
  return arena.botWaypoints[0];
}

describe('levels', () => {
  it('get stricter one by one, and Normal is what MANAGER_RULES says', () => {
    const [calm, normal, relentless] = LEVELS.map(l => MANAGER_PROFILES[l]);
    for (const key of ['HUNT_SPEED', 'SENSES', 'LOSE_INTEREST_SEC'] as const) {
      expect(calm[key]).toBeLessThan(normal[key]);
      expect(normal[key]).toBeLessThan(relentless[key]);
    }
    for (const key of ['START_DELAY_SEC', 'KILL_COOLDOWN_SEC', 'WARNING_SEC'] as const) {
      expect(calm[key]).toBeGreaterThan(normal[key]);
      expect(normal[key]).toBeGreaterThan(relentless[key]);
    }
    for (const level of LEVELS) expect(managerRules(game(level).room)).toMatchObject(MANAGER_PROFILES[level]);
    expect(MANAGER_RULES).toMatchObject(normal);
    expect(calm.HUNT_SPEED).toBeGreaterThan(PLAYER_SPEED);
  });

  it.each(LEVELS)('%s: wakes after its own delay', level => {
    const g = game(level);
    g.tick(MANAGER_PROFILES[level].START_DELAY_SEC - 0.5);
    expect(g.m.active).toBe(false);
    g.tick(1);
    expect(g.m.active).toBe(true);
  });
});

describe('a fair chance', () => {
  it.each(LEVELS)('%s: nobody is caught before the warning has run out', level => {
    const g = game(level);
    g.wake();
    const ana = g.player('Ana');
    g.put(ana, 30);
    g.input('Ana', {});
    g.tick(DT);
    expect(g.alerts('Ana')).toBe(1);
    g.tick(MANAGER_PROFILES[level].WARNING_SEC - 2 * DT);
    expect(ana.alive).toBe(true);
    g.tick(3 * DT);
    expect(ana.alive).toBe(false);
    expect(g.alerts('Ana')).toBe(1);
  });

  it('warns someone new when it changes prey in the middle of a hunt', () => {
    const g = game('normal');
    g.wake();
    g.put(g.player('Ana'), 250);
    g.input('Ana', {});
    g.tick(0.5);
    expect(g.m.mode).toBe('hunt');
    g.m.x = g.at.x;
    g.put(g.player('Ben'), 40);
    g.input('Ben', {});
    g.tick(DT);
    expect(g.alerts('Ben')).toBe(1);
    g.tick(MANAGER_RULES.WARNING_SEC - 2 * DT);
    expect(g.player('Ben').alive).toBe(true);
  });

  it.each(LEVELS)('%s: getting out of sight and going quiet shakes it off', level => {
    const g = game(level);
    g.wake();
    const ana = g.player('Ana');
    g.put(ana, 110);
    g.input('Ana', { moveX: 1 });
    g.tick(0.3);
    expect(g.m.mode).toBe('hunt');
    const x = (g.m.x + ana.x) / 2;
    g.room.lockdownWalls = [{ id: 'w', x1: x, y1: g.at.y - 400, x2: x, y2: g.at.y + 400, kind: 'SOLID' }];
    g.input('Ana', { moveX: 1, sneak: true, lightOff: true });
    g.tick(1);
    g.input('Ana', { lightOff: true });
    g.room.lockdownWalls = [];
    g.tick(MANAGER_PROFILES[level].LOSE_INTEREST_SEC + 1);
    expect(ana.alive).toBe(true);
    expect(g.m.target).toBeNull();
  });

  it.each(LEVELS)('%s: someone found while hiding can still sneak away', level => {
    const g = game(level);
    g.wake();
    const ana = g.player('Ana');
    g.put(ana, 30);
    g.input('Ana', { lightOff: true });
    g.tick(MANAGER_RULES.HIDDEN_TOUCH_SEC + DT);
    expect(g.alerts('Ana')).toBe(1);
    g.input('Ana', { moveX: 1, sneak: true, lightOff: true });
    g.tick(2);
    g.input('Ana', { lightOff: true });
    g.tick(5);
    expect(ana.alive).toBe(true);
  });
});

describe('between kills', () => {
  it('rests across a meeting until its cooldown is over', () => {
    const g = game('normal');
    g.wake();
    g.put(g.player('Ana'), 30);
    g.input('Ana', {});
    g.tick(MANAGER_RULES.WARNING_SEC + 2 * DT);
    expect(g.player('Ana').alive).toBe(false);
    g.m.killsThisRound = 0; // What a meeting does
    g.tick(MANAGER_RULES.KILL_COOLDOWN_SEC - 1);
    expect(g.m.active).toBe(false);
    g.tick(4);
    expect(g.m.active).toBe(true);
  });

  it.each(LEVELS)('%s: a lure calls it back early, and it leaves again if nobody is there', level => {
    const g = game(level);
    const rules = MANAGER_PROFILES[level];
    Object.assign(g.m, { dormantSec: 0, cooldownSec: 60, killsThisRound: rules.MAX_KILLS_PER_ROUND });
    g.tick(1);
    expect(g.m.active).toBe(false);
    const killer = g.everyone.find(p => p.role === 'saboteur') as ServerPlayer;
    g.put(killer, 200);
    g.input(killer.name, { lightOff: true });
    g.room.elapsedSec = 100;
    expect(g.rm.nightAction(killer.name, { kind: 'lure' }).ok).toBe(true);
    const spot = { x: killer.x, y: killer.y };
    killer.inShaftId = g.room.arena.shafts[0].id;
    g.tick(NIGHT_CONSTANTS.LURE_DELAY_SEC + 0.2);
    expect(g.m.active).toBe(true);
    expect(g.m.target).toMatchObject(spot);
    let nearest = Infinity;
    for (let t = 0; t < 25 && g.m.active; t += DT) {
      nearest = Math.min(nearest, Math.hypot(g.m.x - spot.x, g.m.y - spot.y));
      g.tick(DT);
    }
    expect(nearest).toBeLessThan(200);
    expect(g.m.active).toBe(false);
  });
});

describe('handcuffed bots', () => {
  const L = NIGHT_CONSTANTS.CUFF_LENGTH;

  it.each(MAPS)('run from it together on %s, without straining, freezing or jittering', mapId => {
    for (let round = 0; round < 6; round++) {
      const g = game('relentless', 6, mapId);
      const [a, b] = g.everyone.filter(p => p.isBot);
      handcuffPlayer(g.room, a, [{ targetId: b.id, count: 1 }]);
      const spots = g.room.arena.botWaypoints;
      const from = spots[(round * 7) % spots.length];
      Object.assign(a, { inShaftId: null, x: from.x, y: from.y });
      Object.assign(b, { inShaftId: null, x: from.x + 1, y: from.y });
      const prey = round % 2 ? a : b;
      const near = spots
        .filter(w => hasLineOfSight(w.x, w.y, from.x, from.y, g.room.arena.walls) && Math.hypot(w.x - from.x, w.y - from.y) > 90)
        .sort((p, q) => Math.hypot(p.x - from.x, p.y - from.y) - Math.hypot(q.x - from.x, q.y - from.y))[0];
      if (!near) continue;
      g.wake();
      Object.assign(g.m, { x: near.x, y: near.y, mode: 'hunt' });
      const path = { travelled: 0, turns: 0, tight: 0, ticks: 0 };
      let last = { x: a.x, y: a.y, angle: 0 };
      for (let t = 0; t < 2; t += DT) {
        // Pinned in place, so that it always sees them
        Object.assign(g.m, { x: near.x, y: near.y, mode: 'hunt', repathSec: 9, route: [] });
        g.m.target = { x: prey.x, y: prey.y, score: 900, preyId: prey.id };
        g.m.warned.clear();
        g.tick(DT);
        if (Math.hypot(a.x - near.x, a.y - near.y) > 420 || !hasLineOfSight(near.x, near.y, prey.x, prey.y, g.room.arena.walls)) break;
        const step = Math.hypot(a.x - last.x, a.y - last.y);
        const angle = Math.atan2(a.y - last.y, a.x - last.x);
        if (step > 2 && path.ticks > 0 && Math.cos(angle - last.angle) < -0.5) path.turns += 1;
        path.travelled += step;
        path.ticks += 1;
        if (Math.hypot(a.x - b.x, a.y - b.y) > L - 1) path.tight += 1;
        last = { x: a.x, y: a.y, angle };
      }
      const label = `${mapId} ${round} ${JSON.stringify(path)}`;
      expect(path.tight, label).toBeLessThanOrEqual(2);
      expect(path.turns, label).toBeLessThanOrEqual(2);
      if (path.ticks > 10) expect(path.travelled / path.ticks, label).toBeGreaterThan(PLAYER_SPEED * DT * 0.5);
    }
  });

  it('hide together when it has not noticed them', () => {
    const g = game('normal', 6);
    const [a, b] = g.everyone.filter(p => p.isBot);
    handcuffPlayer(g.room, a, [{ targetId: b.id, count: 1 }]);
    g.wake();
    g.put(a, 200);
    g.put(b, 260);
    a.lightOff = true;
    b.lightOff = true;
    g.tick(0.2);
    const [ax, bx] = [a.x, b.x];
    g.tick(2);
    expect(a.lightOff && b.lightOff).toBe(true);
    expect(Math.abs(a.x - ax) + Math.abs(b.x - bx)).toBeLessThan(2);
  });

  it('follow a human partner instead of pulling against them', () => {
    const g = game('normal', 5);
    const bot = g.everyone.find(p => p.isBot) as ServerPlayer;
    const hana = g.player('Hana');
    handcuffPlayer(g.room, hana, [{ targetId: bot.id, count: 1 }]);
    g.wake();
    g.put(bot, 60);
    g.put(hana, 100);
    g.input('Hana', { moveX: 1 });
    const x = hana.x;
    g.tick(0.8);
    expect(hana.x - x).toBeGreaterThan(PLAYER_SPEED * 0.8 * 0.9);
    expect(Math.hypot(hana.x - bot.x, hana.y - bot.y)).toBeLessThan(L);
  });
});
