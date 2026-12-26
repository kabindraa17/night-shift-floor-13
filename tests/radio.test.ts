import { describe, expect, it } from 'vitest';
import { RADIO_RULES, type HostSettings, type NightAction } from '@ns13/shared';
import type { ManagedRoom, ServerPlayer } from '../server/src/serverTypes';
import { MAPS, setup } from './server-helpers';

const roomOf = (s: ReturnType<typeof setup>) =>
  (s.rm as unknown as { rooms: Map<string, ManagedRoom> }).rooms.get(s.code) as ManagedRoom;

function game(settings: Partial<HostSettings> = {}) {
  const s = setup({ gameMode: 'sandbox', mapId: 'floor13', shiftClock: false, autoFillBots: false, radio: true, ...settings });
  for (const n of ['amy', 'ben', 'cal', 'dee', 'eve']) s.join(n);
  expect(s.rm.startMatch('host').ok).toBe(true);
  const room = roomOf(s);
  const by = (name: string) => [...room.players.values()].find(p => p.name === name) as ServerPlayer;
  const killer = by('eve');
  Object.assign(killer, { role: 'saboteur', faction: 'antagonist' });
  const place = room.arena.rooms[1];
  const send = (who: string, extra: Partial<Extract<NightAction, { kind: 'radio_send' }>> = {}) =>
    s.rm.nightAction(who, { kind: 'radio_send', phrase: 'at', roomId: place.id, toId: null, personId: null, ...extra });
  const heard = (who: string) => {
    const radio = s.privates.get(who)?.night.radio;
    if (!radio) throw new Error('no radio');
    return radio.messages;
  };
  return { ...s, room, by, killer, place, send, heard };
}

describe('talking', () => {
  it('reaches everyone, or only the person it is for', () => {
    const g = game();
    expect(g.send('host').ok).toBe(true);
    for (const n of ['amy', 'eve']) expect(g.heard(n)).toMatchObject([{ heard: 'all', fromName: 'Hana', text: `I'm in ${g.place.name}.` }]);
    expect(g.send('amy', { toId: g.by('ben').id }).ok).toBe(true);
    expect(g.heard('ben').at(-1)).toMatchObject({ heard: 'me', fromName: 'amy' });
    expect(g.heard('amy').at(-1)).toMatchObject({ heard: 'mine', toName: 'ben' });
    for (const n of ['host', 'cal', 'eve']) expect(g.heard(n)).toHaveLength(1);
  });

  it('does not let message numbers hint at private talk', () => {
    const g = game();
    g.send('amy', { toId: g.by('ben').id });
    g.send('host');
    expect(g.heard('cal')[0].id).toBe('r1');
  });

  it('makes people wait between messages and keeps a short history', () => {
    const g = game();
    g.send('host');
    expect(g.send('host').ok).toBe(false);
    for (let i = 0; i < RADIO_RULES.HISTORY + 2; i++) {
      g.tick(RADIO_RULES.SEND_COOLDOWN_SEC + 0.1);
      expect(g.send('host').ok).toBe(true);
    }
    expect(g.heard('amy')).toHaveLength(RADIO_RULES.HISTORY);
  });

  it('refuses the dead, people in vents and made-up requests', () => {
    const g = game();
    const bad = [
      { phrase: 'constructor' }, { phrase: 'saw' }, { phrase: 'saw', personId: 'nobody' }, { phrase: 'manager' },
      { roomId: 'nowhere' }, { roomId: null }, { toId: 'nobody' }, { toId: 7 }, { toId: g.by('Hana').id }
    ];
    for (const extra of bad) expect(g.send('host', extra as never).ok, JSON.stringify(extra)).toBe(false);
    g.by('Hana').inShaftId = g.room.arena.shafts[0].id;
    expect(g.send('host').ok).toBe(false);
    g.by('amy').alive = false;
    expect(g.send('amy').ok).toBe(false);
  });

  it('never reveals an undiscovered death', () => {
    const g = game();
    const amy = g.by('amy');
    amy.alive = false;
    expect(g.send('host', { toId: amy.id }).ok).toBe(true);
    expect(g.send('ben', { phrase: 'saw', personId: amy.id }).ok).toBe(true);
    amy.publiclyDead = true;
    expect(g.send('cal', { toId: amy.id }).ok).toBe(false);
  });

  it('gives a disguised Mimic the voice of the player it copied', () => {
    const g = game();
    Object.assign(g.killer, { disguisedAsBotId: g.by('ben').botId, disguisedName: 'ben' });
    g.send('eve');
    expect(g.heard('host')[0]).toMatchObject({ fromName: 'ben', fromBotId: g.by('ben').botId });
    expect(JSON.stringify(g.heard('host'))).not.toContain('eve');
  });

  it('is off when the host turns it off', () => {
    const g = game({ radio: false });
    expect(g.send('host').ok).toBe(false);
    g.tick(0.3);
    expect(g.privates.get('host')?.night.radio).toBeNull();
  });
});

