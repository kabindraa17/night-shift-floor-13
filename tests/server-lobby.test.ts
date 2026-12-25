import { describe, expect, it } from 'vitest';
import type { HostSettings } from '@ns13/shared';
import { setup } from './server-helpers';

describe('settings', () => {
  it('accepts the new options and ignores invalid values', () => {
    const { rm, states } = setup();
    rm.updateSettings('host', { botDifficulty: 'veteran', ghostHaunts: false, isPublic: true });
    expect(states.at(-1)?.settings).toMatchObject({ botDifficulty: 'veteran', ghostHaunts: false, isPublic: true });
    const before = states.at(-1)?.settings;
    rm.updateSettings('host', {
      botDifficulty: 'god',
      ghostHaunts: 'no',
      isPublic: 1,
      mapId: 'atlantis',
      gameMode: 'constructor',
      votingSec: Number.NaN,
      shiftHourSec: '90'
    } as unknown as Partial<HostSettings>);
    expect(states.at(-1)?.settings).toEqual(before);
  });
});

describe('kick', () => {
  it('removes a player and invalidates their reconnect token', () => {
    const { rm, code, join, kicked, debug } = setup();
    const amy = join('amy');
    expect(rm.kickPlayer('host', amy.playerId).ok).toBe(true);
    expect(kicked).toEqual([expect.objectContaining({ roomCode: code, socketId: 'amy' })]);
    expect(debug().players).toHaveLength(1);
    expect(rm.reconnectPlayer('amy2', code, amy.reconnectToken).ok).toBe(false);
    expect(rm.updateName('amy', 'Ghost').ok).toBe(false);
  });

  it('works on bots, and is refused for non-hosts, yourself and running matches', () => {
    const { rm, host, join, debug } = setup({}, 6);
    const amy = join('amy');
    expect(rm.kickPlayer('amy', host.playerId).ok).toBe(false);
    expect(rm.kickPlayer('host', host.playerId).ok).toBe(false);
    const bot = debug().players.find(p => p.isBot);
    expect(rm.kickPlayer('host', bot?.id ?? '').ok).toBe(true);
    rm.startMatch('host');
    expect(rm.kickPlayer('host', amy.playerId).ok).toBe(false);
  });
});

describe('transfer host', () => {
  it('only hands the room to a connected human', () => {
    const { rm, join, debug, states } = setup({}, 1);
    const amy = join('amy');
    const ben = join('ben');
    rm.handleDisconnect('ben');
    expect(rm.transferHost('amy', amy.playerId).ok).toBe(false);
    expect(rm.transferHost('host', debug().players.find(p => p.isBot)?.id ?? '').ok).toBe(false);
    expect(rm.transferHost('host', ben.playerId).ok).toBe(false);
    expect(rm.transferHost('host', amy.playerId).ok).toBe(true);
    expect(states.at(-1)?.hostId).toBe(amy.playerId);
    expect(rm.addBot('host').ok).toBe(false);
    expect(rm.addBot('amy').ok).toBe(true);
    rm.leaveRoom('ben');
    rm.leaveRoom('amy');
    rm.leaveRoom('host');
  });
});

describe('public rooms', () => {
  it('lists only public, non-sandbox rooms and says honestly if you can join', () => {
    const { rm, code } = setup();
    expect(rm.listPublicRooms()).toEqual([]);
    rm.updateSettings('host', { isPublic: true });
    expect(rm.listPublicRooms()).toEqual([
      expect.objectContaining({ code, hostName: 'Hana', humans: 1, seated: 1, joinable: true })
    ]);
    for (let i = 0; i < 11; i++) rm.addBot('host');
    expect(rm.listPublicRooms()[0]).toMatchObject({ seated: 12, joinable: false });
    expect(rm.joinRoom('amy', code, 'amy').ok).toBe(false);
    rm.removeBot('host');
    rm.startMatch('host');
    expect(rm.listPublicRooms()[0]).toMatchObject({ phase: 'playing', joinable: false });
    rm.returnToLobby('host');
    rm.updateSettings('host', { gameMode: 'sandbox' });
    expect(rm.listPublicRooms()).toEqual([]);
  });
});

it('survives a broken input packet', () => {
  const { rm, tick } = setup();
  const bad = [{}, { seq: 1, moveX: Number.NaN, moveY: 0, aimAngle: 0 }, { seq: 2, moveX: '1', moveY: null }];
  for (const b of bad) rm.applyPlayerInput('host', b as never);
  tick(0.2);
  const pos = rm.getPlayerPosition('host');
  expect(Number.isFinite(pos?.x) && Number.isFinite(pos?.y)).toBe(true);
  rm.applyPlayerInput('host', { seq: 3, moveX: 1, moveY: 0, aimAngle: 0 });
  tick(0.2);
  expect(rm.getPlayerPosition('host')?.x).toBeGreaterThan(pos?.x ?? 0);
});
