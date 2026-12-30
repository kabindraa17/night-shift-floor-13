import type { MeetingResult, MeetingSeat, OfferMeetingView } from '@ns13/shared';

/** A player as the elevator screens show them. */
export interface Person extends MeetingSeat {
  isMe: boolean;
  /** Votes already standing against them for 6 AM. */
  marks: number;
}

export interface PeopleByPlace {
  inside: Person[];
  /** Alive, but not in the elevator. */
  absent: Person[];
  dead: Person[];
}

/** The local player comes last inside, which puts them in the front row, where they are easy to find. */
export function sortPeople(
  seats: readonly MeetingSeat[],
  offer: Pick<OfferMeetingView, 'attendeeIds' | 'marks'>,
  localPlayerId: string
): PeopleByPlace {
  const people = seats.map(seat => ({
    ...seat,
    isMe: seat.playerId === localPlayerId,
    marks: offer.marks.find(m => m.playerId === seat.playerId)?.count ?? 0
  }));
  const isInside = (p: Person): boolean => offer.attendeeIds.includes(p.playerId);
  return {
    inside: people.filter(p => p.alive && isInside(p)).sort((a, b) => Number(a.isMe) - Number(b.isMe)),
    absent: people.filter(p => p.alive && !isInside(p)),
    dead: people.filter(p => !p.alive)
  };
}

export interface LastElevatorOutcome {
  staying: Person[];
  /** Voted against more than someone who stays, yet still going: their seat was reserved. */
  spared: Person[];
  leaving: Person[];
}

/** The server names who stays. Who was spared follows from the votes, which everyone can see. */
export function lastElevatorOutcome(result: MeetingResult, inside: readonly Person[]): LastElevatorOutcome {
  const against = (p: Person): number =>
    (result.tallies.find(t => t.targetId === p.playerId)?.count ?? 0) + p.marks;
  const staying = result.punishedNames.flatMap(name => inside.find(p => p.name === name) ?? []);
  const fewest = Math.min(...staying.map(against));
  const others = inside.filter(p => !staying.includes(p));
  return {
    staying,
    spared: others.filter(p => against(p) > fewest),
    leaving: others.filter(p => against(p) <= fewest)
  };
}

/** Bots carry "[BOT]" in their name. In a crowd there is only room for a small icon instead. */
export function shortName(name: string): { text: string; isBot: boolean } {
  const text = name.replace(/\s*\[BOT\]$/, '');
  return { text, isBot: text !== name };
}

export const votesText = (count: number): string => (count === 1 ? '1 vote' : `${count} votes`);

/** What a screen reader hears for a person in the scene or on the "Not here" list. */
export function describePerson(p: Person, state: { picked: boolean; myVote: boolean }): string {
  return [
    p.isMe ? `${p.name}, you` : p.name,
    p.marks > 0 ? `${votesText(p.marks)} against them at 6 AM` : '',
    p.hasVoted ? 'has voted' : '',
    p.connected ? '' : 'disconnected',
    state.myVote ? 'you voted for them' : state.picked ? 'picked, not confirmed' : ''
  ]
    .filter(Boolean)
    .join('. ');
}
