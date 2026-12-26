import { describe, expect, it } from 'vitest';
import {
  GHOST_CONSTANTS,
  GHOST_WORDS,
  NIGHT_CONSTANTS,
  doorwayToKnock,
  getPlayableArena,
  type GhostWord,
  type HostSettings,
  type NightAction
} from '@ns13/shared';
import { MAPS, setup } from './server-helpers';

const { GHOST_COST, GHOST_ENERGY_START, GHOST_ENERGY_MAX, GHOST_ENERGY_PER_TASK } = NIGHT_CONSTANTS;
const KNOCK: NightAction = { kind: 'ghost_knock' };
const write = (word: string): NightAction => ({ kind: 'ghost_write', word: word as GhostWord });

const ARENA = getPlayableArena('basement_b2');
const BOARDS = ARENA.props.filter(p => p.kind === 'whiteboard');
const BOARD = BOARDS[0];
/** Open floor just in front of the first whiteboard. */
const AT_BOARD = { x: BOARD.x + BOARD.width / 2, y: BOARD.y + BOARD.height + 50 };

/** Sandbox keeps bots frozen and win checks off, so only the tested action changes anything. */
function match(settings: Partial<HostSettings> = {}) {
  const s = setup({ gameMode: 'sandbox', shiftClock: false, ...settings }, 5);
  const ids = { host: s.host.playerId, amy: s.join('amy').playerId, ben: s.join('ben').playerId };
  s.rm.startMatch('host');
  s.tick(0.05);
  const kill = (who: keyof typeof ids) => s.rm.debugDownPlayer(s.code, ids[who]);
  const put = (who: keyof typeof ids, at: { x: number; y: number }) => s.rm.setPlayerPositionForTest(who, at.x, at.y);
  const energy = (who: keyof typeof ids) => {
    s.tick(0.3);
    return s.privates.get(who)?.night.ghostEnergy ?? null;
  };
  /** Finishes one freshly given task, which takes a few seconds of match time. */
  const doTask = (who: keyof typeof ids) => {
    s.rm.debugGiveTask(s.code, ids[who], 'badge_pattern');
    const task = s.debug().players.find(p => p.id === ids[who])?.tasks.find(t => t.taskType === 'badge_pattern');
    const node = ARENA.taskNodes.find(n => n.id === task?.nextNodeId);
    if (!node) throw new Error('no badge console');
    put(who, node);
    expect(s.rm.taskStart(who, node.id).ok).toBe(true);
    s.tick(6);
    expect(s.rm.taskComplete(who, node.id)).toMatchObject({ ok: true });
  };
  const boards = (who: keyof typeof ids) => {
    s.tick(0.05);
    return s.snapshots.get(who)?.night.whiteboards ?? [];
  };
  return { ...s, ids, kill, put, energy, doTask, boards };
}

