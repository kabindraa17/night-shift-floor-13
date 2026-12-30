import { describe, expect, it } from 'vitest';
import { OFFER_RULES, SHIFT_CLOCK_CONSTANTS, baseSeats, seatsFor, type HostSettings, type Vec2 } from '@ns13/shared';
import { createBotBrain } from '../server/src/BotController';
import { buildMeetingView, callEmergency, castVote, finishVoting, reportBody, sendChat, startMeeting } from '../server/src/MeetingEngine';
import {
  answerPhone,
  elevatorPos,
  hasSafePassage,
  offerViewFor,
  replyToOffer,
  tickOffer,
  type Deal,
  type OfferState
} from '../server/src/OfferEngine';
import type { ManagedRoom, ServerPlayer } from '../server/src/serverTypes';
import { evaluateWinCondition } from '../server/src/WinChecker';
import { DT, MAPS, setup } from './server-helpers';

const NAMES = ['amy', 'ben', 'cat', 'dan', 'eve'] as const;

/** Six humans who only move when a test moves them. */
function night(settings: Partial<HostSettings> = {}) {
  const s = setup({ gameMode: 'offer', mapId: 'floor13', ...settings });
  const ids: Record<string, string> = { host: s.host.playerId };
  for (const n of NAMES) ids[n] = s.join(n).playerId;
  const before = structuredClone(roomOf(s).settings);
  expect(s.rm.startMatch('host').ok).toBe(true);
  const room = roomOf(s);
  const p = (n: string): ServerPlayer => {
    const found = room.players.get(ids[n]);
    if (!found) throw new Error(n);
    return found;
  };
  const o = (): OfferState => {
    if (!room.offer) throw new Error('not in The Offer');
    return room.offer;
  };
  const put = (n: string, at: Vec2) => Object.assign(p(n), { x: at.x, y: at.y, vx: 0, vy: 0 });
  const everyone = ['host', ...NAMES];
  /** Puts these people in the elevator and everyone else far from it. */
  const board = (...aboard: string[]) => {
    const at = elevatorPos(room);
    const far = [...o().phones].sort((a, b) => Math.hypot(b.x - at.x, b.y - at.y) - Math.hypot(a.x - at.x, a.y - at.y))[0];
    for (const n of everyone) put(n, aboard.includes(n) ? at : far);
  };
  const ring = (index = 0) => {
    const phone = o().phones[index];
    o().ring = { phone, untilSec: room.elapsedSec + OFFER_RULES.RING_SEC };
    return phone;
  };
  const give = (n: string, deal: Partial<Deal> = {}): Deal => {
    const full: Deal = {
      playerId: ids[n],
      kind: 'miss_stop',
      roomId: null,
      targetId: null,
      terms: 'A favor.',
      status: 'open',
      progressSec: 0,
      safePassage: false,
      clockLabel: '1:00 AM',
      roomName: 'Somewhere',
      ...deal
    };
    o().deals.push(full);
    return full;
  };
  /** Advances only the mode itself, so nobody is caught halfway through a test. */
  const run = (sec: number) => {
    for (let t = 0; t < sec - 1e-9; t += DT) {
      room.elapsedSec += DT;
      tickOffer(room, DT);
    }
  };
  const clockAt = (hour: number) => {
    if (!room.clock) throw new Error('no clock');
    room.clock.sec = hour * room.clock.hourSec;
  };
  const stop = (...aboard: string[]) => {
    clockAt(OFFER_RULES.STOP_HOURS[o().stopsDone]);
    run(DT);
    board(...aboard);
    run(OFFER_RULES.BOARDING_SEC + DT);
  };
  const sixAm = (...aboard: string[]) => {
    o().stopsDone = OFFER_RULES.STOP_HOURS.length;
    board(...aboard);
    clockAt(SHIFT_CLOCK_CONSTANTS.HOURS);
    run(DT);
  };
  const vote = (...votes: Array<[voter: string, target: string]>) => {
    if (!room.meeting) throw new Error('no meeting');
    room.meeting.stage = 'voting';
    for (const [voter, target] of votes) expect(castVote(room, p(voter), ids[target] ?? 'skip').ok).toBe(true);
    finishVoting(room);
    if (!room.meeting.result) throw new Error('no result');
    return room.meeting.result;
  };
  const fate = (n: string) => o().fates?.get(ids[n]);
  return { ...s, before, ids, room, p, o, put, board, ring, give, run, clockAt, stop, sixAm, vote, fate };
}

