import { describe, expect, it } from 'vitest';
import { SOCIAL_CONSTANTS, getPlayableArena } from '@ns13/shared';
import type { EmoteId } from '@ns13/shared';
import { setup } from './server-helpers';

/** Sandbox keeps bots frozen and win checks off, so only the tested action changes anything. */
function match() {
  const s = setup({ gameMode: 'sandbox' }, 5);
  const amy = s.join('amy');
  const ben = s.join('ben');
  s.rm.startMatch('host');
  s.tick(DTS);
  return { ...s, amy, ben };
}
const DTS = 0.05;

describe('emotes', () => {
  it('shows for its duration, obeys the cooldown and rejects unknown ids', () => {
    const { rm, host, tick, snapshots } = setup();
    expect(rm.playerEmote('host', 'nope' as EmoteId).ok).toBe(false);
    expect(rm.playerEmote('host', 'wave').ok).toBe(true);
    expect(rm.playerEmote('host', 'laugh').ok).toBe(false);
    tick(0.1);
    const mine = () => snapshots.get('host')?.players.find(p => p.id === host.playerId)?.emote;
    expect(mine()).toBe('wave');
    tick(SOCIAL_CONSTANTS.EMOTE_DURATION_SEC);
    expect(mine()).toBeNull();
  });

  it('never shows a ghost emote to the living', () => {
    const { rm, code, amy, ben, tick, snapshots, states } = match();
    rm.debugDownPlayer(code, amy.playerId);
    rm.debugDownPlayer(code, ben.playerId);
    expect(rm.playerEmote('amy', 'heart').ok).toBe(true);
    tick(0.05);
    expect(snapshots.get('ben')?.players.find(p => p.id === amy.playerId)?.emote).toBe('heart');
    expect(snapshots.get('host')?.players.some(p => p.id === amy.playerId || p.emote)).toBe(false);
    rm.leaveRoom('ben'); // forces a room-wide summary
    expect(states.at(-1)?.players.every(p => p.emote === null && p.x === 0 && p.y === 0)).toBe(true);
  });

  it('is refused inside a shaft and cleared when a mimic changes face', () => {
    const { rm, code, amy, ben, tick, snapshots } = match();
    const shaft = getPlayableArena('basement_b2').shafts[0];
    rm.debugSetRoles(code, { [amy.playerId]: 'mimic' });
    rm.setPlayerPositionForTest('amy', shaft.x, shaft.y);
    rm.setPlayerPositionForTest('ben', shaft.x + 40, shaft.y);
    rm.setPlayerPositionForTest('host', shaft.x + 80, shaft.y); // near enough to see it happen
    rm.playerEmote('amy', 'laugh');
    expect(rm.actionPrimary('amy', ben.playerId).ok).toBe(true);
    tick(0.05);
    const seen = snapshots.get('host')?.players.find(p => p.x === shaft.x && p.y === shaft.y);
    expect(seen).toMatchObject({ name: 'ben', emote: null });
    expect(rm.shaftToggle('amy').ok).toBe(true);
    tick(2);
    expect(rm.playerEmote('amy', 'wave').ok).toBe(false);
  });
});

describe('haunt', () => {
  it('reaches nearby living players and ghosts without naming the ghost', () => {
    const { rm, code, amy, ben, tick, fx, privates } = match();
    expect(rm.ghostHaunt('amy').ok).toBe(false);
    rm.debugDownPlayer(code, amy.playerId);
    rm.setPlayerPositionForTest('amy', 900, 600);
    rm.setPlayerPositionForTest('host', 900, 600 + SOCIAL_CONSTANTS.HAUNT_RADIUS - 10);
    rm.setPlayerPositionForTest('ben', 900 + SOCIAL_CONSTANTS.HAUNT_RADIUS + 60, 600);
    fx.length = 0;
    expect(rm.ghostHaunt('amy').ok).toBe(true);
    expect(fx.map(f => f.socketId).sort()).toEqual(['amy', 'host']);
    expect(fx[0].fx).toEqual({ kind: 'haunt', x: 900, y: 600 });
    expect(rm.ghostHaunt('amy').ok).toBe(false);
    tick(0.05);
    expect(privates.get('amy')?.hauntCooldownSec).toBeGreaterThan(19);
    expect(privates.get('host')?.hauntCooldownSec ?? null).toBeNull();
    tick(SOCIAL_CONSTANTS.HAUNT_COOLDOWN_SEC);
    expect(rm.ghostHaunt('amy').ok).toBe(true);
    expect(ben.playerId).toBeTruthy();
  });

  it('can be switched off by the host', () => {
    const s = setup({ gameMode: 'sandbox', ghostHaunts: false }, 5);
    const amy = s.join('amy');
    s.rm.startMatch('host');
    s.rm.debugDownPlayer(s.code, amy.playerId);
    expect(s.rm.ghostHaunt('amy').ok).toBe(false);
    s.tick(0.3);
    expect(s.privates.get('amy')?.hauntCooldownSec).toBeNull();
  });
});