describe('ghost energy', () => {
  it('starts on death, is hidden while alive and trickles up slowly', () => {
    const m = match();
    expect(m.energy('amy')).toBeNull();
    m.kill('amy');
    expect(m.energy('amy')).toBe(GHOST_ENERGY_START);
    m.tick(10);
    expect(m.energy('amy')).toBe(GHOST_ENERGY_START + Math.floor(10.3 * GHOST_CONSTANTS.ENERGY_PER_SEC));
    m.tick(1000);
    expect(m.energy('amy')).toBe(GHOST_ENERGY_MAX);
  });

  it.each(['employee', 'saboteur'] as const)('pays a ghost with the %s role for each finished task', role => {
    const m = match();
    m.rm.debugSetRoles(m.code, { [m.ids.amy]: role });
    m.kill('amy');
    m.doTask('amy');
    const after = m.energy('amy') ?? 0;
    expect(after).toBeGreaterThanOrEqual(GHOST_ENERGY_START + GHOST_ENERGY_PER_TASK);
    expect(after).toBeLessThanOrEqual(GHOST_ENERGY_START + GHOST_ENERGY_PER_TASK + 3);
  });

  it('is not earned by tasks done while alive', () => {
    const m = match();
    m.doTask('amy');
    m.kill('amy');
    expect(m.energy('amy')).toBe(GHOST_ENERGY_START);
  });

  it('charges for a flicker and refuses one it cannot cover', () => {
    const m = match();
    m.kill('amy');
    expect(m.rm.ghostHaunt('amy').ok).toBe(true);
    expect(m.energy('amy')).toBe(GHOST_ENERGY_START - GHOST_COST.flicker);
    m.put('amy', AT_BOARD);
    m.tick(GHOST_CONSTANTS.ACT_GAP_SEC);
    expect(m.rm.nightAction('amy', write('RUN')).error).toMatch(/energy/);
    expect(m.boards('amy')).toEqual([]);
  });

  it('gives a voted-out player the same start', () => {
    const s = setup({ gameMode: 'sandbox', shiftClock: false, discussionSec: 15, votingSec: 30 });
    const names = ['amy', 'ben', 'cat', 'dan', 'eve'];
    const [amy] = names.map(n => s.join(n));
    s.rm.startMatch('host');
    s.tick(0.1);
    s.rm.handleSandboxCommand('host', { kind: 'force_meeting' });
    s.tick(16);
    for (const n of ['host', ...names]) s.rm.meetingVote(n, amy.playerId);
    for (let i = 0; i < 60 && s.debug().phase === 'meeting'; i++) s.tick(0.5);
    s.tick(0.3);
    expect(s.debug().players.find(p => p.id === amy.playerId)?.alive).toBe(false);
    expect(s.privates.get('amy')?.night.ghostEnergy).toBe(GHOST_ENERGY_START);
  });

  it('starts fresh in the next match', () => {
    const m = match();
    m.kill('amy');
    m.rm.ghostHaunt('amy');
    m.rm.returnToLobby('host');
    m.rm.startMatch('host');
    m.kill('amy');
    expect(m.energy('amy')).toBe(GHOST_ENERGY_START);
  });
});

describe('knock', () => {
  it('sounds at the nearest doorway for those in earshot, without naming the ghost', () => {
    const m = match();
    m.kill('amy');
    m.put('amy', AT_BOARD);
    const door = doorwayToKnock(ARENA, AT_BOARD);
    if (!door) throw new Error('no doorway near the board');
    const room = GHOST_CONSTANTS.KNOCK_HEAR_RADIUS;
    m.put('host', { x: door.x, y: door.y + room - 10 });
    m.put('ben', { x: door.x, y: door.y + room + 10 });
    m.fx.length = 0;
    expect(m.rm.nightAction('amy', KNOCK).ok).toBe(true);
    m.tick(0.05);
    const heard = m.fx.filter(f => f.fx.kind === 'knock');
    expect(heard.map(f => f.socketId).sort()).toEqual(['amy', 'host']);
    for (const f of heard) {
      expect(f.fx).toEqual({ kind: 'knock', x: Math.round(door.x), y: Math.round(door.y) });
    }
    expect(m.energy('amy')).toBe(GHOST_ENERGY_START - GHOST_COST.knock);
  });

  it('needs a doorway in reach, and costs nothing when there is none', () => {
    const m = match();
    m.kill('amy');
    m.put('amy', { x: 0, y: 0 });
    expect(doorwayToKnock(ARENA, { x: 0, y: 0 })).toBeNull();
    expect(m.rm.nightAction('amy', KNOCK).error).toMatch(/doorway/);
    expect(m.energy('amy')).toBe(GHOST_ENERGY_START);
  });

  it('follows the doorways of a replaced arena', () => {
    const door = doorwayToKnock(ARENA, AT_BOARD);
    if (!door) throw new Error('no doorway near the board');
    const sealed = {
      ...ARENA,
      walls: [
        ...ARENA.walls,
        { id: 'seal_h', x1: door.x - 200, y1: door.y, x2: door.x + 200, y2: door.y, kind: 'SOLID' as const },
        { id: 'seal_v', x1: door.x, y1: door.y - 200, x2: door.x, y2: door.y + 200, kind: 'SOLID' as const }
      ]
    };
    expect(doorwayToKnock(sealed, AT_BOARD)).not.toEqual(door);
  });
});

