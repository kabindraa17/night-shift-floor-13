import { describe, expect, it } from 'vitest';
import { PAIR_RULES, canBePairTask, hasLineOfSight, type HostSettings } from '@ns13/shared';
import { helperOf, isHelping, pairOfferFor } from '../server/src/PairEngine';
import type { ManagedRoom, ServerPlayer } from '../server/src/serverTypes';
import { MAPS, setup } from './server-helpers';

const roomOf = (s: ReturnType<typeof setup>) =>
  (s.rm as unknown as { rooms: Map<string, ManagedRoom> }).rooms.get(s.code) as ManagedRoom;

/** Hana at the console of their two-person job, Amy beside them and Ben far away. */
function game(settings: Partial<HostSettings> = {}) {
  const s = setup({
    gameMode: 'sandbox', mapId: 'floor13', shiftClock: false, autoFillBots: false, visionStyle: 'classic_360', pairJobs: true, ...settings
  });
  for (const n of ['amy', 'ben', 'cal', 'dee', 'eve']) s.join(n);
  expect(s.rm.startMatch('host').ok).toBe(true);
  const room = roomOf(s);
  const by = (name: string) => [...room.players.values()].find(p => p.name === name) as ServerPlayer;
  const [hana, amy, ben] = ['Hana', 'amy', 'ben'].map(by);
  const job = hana.tasks.find(t => t.pairWork !== null);
  if (!job) throw new Error('no two-person job');
  const node = room.arena.taskNodes.find(n => n.id === job.nodeIds[0]);
  if (!node) throw new Error('no console');
  const spot = room.arena.spawnPoints
    .map(p => ({ p, d: Math.hypot(p.x - node.x, p.y - node.y) }))
    .sort((a, b) => b.d - a.d)[0].p;
  for (const p of room.players.values()) Object.assign(p, { x: spot.x, y: spot.y, moveX: 0, moveY: 0 });
  for (const p of [hana, amy]) Object.assign(p, { x: node.x, y: node.y });
  const start = () => s.rm.taskStart('host', node.id);
  const help = (who = 'amy') => s.rm.nightAction(who, { kind: 'pair_help' });
  const night = (who: string) => {
    const priv = s.privates.get(who);
    if (!priv) throw new Error('nothing sent');
    return priv.night;
  };
  return { ...s, room, hana, amy, ben, job, node, start, help, night };
}

describe('dealing', () => {
  it.each(MAPS)('gives everyone on %s exactly one suitable job, killers included', mapId => {
    for (let i = 0; i < 10; i++) {
      const s = setup({ mapId, pairJobs: true, tasksPerEmployee: 4 + (i % 6) }, 8);
      s.rm.startMatch('host');
      for (const p of roomOf(s).players.values()) {
        const jobs = p.tasks.filter(t => t.pairWork !== null);
        expect(jobs).toHaveLength(1);
        expect(canBePairTask(jobs[0].taskType)).toBe(true);
      }
    }
  });

  it('gives none when the setting is off', () => {
    const s = setup({}, 5);
    s.rm.startMatch('host');
    expect([...roomOf(s).players.values()].flatMap(p => p.tasks).every(t => t.pairWork === null)).toBe(true);
    expect(s.rm.nightAction('host', { kind: 'pair_help' }).ok).toBe(false);
  });
});

it('opens the mini-game when a tester launches a task that was a two-person job', () => {
  const g = game();
  expect(g.rm.handleSandboxCommand('host', { kind: 'launch_task', taskType: g.job.taskType }).ok).toBe(true);
  expect(g.hana.activeTask?.nodeId).toBe(g.node.id);
  expect(g.job.pairWork).toBeNull();
});

describe('working', () => {
  it('takes four times as long alone, and cannot be claimed early', () => {
    const g = game();
    expect(g.start().ok).toBe(true);
    g.tick(PAIR_RULES.WORK_SEC + 1);
    expect(g.rm.taskComplete('host', g.node.id).ok).toBe(false);
    g.tick(PAIR_RULES.WORK_SEC / PAIR_RULES.SOLO_RATE - PAIR_RULES.WORK_SEC - 1.5);
    expect(g.job.completed).toBe(false);
    g.tick(1);
    expect(g.job.completed).toBe(true);
  });

  it('is quick with a helper, and both see who they work with', () => {
    const g = game();
    g.start();
    g.tick(0.3);
    expect(g.night('amy').pairOffer?.ownerName).toBe('Hana');
    expect(g.help().ok).toBe(true);
    g.tick(1);
    expect(g.night('host').pairJob).toMatchObject({ mine: true, partnerName: 'amy' });
    expect(g.night('amy').pairJob).toMatchObject({ mine: false, partnerName: 'Hana' });
    expect(g.night('amy').pairOffer).toBeNull();
    g.tick(PAIR_RULES.WORK_SEC - 1);
    expect(g.job.completed).toBe(true);
    expect(isHelping(g.room, g.amy)).toBe(false);
  });

  it('lets the server finish only the job of the owner', () => {
    const g = game();
    const before = g.amy.tasks.map(t => t.stepIndex);
    g.start();
    g.help();
    g.tick(PAIR_RULES.WORK_SEC + 0.1);
    expect(g.amy.tasks.map(t => t.stepIndex)).toEqual(before);
  });

  it('slows down again when the helper walks off, and keeps the progress', () => {
    const g = game();
    g.start();
    g.help();
    g.tick(2);
    g.rm.applyPlayerInput('amy', { seq: 1, moveX: 1, moveY: 0, aimAngle: 0 });
    g.tick(0.1);
    expect(helperOf(g.room, g.hana.id)).toBeNull();
    const work = g.job.pairWork ?? 0;
    expect(work).toBeGreaterThan(1.9);
    g.rm.taskCancel('host');
    g.tick(1);
    expect(g.job.pairWork).toBe(work);
    g.start();
    g.tick(1);
    expect(g.job.pairWork).toBeCloseTo(work + PAIR_RULES.SOLO_RATE, 1);
  });

  it('works at full speed for a ghost, who cannot be helped', () => {
    const g = game();
    Object.assign(g.hana, { alive: false, publiclyDead: true });
    g.start();
    g.tick(1);
    expect(g.night('amy').pairOffer).toBeNull();
    expect(g.help().ok).toBe(false);
    g.tick(PAIR_RULES.WORK_SEC - 0.9);
    expect(g.job.completed).toBe(true);
  });
});

