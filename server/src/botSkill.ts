import type { BotDifficulty } from '@ns13/shared';

export interface BotSkill {
  /** Seconds between role, sighting and body checks. */
  thinkSec: number;
  reportDelayMinSec: number;
  reportDelayRandSec: number;
  /** Chance to take in a takedown, stun or shaft use that happens in view. */
  noticeChance: number;
  memorySize: number;
  sightingSize: number;
  /** How far back a sighting still counts in a meeting. */
  recallSec: number;
  /** Chance to throw the vote away on a guess. */
  wildVoteChance: number;
  /** Ignores claims made by someone who has been caught red-handed. */
  distrustsAccused: boolean;
  /** Scales the distance at which a killer worries about witnesses. */
  cautionScale: number;
  taskExtraMinSec: number;
  taskExtraRandSec: number;
}

export const BOT_SKILLS: Record<BotDifficulty, BotSkill> = {
  trainee: {
    thinkSec: 0.9,
    reportDelayMinSec: 1.6,
    reportDelayRandSec: 1.6,
    noticeChance: 0.5,
    memorySize: 3,
    sightingSize: 6,
    recallSec: 8,
    wildVoteChance: 0.4,
    distrustsAccused: false,
    cautionScale: 0.45,
    taskExtraMinSec: 1.6,
    taskExtraRandSec: 1.8
  },
  regular: {
    thinkSec: 0.5,
    reportDelayMinSec: 0.6,
    reportDelayRandSec: 0.8,
    noticeChance: 1,
    memorySize: 12,
    sightingSize: 16,
    recallSec: 18,
    wildVoteChance: 0,
    distrustsAccused: false,
    cautionScale: 1,
    taskExtraMinSec: 0.3,
    taskExtraRandSec: 0.9
  },
  veteran: {
    thinkSec: 0.3,
    reportDelayMinSec: 0.25,
    reportDelayRandSec: 0.35,
    noticeChance: 1,
    memorySize: 24,
    sightingSize: 32,
    recallSec: 30,
    wildVoteChance: 0,
    distrustsAccused: true,
    cautionScale: 1.4,
    taskExtraMinSec: 0.1,
    taskExtraRandSec: 0.3
  }
};
