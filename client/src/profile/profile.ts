import { ROLE_SPECS, type Faction, type MatchOutcome, type MatchPlayerStats, type RoleId } from '@ns13/shared';

export interface Tally {
  played: number;
  won: number;
}

export interface Profile {
  matches: number;
  wins: number;
  streak: number;
  bestStreak: number;
  tasks: number;
  takedowns: number;
  bodiesReported: number;
  correctVotes: number;
  byFaction: Record<Faction, Tally>;
  byRole: Partial<Record<RoleId, Tally>>;
  achievements: Partial<Record<AchievementId, number>>;
  /** Keys of the most recent matches already counted. */
  counted: string[];
}

export type AchievementId =
  | 'first_shift'
  | 'first_win'
  | 'night_regular'
  | 'hot_streak'
  | 'every_side'
  | 'whole_payroll'
  | 'perfect_shift'
  | 'century'
  | 'clean_sweep'
  | 'never_caught'
  | 'lie_detector'
  | 'first_responder'
  | 'thirteenth_hour'
  | 'side_hustle';

interface MatchContext {
  profile: Profile;
  outcome: MatchOutcome;
  role: RoleId;
  won: boolean;
  goalDone: boolean;
  survived: boolean;
  stats: MatchPlayerStats | undefined;
}

export interface AchievementSpec {
  id: AchievementId;
  name: string;
  description: string;
  earned: (ctx: MatchContext) => boolean;
}

export const ACHIEVEMENTS: readonly AchievementSpec[] = [
  { id: 'first_shift', name: 'Clocked In', description: 'Finish your first match.', earned: c => c.profile.matches >= 1 },
  { id: 'first_win', name: 'Paid Overtime', description: 'Win a match.', earned: c => c.won },
  { id: 'night_regular', name: 'Night Regular', description: 'Finish 13 matches.', earned: c => c.profile.matches >= 13 },
  { id: 'hot_streak', name: 'Hot Streak', description: 'Win 3 matches in a row.', earned: c => c.profile.streak >= 3 },
  {
    id: 'every_side',
    name: 'Office Politics',
    description: 'Win as the crew, as an Antagonist and as a Third Party.',
    earned: c => Object.values(c.profile.byFaction).every(t => t.won > 0)
  },
  {
    id: 'whole_payroll',
    name: 'Whole Payroll',
    description: 'Play every role.',
    earned: c => (Object.keys(ROLE_SPECS) as RoleId[]).every(r => (c.profile.byRole[r]?.played ?? 0) > 0)
  },
  {
    id: 'perfect_shift',
    name: 'Perfect Shift',
    description: 'Finish every task you were given.',
    earned: c =>
      ROLE_SPECS[c.role].countsTowardTaskBar &&
      c.stats !== undefined &&
      c.stats.tasksAssigned > 0 &&
      c.stats.tasksCompleted >= c.stats.tasksAssigned
  },
  { id: 'century', name: 'Hundred-Task Hand', description: 'Complete 100 tasks in total.', earned: c => c.profile.tasks >= 100 },
  { id: 'clean_sweep', name: 'Clean Sweep', description: 'Make 3 takedowns in one match.', earned: c => (c.stats?.takedowns ?? 0) >= 3 },
  {
    id: 'never_caught',
    name: 'Never Caught',
    description: 'Win as an Antagonist without being eliminated.',
    earned: c => c.won && c.survived && ROLE_SPECS[c.role].faction === 'antagonist'
  },
  {
    id: 'lie_detector',
    name: 'Lie Detector',
    description: 'Vote for a real threat twice in one match.',
    earned: c => (c.stats?.correctVotes ?? 0) >= 2
  },
  {
    id: 'first_responder',
    name: 'First Responder',
    description: 'Report 5 bodies in total.',
    earned: c => c.profile.bodiesReported >= 5
  },
  {
    id: 'thirteenth_hour',
    name: 'The 13th Hour',
    description: 'Be alive at the end of a match that reached The 13th Hour.',
    earned: c => c.survived && c.outcome.timeline.some(e => e.kind === 'thirteenth_hour')
  },
  { id: 'side_hustle', name: 'Side Hustle', description: 'Finish a secret goal.', earned: c => c.goalDone }
];

const MAX_COUNTED = 40;

export function emptyProfile(): Profile {
  return {
    matches: 0,
    wins: 0,
    streak: 0,
    bestStreak: 0,
    tasks: 0,
    takedowns: 0,
    bodiesReported: 0,
    correctVotes: 0,
    byFaction: {
      protagonist: { played: 0, won: 0 },
      antagonist: { played: 0, won: 0 },
      neutral: { played: 0, won: 0 }
    },
    byRole: {},
    achievements: {},
    counted: []
  };
}