describe('who can help', () => {
  it('takes one helper, who must be close, alive and free', () => {
    const g = game();
    expect(g.help().ok).toBe(false);
    g.start();
    expect(g.help('ben').ok).toBe(false);
    g.amy.alive = false;
    expect(g.help().ok).toBe(false);
    g.amy.alive = true;
    g.amy.watchingCctv = true;
    expect(g.help().ok).toBe(false);
    g.amy.watchingCctv = false;
    expect(g.help().ok).toBe(true);
    Object.assign(g.ben, { x: g.node.x, y: g.node.y });
    expect(g.help('ben').ok).toBe(false);
  });

  it.each(['alive', 'connected'] as const)('drops a helper who is no longer %s', key => {
    const g = game();
    g.start();
    g.help();
    g.tick(0.2);
    g.amy[key] = false;
    g.tick(0.1);
    expect(helperOf(g.room, g.hana.id)).toBeNull();
  });

  it('says nothing about a disguise or a cover task', () => {
    const g = game();
    Object.assign(g.hana, { disguisedAsBotId: g.ben.botId, disguisedName: 'ben' });
    g.job.fake = true;
    g.start();
    g.tick(0.3);
    expect(g.night('amy').pairOffer?.ownerName).toBe('ben');
    g.help();
    g.tick(0.3);
    expect(g.night('amy').pairJob?.partnerName).toBe('ben');
    expect(JSON.stringify([g.night('amy').pairJob, g.night('amy').pairOffer])).not.toMatch(/Hana|fake/);
  });

  it('never offers someone hidden in the dark', () => {
    const g = game({ visionStyle: 'hybrid_flashlight' });
    g.start();
    // Opposite sides of the console, further apart than an unlit player can see
    const sides = Array.from({ length: 24 }, (_, i) => (i * Math.PI) / 24).map(a => ({ x: Math.cos(a) * 60, y: Math.sin(a) * 60 }));
    const clear = sides.find(d =>
      hasLineOfSight(g.node.x + d.x, g.node.y + d.y, g.node.x - d.x, g.node.y - d.y, g.room.arena.walls)
    );
    if (!clear) throw new Error('no open spot');
    Object.assign(g.amy, { x: g.node.x + clear.x, y: g.node.y + clear.y, lightOff: true });
    Object.assign(g.hana, { x: g.node.x - clear.x, y: g.node.y - clear.y });
    expect(pairOfferFor(g.room, g.amy)).toBeNull();
    expect(g.help().ok).toBe(false);
    g.amy.lightOff = false;
    expect(pairOfferFor(g.room, g.amy)?.ownerName).toBe('Hana');
  });
});

describe('bots', () => {
  it.each(MAPS)('finish their two-person jobs on %s, often together', mapId => {
    let helped = 0;
    let done = 0;
    let all = 0;
    for (let i = 0; i < 3; i++) {
      const s = setup({ mapId, pairJobs: true, shiftClock: false, gameMode: 'sandbox' }, 8);
      s.rm.startMatch('host');
      const room = roomOf(s);
      room.sandboxBotsFrozen = false;
      for (const p of room.players.values()) Object.assign(p, { role: 'employee', faction: 'protagonist' });
      const pairs = new Set<string>();
      for (let t = 0; t < 180; t++) {
        s.tick(1);
        for (const [id, h] of room.night.pairs.helpers) pairs.add(`${id}:${h.ownerId}`);
      }
      helped += pairs.size;
      const jobs = [...room.players.values()].filter(p => p.isBot).flatMap(p => p.tasks.filter(t => t.pairWork !== null));
      all += jobs.length;
      done += jobs.filter(t => t.completed).length;
    }
    expect(helped).toBeGreaterThan(0);
    expect(done / all).toBeGreaterThan(0.8);
  }, 60000);
});
