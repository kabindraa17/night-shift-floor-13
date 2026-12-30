import { describe, expect, it } from 'vitest';
import type { ChatMessage, MeetingResult, MeetingSeat } from '@ns13/shared';
import { bubbleSize, hear, placeBubbles, readingMs, type HeardLine, type Rect, type Speaker } from '../client/src/components/elevator/bubbles';
import { TAG_LINE, faceOf, layoutCrowd, rowShifts, rowSizes } from '../client/src/components/elevator/crowdLayout';
import { describePerson, lastElevatorOutcome, shortName, sortPeople } from '../client/src/components/elevator/people';

const seat = (id: string, patch: Partial<MeetingSeat> = {}): MeetingSeat => ({
  playerId: id,
  name: id.toUpperCase(),
  botId: 'elena',
  alive: true,
  isCaller: false,
  hasVoted: false,
  connected: true,
  ...patch
});

const said = (id: string, senderId: string, text = 'Hello.', patch: Partial<ChatMessage> = {}): ChatMessage => ({
  id,
  senderId,
  senderName: senderId,
  senderBotId: 'elena',
  channel: 'living',
  text,
  quick: false,
  atMs: 0,
  ...patch
});

const result = (punishedNames: string[], votes: Record<string, number>): MeetingResult => ({
  ejectedId: null,
  ejectedName: null,
  ejectedBotId: null,
  reason: 'left_behind',
  punishedNames,
  punishmentVotes: null,
  revealText: '',
  tallies: Object.entries(votes).map(([targetId, count]) => ({ targetId, count, voterIds: [] }))
});

const overlaps = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

describe('sortPeople', () => {
  const seats = [seat('me'), seat('a'), seat('b'), seat('c', { alive: false }), seat('d', { alive: false })];

  it('splits people by where they are, with the local player in front', () => {
    const { inside, absent, dead } = sortPeople(seats, { attendeeIds: ['me', 'a', 'd'], marks: [{ playerId: 'b', count: 2 }] }, 'me');
    expect(inside.map(p => p.playerId)).toEqual(['a', 'me']);
    expect(absent.map(p => [p.playerId, p.marks])).toEqual([['b', 2]]);
    // Someone who died after boarding is no longer standing there.
    expect(dead.map(p => p.playerId)).toEqual(['c', 'd']);
  });

  it('describes a person without relying on looks', () => {
    const [p] = sortPeople([seat('a', { hasVoted: true, connected: false })], { attendeeIds: ['a'], marks: [{ playerId: 'a', count: 1 }] }, 'me').inside;
    expect(describePerson(p, { picked: true, myVote: false })).toBe(
      'A. 1 vote against them at 6 AM. has voted. disconnected. picked, not confirmed'
    );
  });

  it('shortens bot names only', () => {
    expect(shortName('Rose [BOT]')).toEqual({ text: 'Rose', isBot: true });
    expect(shortName('Rose')).toEqual({ text: 'Rose', isBot: false });
  });
});

describe('lastElevatorOutcome', () => {
  const inside = sortPeople(
    ['a', 'b', 'c', 'd'].map(id => seat(id)),
    { attendeeIds: ['a', 'b', 'c', 'd'], marks: [{ playerId: 'c', count: 2 }] },
    'x'
  ).inside;
  const ids = (r: MeetingResult) => {
    const o = lastElevatorOutcome(r, inside);
    return { staying: o.staying.map(p => p.playerId), spared: o.spared.map(p => p.playerId), leaving: o.leaving.map(p => p.playerId) };
  };

  it('spots a reserved seat by the votes it survived, counting votes from the stops', () => {
    expect(ids(result(['B'], { a: 1, b: 1 }))).toEqual({ staying: ['b'], spared: ['c'], leaving: ['a', 'd'] });
  });

  it('does not call a tie a reserved seat', () => {
    expect(ids(result(['C', 'A'], { a: 1, b: 1 }))).toEqual({ staying: ['c', 'a'], spared: [], leaving: ['b', 'd'] });
  });

  it('reveals nobody when nobody stays', () => {
    expect(ids(result([], { a: 3 })).spared).toEqual([]);
  });
});