function roomOf(s: ReturnType<typeof setup>): ManagedRoom {
  const room = (s.rm as unknown as { rooms: Map<string, ManagedRoom> }).rooms.get(s.code);
  if (!room) throw new Error('room is gone');
  return room;
}

describe('The Offer: setup', () => {
  it('has too few seats for everyone at every size and power', () => {
    for (let n = 6; n <= 12; n++) {
      expect(baseSeats(n)).toBeGreaterThanOrEqual(2);
      expect(seatsFor(n, 0)).toBe(baseSeats(n));
      expect(seatsFor(n, 79)).toBe(baseSeats(n));
      expect(seatsFor(n, 80)).toBe(baseSeats(n) + 1);
      expect(seatsFor(n, 100)).toBeLessThanOrEqual(n / 2);
    }
  });

  it('starts everyone as an employee with the Night Manager and the clock on', () => {
    const g = night({ shiftClock: false, nightManager: false, shiftHourSec: 20, secretGoals: true, evidence: true });
    expect([...g.room.players.values()].every(p => p.role === 'employee')).toBe(true);
    expect(g.room.settings).toMatchObject({ shiftClock: true, nightManager: true, secretGoals: false, evidence: false });
    expect(g.room.settings.shiftHourSec).toBeGreaterThanOrEqual(OFFER_RULES.MIN_HOUR_SEC);
  });

  it("gives the host's own settings back in the lobby", () => {
    const g = night({ shiftClock: false, nightManager: false, shiftHourSec: 20 });
    expect(g.rm.returnToLobby('host').ok).toBe(true);
    expect(g.room.settings).toEqual(g.before);
    expect(g.room.offer).toBeNull();
  });

  it('does not exist in the other modes', () => {
    const s = setup({ gameMode: 'vanilla', mapId: 'floor13' }, 5);
    s.rm.startMatch('host');
    const room = roomOf(s);
    const host = [...room.players.values()][0];
    expect(room.offer).toBeNull();
    expect(offerViewFor(room, host)).toBeNull();
    expect(answerPhone(room, host).ok).toBe(false);
    expect([...room.players.values()].some(p => p.role !== 'employee')).toBe(true);
  });

  it('refuses body reports and the emergency bell', () => {
    const g = night();
    g.rm.debugDownPlayer(g.code, g.ids.ben, true);
    g.put('amy', g.p('ben'));
    expect(reportBody(g.room, g.p('amy')).ok).toBe(false);
    g.put('amy', elevatorPos(g.room));
    expect(callEmergency(g.room, g.p('amy')).ok).toBe(false);
    expect(g.room.phase).toBe('playing');
  });

  it('places a reachable phone in most rooms of every map', () => {
    for (const mapId of MAPS) {
      const g = night({ mapId });
      const phones = g.o().phones;
      expect(phones.length).toBeGreaterThanOrEqual(6);
      expect(new Set(phones.map(p => p.roomId)).size).toBe(phones.length);
    }
  });
});

describe('The Offer: phones', () => {
  it('calls the Night Manager to a phone nobody answers, and logs it', () => {
    const g = night();
    const phone = g.ring();
    g.run(OFFER_RULES.RING_SEC + DT);
    expect(g.o().ring).toBeNull();
    expect(g.o().callLog).toMatchObject([{ roomName: phone.roomName, answered: false }]);
    const m = g.room.night.manager;
    expect(m.active ? m.noises.length > 0 : m.call !== null).toBe(true);
  });

  it('makes the offer only to the person who answers', () => {
    const g = night();
    const phone = g.ring();
    g.put('amy', { x: phone.x + OFFER_RULES.PHONE_RADIUS + 5, y: phone.y });
    expect(answerPhone(g.room, g.p('amy')).ok).toBe(false);
    g.put('amy', phone);
    g.put('ben', phone);
    expect(answerPhone(g.room, g.p('amy')).ok).toBe(true);
    expect(offerViewFor(g.room, g.p('amy'))?.call?.terms).toBeTruthy();
    expect(offerViewFor(g.room, g.p('ben'))?.call).toBeNull();
    expect(replyToOffer(g.room, g.p('ben'), true).ok).toBe(false);
    expect(replyToOffer(g.room, g.p('amy'), true).ok).toBe(true);
    expect(offerViewFor(g.room, g.p('amy'))?.debt?.status).toBe('open');
    expect(offerViewFor(g.room, g.p('ben'))?.debt).toBeNull();
    // The log everyone reads says a phone was answered, and nothing about who
    expect(JSON.stringify(g.o().callLog)).not.toMatch(/amy/);
  });

  it('counts silence and walking away as a refusal', () => {
    const g = night();
    for (const leave of [false, true]) {
      const phone = g.ring();
      g.put('amy', phone);
      expect(answerPhone(g.room, g.p('amy')).ok).toBe(true);
      if (leave) g.put('amy', { x: phone.x + OFFER_RULES.PHONE_RADIUS * 3, y: phone.y });
      g.run(leave ? DT : OFFER_RULES.CALL_SEC + DT);
      expect(g.o().call).toBeNull();
    }
    expect(g.o().refused.get(g.ids.amy)).toBe(2);
    expect(g.o().deals).toHaveLength(0);
  });

  it('never sells more seats than there were at the start', () => {
    const g = night();
    g.give('ben');
    g.give('cat', { status: 'paid' });
    const phone = g.ring();
    g.put('amy', phone);
    answerPhone(g.room, g.p('amy'));
    expect(offerViewFor(g.room, g.p('amy'))?.call).toMatchObject({ terms: null, reward: null });
    replyToOffer(g.room, g.p('amy'), true);
    expect(g.o().deals).toHaveLength(2);
  });
});

