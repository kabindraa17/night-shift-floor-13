import { SHIFT_CLOCK_CONSTANTS, type MatchOutcome, type MatchWinner } from '@ns13/shared';
import { buildMatchRecap } from './MatchLog.js';
import { offerEnding } from './OfferEngine.js';
import { hasShiftEnded, shiftTimeLabel } from './ShiftClock.js';
import { computeTaskBar } from './TaskEngine.js';
import type { ManagedRoom } from './serverTypes.js';

function buildOutcome(
  room: ManagedRoom,
  winner: MatchWinner,
  reason: string,
  winnerIds: string[]
): MatchOutcome {
  const taskBar = computeTaskBar(room);
  return {
    winner,
    reason,
    winnerIds,
    stats: {
      durationSec: Math.round(room.elapsedSec),
      taskBarPct: Math.round(taskBar.pct * 100) / 100,
      meetingsHeld: room.stats.meetingsHeld,
      takedowns: room.stats.takedowns,
      ejectedNames: [...room.stats.ejectedNames],
      endedAtLabel: shiftTimeLabel(room)
    },
    roleReveal: [...room.players.values()].map(p => ({
      playerId: p.id,
      name: p.name,
      botId: p.botId,
      role: p.role,
      alive: p.alive
    })),
    ...buildMatchRecap(room, reason)
  };
}

/**
 * Ordered 6-Tier Server Win Priority:
 * 1) Scapegoat voted out -> Scapegoat solo win
 * 2) Critical Sabotage (Meltdown) hits 0s -> Antagonists win
 * 3) Whistleblower reaches tag target (3 or 4) -> Whistleblower solo win
 * 4) Staff Task Bar hits 100% -> Protagonists win
 * 5) Living Parity Check:
 *    - 0 Antagonists & 0 Rogue Agents alive -> Protagonists win
 *    - 1 Rogue Agent alive & total living <= 2 -> Rogue Agent solo win
 *    - 0 Rogue Agents alive & livingAntagonists >= livingNonAntagonists -> Antagonists win
 * 6) 6 AM with threats still alive:
 *    - Task quota met -> Protagonists win
 *    - Quota missed -> Antagonists win (or the Rogue Agent, if no Antagonist is left)
 */
export function evaluateWinCondition(room: ManagedRoom): MatchOutcome | null {
  if (room.phase !== 'playing') return null;
  // The Offer has its own ending, and none of the ones below.
  if (room.offer) {
    const end = offerEnding(room);
    return end && buildOutcome(room, end.winner, end.reason, end.winnerIds);
  }

  const allPlayers = [...room.players.values()];
  const antagonistIds = allPlayers.filter(p => p.faction === 'antagonist').map(p => p.id);
  const protagonistIds = allPlayers.filter(p => p.faction === 'protagonist').map(p => p.id);

  // Tier 1: Scapegoat voted out (set by Phase 4 meetings)
  if (room.lastEjectedPlayerId) {
    const ejected = room.players.get(room.lastEjectedPlayerId);
    if (ejected && ejected.role === 'scapegoat') {
      return buildOutcome(
        room,
        'scapegoat',
        `${ejected.name} tricked the crew into ejecting the Scapegoat!`,
        [ejected.id]
      );
    }
  }

  // Tier 2: Critical Sabotage hits 0s
  if (room.sabotage.kind === 'meltdown' && room.sabotage.remainingSec <= 0) {
    return buildOutcome(
      room,
      'antagonists',
      'Server Meltdown reached zero—Floor 13 went dark.',
      antagonistIds
    );
  }

  // Tier 3: Whistleblower reaches tag target
  for (const p of allPlayers) {
    if (p.role === 'whistleblower' && p.leakTags.length >= room.leakTagTarget) {
      return buildOutcome(
        room,
        'whistleblower',
        `${p.name} leaked classified files on ${room.leakTagTarget} targets!`,
        [p.id]
      );
    }
  }

  // Tier 4: Staff Task Bar hits 100%
  const taskBar = computeTaskBar(room);
  if (taskBar.total > 0 && taskBar.completed >= taskBar.total) {
    return buildOutcome(
      room,
      'protagonists',
      'All Floor 13 shift tasks completed (100%)!',
      protagonistIds
    );
  }

  // Tier 5: Living Parity Check
  const living = allPlayers.filter(p => p.alive);
  const livingAntags = living.filter(p => p.faction === 'antagonist');
  const livingRogues = living.filter(p => p.role === 'rogue_agent');

  if (livingAntags.length === 0 && livingRogues.length === 0) {
    return buildOutcome(
      room,
      'protagonists',
      'All threats on Floor 13 have been neutralized!',
      protagonistIds
    );
  }

  if (livingRogues.length === 1 && living.length <= 2) {
    return buildOutcome(
      room,
      'rogue_agent',
      `${livingRogues[0].name} eliminated the competition as the Rogue Agent!`,
      [livingRogues[0].id]
    );
  }

  if (livingRogues.length === 0) {
    const livingNonAntags = living.length - livingAntags.length;
    if (livingAntags.length >= livingNonAntags) {
      return buildOutcome(
        room,
        'antagonists',
        'Antagonists reached numerical parity on Floor 13.',
        antagonistIds
      );
    }
  }

  // Tier 6: The shift ends at 6 AM
  if (hasShiftEnded(room)) {
    const pct = Math.floor(taskBar.pct);
    const quota = SHIFT_CLOCK_CONSTANTS.QUOTA_PCT;
    if (taskBar.pct >= quota) {
      return buildOutcome(
        room,
        'protagonists',
        `6 AM — the crew met the ${quota}% task quota and clocked out!`,
        protagonistIds
      );
    }
    const reason = `6 AM — only ${pct}% of tasks done. The crew missed the ${quota}% quota.`;
    return livingAntags.length > 0
      ? buildOutcome(room, 'antagonists', reason, antagonistIds)
      : buildOutcome(room, 'rogue_agent', reason, livingRogues.map(p => p.id));
  }

  return null;
}
