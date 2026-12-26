import {
  MEETING_CONSTANTS,
  NIGHT_CONSTANTS,
  segmentClearance,
  type EvidenceKind,
  type WallSegment
} from '@ns13/shared';
import { BOT_SKILLS } from './botSkill.js';
import {
  carriedBy,
  destroysLeft,
  forgesLeft,
  handleEvidenceAction,
  pickupsFor,
  pickupsInReach,
  presentedItems,
  type EvidenceItem
} from './EvidenceEngine.js';
import { chance, cryptoRandomInt } from './rng.js';
import type { ManagedRoom, ServerPlayer } from './serverTypes.js';

/** A bot steps off its path for evidence this close. */
const DETOUR_RANGE = 220;
const PRESENT_CHANCE_PER_SEC = 0.25;
/** Below the crew's vote threshold, so evidence alone never ejects anyone. */
const MAX_SUSPICION = 2.4;
const WEIGHT: Record<EvidenceKind, number> = { footprint_cast: 1.3, badge_log: 1, cctv_still: 0.8 };

function incriminates(room: ManagedRoom, bot: ServerPlayer, item: EvidenceItem): boolean {
  return item.pointsTo.some(
    id => id === bot.id || (bot.faction === 'antagonist' && room.players.get(id)?.faction === 'antagonist')
  );
}

/** Runs on a bot's think step. */
export function thinkAboutEvidence(room: ManagedRoom, bot: ServerPlayer, walls: readonly WallSegment[]): void {
  const brain = bot.brain;
  if (!room.settings.evidence || !brain) return;
  const perThink = (perHalfSecond: number) =>
    chance(perHalfSecond * (BOT_SKILLS[room.settings.botDifficulty].thinkSec / 0.5));

  if (destroysLeft(room, bot) > 0) {
    const bad = carriedBy(room, bot.id).find(i => i.forgedBy !== bot.id && incriminates(room, bot, i));
    if (bad && perThink(0.3)) handleEvidenceAction(room, bot, { kind: 'evidence_destroy', id: bad.id });
  }

  if (forgesLeft(room, bot) > 0 && room.bodies.length > 0 && perThink(0.05)) {
    const targets = [...room.players.values()].filter(p => !p.publiclyDead && p.faction !== 'antagonist');
    if (targets.length > 0) {
      handleEvidenceAction(room, bot, {
        kind: 'evidence_forge',
        evidence: (['badge_log', 'cctv_still', 'footprint_cast'] as const)[cryptoRandomInt(3)],
        targetId: targets[cryptoRandomInt(targets.length)].id
      });
    }
  }

  if (carriedBy(room, bot.id).length >= NIGHT_CONSTANTS.EVIDENCE_CARRY_MAX) return;
  const near = pickupsInReach(room, bot)[0];
  if (near) {
    const wreck = destroysLeft(room, bot) > 0 && perThink(0.2);
    handleEvidenceAction(room, bot, { kind: wreck ? 'evidence_destroy' : 'evidence_collect', id: near.id });
    return;
  }

  // Killers keep to their hunt; everyone else takes a short detour.
  if (bot.faction === 'antagonist' || (brain.goal?.kind !== 'task' && brain.goal?.kind !== 'wander')) return;
  if (bot.activeTask || brain.reportDelaySec !== null) return;
  const spotted = pickupsFor(room, bot).find(
    f =>
      Math.hypot(f.x - bot.x, f.y - bot.y) <= DETOUR_RANGE && segmentClearance(bot.x, bot.y, f.x, f.y, walls) > 0
  );
  if (spotted && !(brain.goal.kind === 'wander' && brain.goal.x === spotted.x && brain.goal.y === spotted.y)) {
    brain.goal = { kind: 'wander', x: spotted.x, y: spotted.y };
    brain.route = [];
    brain.travelSec = 0;
  }
}

/** Runs every tick of a meeting for each living bot. */
export function botPresentEvidence(room: ManagedRoom, bot: ServerPlayer, dtSec: number): void {
  const m = room.meeting;
  if (!room.settings.evidence || !m || m.stage !== 'discussion' || m.stageElapsedSec < MEETING_CONSTANTS.CHAT_RATE_SEC) {
    return;
  }
  const hides = bot.faction === 'antagonist' || bot.role === 'rogue_agent';
  const item = carriedBy(room, bot.id).find(i => !hides || i.forgedBy === bot.id || !incriminates(room, bot, i));
  if (item && Math.random() < PRESENT_CHANCE_PER_SEC * dtSec) {
    handleEvidenceAction(room, bot, { kind: 'evidence_present', id: item.id });
  }
}

/**
 * How much the evidence on the table counts against each player. Bots read only the text everyone
 * can read, so a forgery sways them exactly as a real item would.
 */
export function evidenceSuspicion(
  room: ManagedRoom,
  bot: ServerPlayer,
  distrusted: ReadonlySet<string | undefined>
): Map<string, number> {
  const out = new Map<string, number>();
  const sceneRoomId = room.meeting?.reportedBodyRoomId ?? null;
  for (const { item, presenterId } of presentedItems(room)) {
    if (distrusted.has(presenterId)) continue;
    const relevance = sceneRoomId !== null && item.roomId === sceneRoomId ? 1.2 : 0.4;
    const shared = item.kind === 'badge_log' ? Math.max(1, item.pointsTo.length) ** 0.5 : 1;
    for (const id of item.pointsTo) {
      if (id === bot.id) continue;
      out.set(id, Math.min(MAX_SUSPICION, (out.get(id) ?? 0) + (WEIGHT[item.kind] * relevance) / shared));
    }
  }
  return out;
}