describe('The Offer: deals', () => {
  it('darkens the room when someone stands still in it', () => {
    const g = night();
    const phone = g.o().phones[2];
    const deal = g.give('amy', { kind: 'lights_out', roomId: phone.roomId });
    g.put('amy', phone);
    g.p('amy').vx = 100;
    g.run(OFFER_RULES.LIGHTS_OUT_SEC + 1);
    expect(deal.status).toBe('open');
    g.p('amy').vx = 0;
    g.run(OFFER_RULES.LIGHTS_OUT_SEC + 1);
    expect(deal.status).toBe('paid');
    expect(g.o().cutRoomIds.has(phone.roomId)).toBe(true);
  });

  it('sends the Night Manager after whoever is pointed out', () => {
    const g = night();
    const deal = g.give('amy', { kind: 'point_out', targetId: g.ids.ben });
    g.board('amy');
    g.run(OFFER_RULES.POINT_OUT_SEC + 1);
    expect(deal.progressSec).toBe(0);
    g.board('amy', 'ben');
    g.run(OFFER_RULES.POINT_OUT_SEC + 0.5);
    expect(deal.status).toBe('paid');
    expect(g.o().pointedOut?.playerId).toBe(g.ids.ben);
  });

  it('settles a missed stop one way or the other when the doors close', () => {
    const g = night();
    const kept = g.give('amy');
    const broke = g.give('ben');
    g.stop('ben', 'cat', 'dan');
    expect(kept.status).toBe('paid');
    expect(broke.status).toBe('broken');
  });

  it('only grants safe passage once the favor is done', () => {
    const g = night();
    const deal = g.give('amy', { safePassage: true });
    expect(hasSafePassage(g.room, g.ids.amy)).toBe(false);
    deal.status = 'paid';
    expect(hasSafePassage(g.room, g.ids.amy)).toBe(true);
  });
});

describe('The Offer: elevator stops', () => {
  it('lets only the people inside talk, vote and read the call log', () => {
    const g = night();
    g.o().callLog.push({ clockLabel: '1:00 AM', roomName: 'Lab', answered: true });
    g.stop('host', 'ben', 'cat');
    expect(g.room.meeting?.kind).toBe('elevator');
    const inside = buildMeetingView(g.room, g.p('ben'));
    const outside = buildMeetingView(g.room, g.p('amy'));
    expect(inside?.offer).toMatchObject({ attending: true, callLog: [{ roomName: 'Lab' }] });
    expect(outside?.offer).toMatchObject({ attending: false, callLog: [] });
    expect(sendChat(g.room, g.p('amy'), 'hello').ok).toBe(false);
    if (g.room.meeting) g.room.meeting.stage = 'voting';
    expect(castVote(g.room, g.p('amy'), g.ids.ben).ok).toBe(false);
    // Three votes are all of them, so the vote ends without the absent
    for (const n of ['host', 'ben', 'cat']) expect(castVote(g.room, g.p(n), g.ids.amy).ok).toBe(true);
    expect(g.o().marks.get(g.ids.amy)).toBe(1);
    expect(g.p('amy').alive).toBe(true);
  });

  it('does nothing on a tie', () => {
    const g = night();
    g.stop('host', 'ben');
    expect(g.vote(['host', 'ben'], ['ben', 'host']).reason).toBe('tie');
    expect(g.o().marks.size).toBe(0);
  });

  it('leaves without a meeting when fewer than two are aboard', () => {
    const g = night();
    g.stop('host');
    expect(g.room.meeting).toBeNull();
    expect(g.o().stopsDone).toBe(1);
  });
});