describe('meddling', () => {
  it('is for killers only, and not while suspended', () => {
    const g = game();
    g.tick(21);
    for (const kind of ['radio_jam', 'radio_tap'] as const) expect(g.rm.nightAction('host', { kind }).ok).toBe(false);
    expect(g.privates.get('host')?.night.radio?.killer).toBeNull();
    g.room.night.punish.suspendedId = g.killer.id;
    expect(g.rm.nightAction('eve', { kind: 'radio_jam' }).ok).toBe(false);
  });

  it('turns every message into static while jammed, naming nobody', () => {
    const g = game();
    expect(g.rm.nightAction('eve', { kind: 'radio_jam' }).ok).toBe(false);
    g.tick(21);
    expect(g.rm.nightAction('eve', { kind: 'radio_jam' }).ok).toBe(true);
    g.send('host');
    for (const n of ['host', 'amy', 'eve']) expect(g.heard(n)[0]).toMatchObject({ text: null, fromName: null, fromBotId: null });
    g.tick(RADIO_RULES.JAM_SEC + 0.1);
    g.send('host');
    expect(g.heard('amy')[1].text).not.toBeNull();
    expect(g.rm.nightAction('eve', { kind: 'radio_jam' }).ok).toBe(false);
  });

  it('lets a killer overhear private messages for a while', () => {
    const g = game();
    expect(g.rm.nightAction('eve', { kind: 'radio_tap' }).ok).toBe(true);
    g.send('host', { toId: g.by('amy').id });
    expect(g.heard('eve')).toMatchObject([{ heard: 'tapped', fromName: 'Hana', toName: 'amy' }]);
    // Nobody is told that someone listened
    expect(g.heard('amy')).toMatchObject([{ heard: 'me', toName: null }]);
    g.tick(RADIO_RULES.TAP_SEC + 0.1);
    g.send('host', { toId: g.by('amy').id });
    expect(g.heard('eve')).toHaveLength(1);
  });
});

it('can be heard by the Night Manager', () => {
  const g = game({ nightManager: true });
  g.room.night.manager.active = true;
  const before = g.room.night.manager.noises.length;
  g.send('host');
  expect(g.room.night.manager.noises.length).toBe(before + 1);
});

it.each(MAPS)('bots on %s talk now and then, without flooding it', mapId => {
  const s = setup({ mapId, radio: true, pairJobs: true, shiftClock: false, gameMode: 'sandbox' }, 8);
  s.rm.startMatch('host');
  const room = roomOf(s);
  room.sandboxBotsFrozen = false;
  for (const p of room.players.values()) Object.assign(p, { role: 'employee', faction: 'protagonist' });
  s.tick(150);
  const count = room.night.radio.inbox.get(room.hostId)?.count ?? 0;
  expect(count).toBeGreaterThanOrEqual(2);
  expect(count).toBeLessThanOrEqual(9);
}, 30000);