describe('whiteboard words', () => {
  function writer(settings: Partial<HostSettings> = {}) {
    const m = match(settings);
    m.kill('amy');
    m.tick(30);
    m.put('amy', AT_BOARD);
    m.put('host', { x: AT_BOARD.x, y: AT_BOARD.y + 20 });
    return m;
  }

  it('accepts only listed words', () => {
    const m = writer();
    const before = m.energy('amy');
    for (const bad of ['BEN DID IT', 'run', '', '__proto__', 5, null, undefined, {}, ['RUN']]) {
      const action = { kind: 'ghost_write', word: bad } as unknown as NightAction;
      expect(m.rm.nightAction('amy', action).ok).toBe(false);
    }
    expect(m.energy('amy')).toBe(before);
    expect(m.rm.nightAction('amy', write(GHOST_WORDS[0])).ok).toBe(true);
  });

  it('shows the word to those who can see the board, with no author', () => {
    const m = writer();
    const far = ARENA.rooms.find(r => Math.hypot(r.x - BOARD.x, r.y - BOARD.y) > 900);
    if (!far) throw new Error('no far room');
    m.put('ben', { x: far.x + far.width / 2, y: far.y + far.height / 2 });
    expect(m.rm.nightAction('amy', write('LIAR')).ok).toBe(true);
    const view = { propId: BOARD.id, x: BOARD.x + BOARD.width / 2, y: BOARD.y + BOARD.height / 2, word: 'LIAR' };
    expect(m.boards('host')).toEqual([view]);
    expect(m.boards('ben')).toEqual([]);
    m.kill('ben');
    expect(m.boards('ben')).toEqual([view]);
  });

  it('is hidden by a wall even at close range', () => {
    const m = writer();
    expect(m.rm.nightAction('amy', write('DARK')).ok).toBe(true);
    m.put('host', { x: AT_BOARD.x, y: BOARD.y - 60 });
    expect(m.boards('host')).toEqual([]);
  });

  it('replaces the old word, and fades in time', () => {
    const m = writer();
    m.rm.nightAction('amy', write('RUN'));
    m.tick(200 - GHOST_CONSTANTS.WORD_LIFETIME_SEC);
    m.kill('ben');
    m.tick(30);
    m.put('ben', AT_BOARD);
    m.rm.nightAction('ben', write('HIDE'));
    expect(m.boards('host').map(b => b.word)).toEqual(['HIDE']);
    m.tick(GHOST_CONSTANTS.WORD_LIFETIME_SEC + 0.1);
    expect(m.boards('amy')).toEqual([]);
  });

  it('survives until the next meeting ends', () => {
    const m = writer({ discussionSec: 15, votingSec: 30 });
    m.rm.nightAction('amy', write('TRUST'));
    const bell = ARENA.bellPos;
    if (!bell) throw new Error('no bell');
    m.put('host', bell);
    expect(m.rm.meetingEmergency('host')).toMatchObject({ ok: true });
    expect(m.debug().phase).toBe('meeting');
    expect(m.boards('amy')).toHaveLength(1);
    expect(m.rm.nightAction('amy', write('RUN')).error).toMatch(/not active/);
    expect(m.rm.nightAction('amy', KNOCK).ok).toBe(false);
    for (let i = 0; i < 90 && m.debug().phase === 'meeting'; i++) m.tick(1);
    expect(m.debug().phase).toBe('playing');
    expect(m.boards('amy')).toEqual([]);
  });

  it('needs a board in reach', () => {
    const m = writer();
    m.put('amy', { x: BOARD.x, y: BOARD.y + BOARD.height + GHOST_CONSTANTS.WRITE_REACH + 5 });
    expect(m.rm.nightAction('amy', write('RUN')).error).toMatch(/closer/);
  });
});