describe('The Offer: 6 AM', () => {
  it('leaves behind everyone who is not in the elevator, without a vote when all fit', () => {
    const g = night();
    g.sixAm('host', 'ben');
    expect(g.room.meeting).toBeNull();
    expect([g.fate('host'), g.fate('ben'), g.fate('amy')]).toEqual(['escaped', 'escaped', 'missed']);
    const outcome = evaluateWinCondition(g.room);
    expect(outcome?.winner).toBe('survivors');
    expect([...(outcome?.winnerIds ?? [])].sort()).toEqual([g.ids.host, g.ids.ben].sort());
  });

  it('keeps whoever still owes a favor, which frees their place', () => {
    const g = night();
    g.give('amy');
    g.sixAm('host', 'amy', 'ben');
    expect(g.fate('amy')).toBe('collected');
    expect(g.room.meeting).toBeNull();
  });

  it('votes off as many as do not fit, counting earlier marks', () => {
    const g = night();
    g.o().marks.set(g.ids.cat, 1);
    g.sixAm('host', 'amy', 'ben', 'cat');
    expect(g.room.meeting?.kind).toBe('last_elevator');
    if (g.room.meeting) g.room.meeting.stage = 'voting';
    expect(castVote(g.room, g.p('host'), 'skip').ok).toBe(false);
    expect(castVote(g.room, g.p('host'), g.ids.dan).ok).toBe(false);
    const result = g.vote(['host', 'ben'], ['amy', 'ben'], ['ben', 'cat']);
    expect(result.reason).toBe('left_behind');
    expect(['host', 'amy', 'ben', 'cat'].map(g.fate)).toEqual(['escaped', 'escaped', 'voted_off', 'voted_off']);
  });

  it('cannot vote off a reserved seat, and says so', () => {
    const g = night();
    g.give('amy', { status: 'paid' });
    g.sixAm('host', 'amy', 'ben');
    const result = g.vote(['host', 'amy'], ['ben', 'amy'], ['amy', 'ben']);
    expect(g.fate('amy')).toBe('escaped');
    expect(g.fate('ben')).toBe('voted_off');
    expect(result.revealText).toContain('amy');
  });

  it('goes to the Night Manager when nobody gets out', () => {
    const g = night();
    g.sixAm();
    expect(evaluateWinCondition(g.room)).toMatchObject({ winner: 'night_manager', winnerIds: [] });
  });

  it('shows every deal in the recap', () => {
    const g = night();
    g.give('amy', { status: 'paid', terms: 'Do it.' });
    g.sixAm('host', 'amy');
    const amy = evaluateWinCondition(g.room)?.offer?.people.find(p => p.playerId === g.ids.amy);
    expect(amy).toMatchObject({ fate: 'escaped', deals: [{ terms: 'Do it.', status: 'paid' }] });
  });
});

describe('The Offer: whole matches', () => {
  it.each(MAPS)('bots finish the night on %s', mapId => {
    const s = setup({ gameMode: 'offer', mapId, rearrange: true, pairJobs: true, radio: true, discussionSec: 15, votingSec: 30 }, 8);
    const room = roomOf(s);
    s.rm.startMatch('host');
    const host = [...room.players.values()].find(p => !p.isBot);
    if (!host) throw new Error('no host');
    host.isBot = true;
    host.brain = createBotBrain(host.x, host.y);
    for (let i = 0; i < 1500 && room.phase !== 'ended'; i++) s.tick(1);
    expect(room.phase).toBe('ended');
    const people = room.outcome?.offer?.people ?? [];
    expect(people).toHaveLength(9);
    expect(people.filter(p => p.fate === 'escaped').length).toBeLessThanOrEqual(room.outcome?.offer?.seats ?? 0);
  });

  it('keeps the classic meeting open to everyone', () => {
    const s = setup({ gameMode: 'vanilla', mapId: 'floor13' }, 5);
    s.rm.startMatch('host');
    const room = roomOf(s);
    const host = [...room.players.values()][0];
    startMeeting(room, 'emergency', host, null);
    const view = buildMeetingView(room, host);
    expect(view?.offer).toBeNull();
    expect(room.meeting?.attendees).toBeNull();
  });
});
