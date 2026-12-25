import type { MatchOutcome } from '@ns13/shared';
import { matchKey, recordMatch, sanitizeProfile, type AchievementSpec, type Profile } from './profile';

const STORAGE_KEY = 'ns13.profile';

export function loadProfile(): Profile {
  try {
    return sanitizeProfile(JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? 'null'));
  } catch {
    return sanitizeProfile(null);
  }
}

/** Counts a finished match at most once and returns the achievements it unlocked. */
export function saveMatch(roomCode: string, playerId: string, outcome: MatchOutcome): AchievementSpec[] {
  const before = loadProfile();
  const { profile, unlocked } = recordMatch(before, outcome, playerId, matchKey(roomCode, playerId, outcome), Date.now());
  if (profile === before) return [];
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
  } catch {
    return [];
  }
  return unlocked;
}

export function clearProfile(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Nothing was stored
  }
}