describe('layoutCrowd', () => {
  const cars = [
    [664, 673],
    [370, 363],
    [330, 330],
    [800, 473],
    [560, 200]
  ];

  it('puts everyone in two or three rows with no row much longer than another', () => {
    for (const narrow of [true, false]) {
      for (let n = 2; n <= 12; n++) {
        const rows = rowSizes(n, narrow);
        expect(rows.reduce((a, b) => a + b, 0)).toBe(n);
        expect([2, 3]).toContain(rows.length);
        expect(Math.max(...rows) - Math.min(...rows)).toBeLessThanOrEqual(1);
      }
    }
  });

  it('keeps every name inside the car and off every other name, while people overlap', () => {
    for (const [w, h] of cars) {
      for (let n = 1; n <= 12; n++) {
        const { spots, spacing } = layoutCrowd(n, w, h);
        expect(spots).toHaveLength(n);
        const names = spots.map(s => ({ x: s.x - spacing / 2 + 2, y: s.top - TAG_LINE - 2, w: spacing - 4, h: TAG_LINE + 2 }));
        names.forEach((a, i) => {
          expect(a.x).toBeGreaterThanOrEqual(0);
          expect(a.x + a.w).toBeLessThanOrEqual(w);
          expect(a.y).toBeGreaterThanOrEqual(0);
          for (const b of names.slice(i + 1)) expect(overlaps(a, b)).toBe(false);
        });
        if (n > 1 && h > 300) expect(spacing).toBeLessThan(spots[0].size);
      }
    }
  });

  it('lets the back rows look out between the people in front', () => {
    for (const narrow of [true, false]) {
      for (let n = 2; n <= 12; n++) {
        const sizes = rowSizes(n, narrow);
        const places = rowShifts(sizes).map((shift, row) => (sizes[row] - 1) / 2 + shift);
        places.slice(1).forEach((place, row) => {
          const apart = Math.abs(place - places[row]) % 1;
          expect(apart).toBe(0.5);
        });
      }
    }
  });

  it('draws nothing before the car has a size', () => {
    expect(layoutCrowd(5, 0, 0).spots).toEqual([]);
    expect(layoutCrowd(0, 500, 500).spots).toEqual([]);
  });
});

describe('hear', () => {
  it('shows a message for a few seconds, longer for longer ones', () => {
    const heard = hear([], [said('1', 'a')], 1000);
    expect(heard).toHaveLength(1);
    expect(hear(heard, [], 1000 + readingMs('Hello.') - 1)).toHaveLength(1);
    expect(hear(heard, [], 1000 + readingMs('Hello.'))).toEqual([]);
    expect(readingMs('x'.repeat(140))).toBeLessThanOrEqual(10_000);
  });

  it('keeps one bubble a person and leaves ghosts out', () => {
    const heard = hear(hear([], [said('1', 'a'), said('2', 'b')], 0), [said('3', 'a'), said('4', 'g', 'Boo', { channel: 'ghost' })], 10);
    expect(heard.map(l => l.message.id)).toEqual(['2', '3']);
  });
});

describe('placeBubbles', () => {
  const longest = 'word '.repeat(28);

  /** A full car, with a name tag of the given height over everyone. */
  const crowd = (n: number, w: number, h: number, tagH = 18) => {
    const { spots, spacing } = layoutCrowd(n, w, h);
    const names = spots.map(s => ({ x: s.x - spacing / 2 + 2, y: s.top - tagH, w: spacing - 4, h: tagH }));
    const speakers = new Map(spots.map((s, i): [string, Speaker] => [`p${i}`, { x: s.x, y: names[i].y }]));
    return { names, speakers, faces: spots.map(faceOf) };
  };
  const line = (id: number, text: string): HeardLine => ({ message: said(`m${id}`, `p${id}`, text), untilMs: 1 });

  it('always shows the newest message, never over a name or another bubble', () => {
    for (const [w, h] of [[664, 673], [370, 363]]) {
      for (const n of [2, 6, 12]) {
        const { names, speakers, faces } = crowd(n, w, h);
        for (let newest = 0; newest < n; newest++) {
          const lines = [line((newest + 1) % n, 'It was not me.'), line(newest, longest)];
          const placed = placeBubbles(lines, speakers, names, faces, { w, h }, 3);
          expect(placed.map(p => p.line)).toContain(lines[1]);
          placed.forEach((b, i) => {
            expect(b.x).toBeGreaterThanOrEqual(0);
            expect(b.x + b.w).toBeLessThanOrEqual(w);
            expect(b.y).toBeGreaterThanOrEqual(0);
            for (const other of [...names, ...placed.slice(i + 1)]) expect(overlaps(b, other)).toBe(false);
          });
        }
      }
    }
  });

  it('keeps off faces when there is a free wall nearby', () => {
    const { names, speakers, faces } = crowd(6, 664, 673);
    const [bubble] = placeBubbles([line(4, 'I was alone.')], speakers, names, faces, { w: 664, h: 673 }, 3);
    expect(faces.some(f => overlaps(f, bubble))).toBe(false);
  });

  it('lets the oldest go when there are too many', () => {
    const { names, speakers, faces } = crowd(6, 664, 673);
    const lines = [0, 1, 2, 3].map(i => line(i, 'Hi.'));
    expect(placeBubbles(lines, speakers, names, faces, { w: 664, h: 673 }, 3).map(p => p.line)).toEqual(lines.slice(1));
  });

  it('ignores people who are not in the elevator', () => {
    const { names, speakers, faces } = crowd(2, 664, 673);
    expect(placeBubbles([line(9, 'Hi.')], speakers, names, faces, { w: 664, h: 673 }, 3)).toEqual([]);
  });

  it('cuts a text short only when it has to', () => {
    expect(bubbleSize('Hi.', 230).lines).toBe(1);
    expect(bubbleSize(longest, 230, 2).lines).toBe(2);
    expect(bubbleSize(longest, 230).h).toBeGreaterThan(bubbleSize(longest, 380).h);
  });
});
