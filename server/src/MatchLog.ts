import type {
  MatchAward,
  OfferRecap,
  MatchPlayerStats,
  MatchTimelineEntry,
  MatchTimelineKind,
  SecretGoalRecap
} from '@ns13/shared';
import { goalRecap } from './GoalEngine.js';
import { offerRecap } from './OfferEngine.js';
import { shiftTimeLabel } from './ShiftClock.js';
import type { ManagedRoom, MatchLog, ServerPlayer } from './serverTypes.js';

/** Keeps an endless sandbox session from growing the log forever. */
const MAX_TIMELINE = 300;

export function createMatchLog(): MatchLog {
  return { timeline: [], stats: new Map() };
}

export function statsFor(room: ManagedRoom, playerId: string): MatchPlayerStats {
  let s = room.log.stats.get(playerId);
  if (!s) {
    s = {
      playerId,
      tasksCompleted: 0,
      tasksAssigned: 0,
      takedowns: 0,
      bodiesReported: 0,
      votesCast: 0,
      correctVotes: 0,
      sabotagesFixed: 0,
      haunts: 0,
      distancePx: 0,
      diedAtSec: null
    };
    room.log.stats.set(playerId, s);
  }
  return s;
}

export function isThreat(p: ServerPlayer): boolean {
  return p.faction === 'antagonist' || p.role === 'rogue_agent';
}

export function roomNameAt(room: ManagedRoom, x: number, y: number): string | null {
  return (
    room.arena.rooms.find(r => x >= r.x && x <= r.x + r.width && y >= r.y && y <= r.y + r.height)?.name ?? null
  );
}

function buildEntry(
  room: ManagedRoom,
  kind: MatchTimelineKind,
  text: string,
  extra: { actorId?: string | null; targetId?: string | null; roomName?: string | null }
): MatchTimelineEntry {
  return {
    atSec: Math.round(room.elapsedSec),
    clockLabel: shiftTimeLabel(room),
    kind,
    actorId: extra.actorId ?? null,
    targetId: extra.targetId ?? null,
    roomName: extra.roomName ?? null,
    text
  };
}

export function logEvent(
  room: ManagedRoom,
  kind: MatchTimelineKind,
  text: string,
  extra: { actorId?: string | null; targetId?: string | null; roomName?: string | null } = {}
): void {
  room.log.timeline.push(buildEntry(room, kind, text, extra));
  if (room.log.timeline.length > MAX_TIMELINE) room.log.timeline.shift();
}

export function markDead(room: ManagedRoom, player: ServerPlayer): void {
  statsFor(room, player.id).diedAtSec = Math.round(room.elapsedSec * 10) / 10;
}

interface AwardCandidate {
  id: string;
  isProtagonist: boolean;
  stats: MatchPlayerStats;
}

/** First candidate with the highest score, so ties always go to the earlier seat. */
function topBy(
  candidates: readonly AwardCandidate[],
  score: (c: AwardCandidate) => number,
  minimum: number
): AwardCandidate | null {
  let best: AwardCandidate | null = null;
  for (const c of candidates) {
    if (score(c) >= minimum && (!best || score(c) > score(best))) best = c;
  }
  return best;
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

export function computeAwards(candidates: readonly AwardCandidate[]): MatchAward[] {
  const awards: MatchAward[] = [];
  const give = (id: MatchAward['id'], title: string, c: AwardCandidate | null, detail: (s: MatchPlayerStats) => string) => {
    if (c) awards.push({ id, playerId: c.id, title, detail: detail(c.stats) });
  };
  const crew = candidates.filter(c => c.isProtagonist);

  give('employee_of_the_month', 'Employee of the Month', topBy(crew, c => c.stats.tasksCompleted, 3), s =>
    `Finished ${plural(s.tasksCompleted, 'task')}`
  );
  give('serial_offender', 'Serial Offender', topBy(candidates, c => c.stats.takedowns, 2), s =>
    plural(s.takedowns, 'takedown')
  );
  give('sharp_eye', 'Sharp Eye', topBy(crew, c => c.stats.correctVotes, 1), s =>
    `Voted for a real threat ${s.correctVotes} of ${plural(s.votesCast, 'time')}`
  );
  give('handyman', 'Handyman', topBy(candidates, c => c.stats.sabotagesFixed, 1), s =>
    `Fixed ${plural(s.sabotagesFixed, 'sabotage')}`
  );
  give('marathon', 'Marathon Shift', topBy(candidates, c => c.stats.distancePx, 5000), s =>
    `Walked ${s.distancePx.toLocaleString('en-US')} px`
  );
  give('poltergeist', 'Poltergeist', topBy(candidates, c => c.stats.haunts, 2), s =>
    `Haunted the living ${plural(s.haunts, 'time')}`
  );

  const died = candidates.filter(c => c.stats.diedAtSec !== null);
  give('first_out', 'First Out', topBy(died, c => -(c.stats.diedAtSec ?? 0), -Infinity), s =>
    `Gone after ${Math.round(s.diedAtSec ?? 0)}s`
  );

  // Only for a survivor who clearly stayed put: under half the group's average distance.
  const average = candidates.reduce((sum, c) => sum + c.stats.distancePx, 0) / Math.max(1, candidates.length);
  const still = candidates.filter(c => c.stats.diedAtSec === null && c.stats.distancePx < average / 2);
  give('wallflower', 'Wallflower', topBy(still, c => -c.stats.distancePx, -Infinity), () =>
    'Survived while barely moving'
  );
  return awards;
}

/** Everything about the match that must stay secret until it is over. */
export function buildMatchRecap(
  room: ManagedRoom,
  reason: string
): { timeline: MatchTimelineEntry[]; playerStats: MatchPlayerStats[]; awards: MatchAward[]; goals: SecretGoalRecap[]; offer: OfferRecap | null } {
  const candidates = [...room.players.values()].map(p => {
    const real = p.tasks.filter(t => !t.fake);
    const logged = statsFor(room, p.id);
    return {
      id: p.id,
      isProtagonist: p.faction === 'protagonist',
      stats: {
        ...logged,
        tasksAssigned: real.length,
        tasksCompleted: real.filter(t => t.completed).length,
        distancePx: Math.round(logged.distancePx)
      }
    };
  });
  return {
    timeline: [...room.log.timeline, buildEntry(room, 'match_end', reason, {})],
    goals: room.settings.secretGoals ? goalRecap(room) : [],
    offer: offerRecap(room),
    playerStats: candidates.map(c => c.stats),
    awards: computeAwards(candidates)
  };
}