/**
 * Identifies one finished match from this player's seat. The server resends the same outcome after a
 * reconnect, so hashing it recognizes a match that was already counted.
 */
export function matchKey(roomCode: string, playerId: string, outcome: MatchOutcome): string {
  const text = JSON.stringify([outcome.winner, outcome.stats, outcome.roleReveal, outcome.timeline, outcome.playerStats]);
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = (Math.imul(h, 33) ^ text.charCodeAt(i)) >>> 0;
  return `${roomCode}:${playerId}:${h.toString(36)}`;
}

function bump(t: Tally | undefined, won: boolean): Tally {
  return { played: (t?.played ?? 0) + 1, won: (t?.won ?? 0) + (won ? 1 : 0) };
}

/** Adds a finished match. Returns the same profile object when there is nothing to count. */
export function recordMatch(
  profile: Profile,
  outcome: MatchOutcome,
  playerId: string,
  key: string,
  nowMs: number
): { profile: Profile; unlocked: AchievementSpec[] } {
  const me = outcome.roleReveal.find(r => r.playerId === playerId);
  if (!me || profile.counted.includes(key)) return { profile, unlocked: [] };

  const won = outcome.winnerIds.includes(playerId);
  const stats = outcome.playerStats.find(s => s.playerId === playerId);
  const faction = ROLE_SPECS[me.role].faction;
  const streak = won ? profile.streak + 1 : 0;

  const next: Profile = {
    matches: profile.matches + 1,
    wins: profile.wins + (won ? 1 : 0),
    streak,
    bestStreak: Math.max(profile.bestStreak, streak),
    tasks: profile.tasks + (stats?.tasksCompleted ?? 0),
    takedowns: profile.takedowns + (stats?.takedowns ?? 0),
    bodiesReported: profile.bodiesReported + (stats?.bodiesReported ?? 0),
    correctVotes: profile.correctVotes + (stats?.correctVotes ?? 0),
    byFaction: { ...profile.byFaction, [faction]: bump(profile.byFaction[faction], won) },
    byRole: { ...profile.byRole, [me.role]: bump(profile.byRole[me.role], won) },
    achievements: { ...profile.achievements },
    counted: [...profile.counted, key].slice(-MAX_COUNTED)
  };

  // Outcomes from an older server have no goals
  const goalDone = (outcome.goals ?? []).some(g => g.playerId === playerId && g.done);
  const ctx: MatchContext = { profile: next, outcome, role: me.role, won, goalDone, survived: me.alive, stats };
  const unlocked = ACHIEVEMENTS.filter(a => next.achievements[a.id] === undefined && a.earned(ctx));
  for (const a of unlocked) next.achievements[a.id] = nowMs;
  return { profile: next, unlocked };
}

function count(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0;
}

function tally(v: unknown): Tally {
  const t = (typeof v === 'object' && v !== null ? v : {}) as Partial<Record<keyof Tally, unknown>>;
  return { played: count(t.played), won: count(t.won) };
}

/** Rebuilds a valid profile from whatever was in storage. */
export function sanitizeProfile(raw: unknown): Profile {
  const base = emptyProfile();
  if (typeof raw !== 'object' || raw === null) return base;
  const p = raw as Partial<Record<keyof Profile, unknown>>;
  const factions = (p.byFaction ?? {}) as Partial<Record<Faction, unknown>>;
  const roles = (p.byRole ?? {}) as Partial<Record<RoleId, unknown>>;
  const earned = (p.achievements ?? {}) as Partial<Record<AchievementId, unknown>>;
  for (const role of Object.keys(ROLE_SPECS) as RoleId[]) {
    if (roles[role] !== undefined) base.byRole[role] = tally(roles[role]);
  }
  for (const a of ACHIEVEMENTS) {
    if (typeof earned[a.id] === 'number') base.achievements[a.id] = earned[a.id] as number;
  }
  return {
    ...base,
    matches: count(p.matches),
    wins: count(p.wins),
    streak: count(p.streak),
    bestStreak: count(p.bestStreak),
    tasks: count(p.tasks),
    takedowns: count(p.takedowns),
    bodiesReported: count(p.bodiesReported),
    correctVotes: count(p.correctVotes),
    byFaction: {
      protagonist: tally(factions.protagonist),
      antagonist: tally(factions.antagonist),
      neutral: tally(factions.neutral)
    },
    counted: Array.isArray(p.counted) ? p.counted.filter((k): k is string => typeof k === 'string').slice(-MAX_COUNTED) : []
  };
}