describe('who may haunt, and how often', () => {
  it('refuses the living and rooms with haunting off', () => {
    const m = match();
    m.put('amy', AT_BOARD);
    expect(m.rm.nightAction('amy', KNOCK).ok).toBe(false);
    expect(m.rm.nightAction('amy', write('RUN')).ok).toBe(false);
    const off = match({ ghostHaunts: false });
    off.kill('amy');
    off.put('amy', AT_BOARD);
    expect(off.rm.nightAction('amy', KNOCK).ok).toBe(false);
    expect(off.energy('amy')).toBeNull();
  });

  it('shares a short pause between the kinds and counts them all in the stats', () => {
    const m = match();
    m.kill('amy');
    m.tick(400);
    m.put('amy', AT_BOARD);
    expect(m.rm.ghostHaunt('amy').ok).toBe(true);
    expect(m.rm.nightAction('amy', KNOCK).error).toMatch(/settling/);
    m.tick(0.3);
    expect(m.privates.get('amy')?.night.ghostWaitSec).toBeGreaterThan(3);
    m.tick(GHOST_CONSTANTS.ACT_GAP_SEC);
    expect(m.rm.nightAction('amy', KNOCK).ok).toBe(true);
    m.tick(GHOST_CONSTANTS.ACT_GAP_SEC);
    expect(m.rm.nightAction('amy', write('VENT')).ok).toBe(true);
    m.rm.debugSetRoles(
      m.code,
      Object.fromEntries(m.debug().players.map(p => [p.id, p.id === m.ids.ben ? 'saboteur' : 'employee']))
    );
    m.rm.handleSandboxCommand('host', { kind: 'toggle_win_checks' });
    m.kill('ben');
    m.tick(0.1);
    const stats = m.debug().outcome?.playerStats.find(p => p.playerId === m.ids.amy);
    expect(stats?.haunts).toBe(3);
  });

  it('limits haunts across all ghosts', () => {
    const m = match();
    m.kill('amy');
    m.kill('ben');
    m.kill('host');
    m.tick(200);
    for (const who of ['amy', 'ben', 'host'] as const) {
      m.put(who, AT_BOARD);
      expect(m.rm.ghostHaunt(who).ok).toBe(true);
    }
    m.tick(GHOST_CONSTANTS.ACT_GAP_SEC + 0.1);
    expect(m.rm.nightAction('amy', KNOCK).error).toMatch(/settling/);
    m.tick(GHOST_CONSTANTS.ROOM_BURST_WINDOW_SEC - GHOST_CONSTANTS.ACT_GAP_SEC);
    expect(m.rm.nightAction('amy', KNOCK).ok).toBe(true);
  });
});

it('has ghost bots knock and write without flooding the floor', () => {
  const m = match();
  m.kill('amy');
  for (const b of m.debug().players.filter(p => p.isBot)) m.rm.debugDownPlayer(m.code, b.id);
  m.rm.handleSandboxCommand('host', { kind: 'toggle_bots_frozen' });
  m.fx.length = 0;
  const words = new Set<string>();
  for (let i = 0; i < 900; i++) {
    m.tick(1);
    for (const b of m.snapshots.get('amy')?.night.whiteboards ?? []) words.add(b.word);
  }
  expect(words.size).toBeGreaterThan(0);
  for (const w of words) expect(GHOST_WORDS).toContain(w);
  const knocks = m.fx.filter(f => f.socketId === 'amy' && f.fx.kind === 'knock').length;
  const flickers = m.fx.filter(f => f.socketId === 'amy' && f.fx.kind === 'haunt').length;
  expect(knocks + flickers).toBeLessThanOrEqual(900 / 15);
});

describe.each(MAPS)('%s', mapId => {
  it('has at least two whiteboards a player can stand near', () => {
    expect(getPlayableArena(mapId).props.filter(p => p.kind === 'whiteboard').length).toBeGreaterThanOrEqual(2);
  });

  it('finishes full bot matches with a sensible amount of haunting', () => {
    const s = setup({ mapId, votingSec: 30, discussionSec: 15 }, 8);
    s.rm.startMatch('host');
    let t = 0;
    for (; s.debug().phase !== 'ended' && t < 1200; t++) s.tick(1);
    const { phase, outcome } = s.debug();
    expect(phase).toBe('ended');
    const haunts = outcome?.playerStats.reduce((sum, p) => sum + p.haunts, 0) ?? 0;
    expect(haunts).toBeLessThanOrEqual(Math.ceil(t / 15) + 1);
  });
});
