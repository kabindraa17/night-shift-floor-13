import { EMOTES, SOCIAL_CONSTANTS, type ActionAck, type EmoteId } from '@ns13/shared';
import { spendHaunt } from './GhostEngine.js';
import type { ManagedRoom, ServerPlayer } from './serverTypes.js';

export function clearEmote(p: ServerPlayer): void {
  p.emote = null;
  p.emoteUntilSec = 0;
}

export function playEmote(room: ManagedRoom, actor: ServerPlayer, emote: EmoteId): ActionAck {
  if (room.phase !== 'lobby' && room.phase !== 'playing') {
    return { ok: false, error: 'Emotes are not available right now.' };
  }
  if (!EMOTES.some(e => e.id === emote)) return { ok: false, error: 'Unknown emote.' };
  if (actor.inShaftId) return { ok: false, error: 'You cannot emote inside a service shaft.' };
  if (room.realSec - actor.lastEmoteAtSec < SOCIAL_CONSTANTS.EMOTE_COOLDOWN_SEC - 1e-6) {
    return { ok: false, error: 'Slow down…' };
  }
  actor.lastEmoteAtSec = room.realSec;
  actor.emote = emote;
  actor.emoteUntilSec = room.realSec + SOCIAL_CONSTANTS.EMOTE_DURATION_SEC;
  return { ok: true };
}

export function haunt(room: ManagedRoom, actor: ServerPlayer): ActionAck {
  if (room.phase !== 'playing') return { ok: false, error: 'Shift is not active.' };
  if (actor.alive) return { ok: false, error: 'Only eliminated players can haunt.' };
  if (!room.settings.ghostHaunts) return { ok: false, error: 'Haunting is turned off for this shift.' };
  if (actor.hauntCooldownSec > 0) {
    return { ok: false, error: `Haunt recharging (${Math.ceil(actor.hauntCooldownSec)}s).` };
  }

  const paid = spendHaunt(room, actor, 'flicker');
  if (!paid.ok) return paid;
  actor.hauntCooldownSec = SOCIAL_CONSTANTS.HAUNT_COOLDOWN_SEC;

  const playerIds: string[] = [];
  for (const p of room.players.values()) {
    if (!p.alive || Math.hypot(p.x - actor.x, p.y - actor.y) <= SOCIAL_CONSTANTS.HAUNT_RADIUS) {
      playerIds.push(p.id);
    }
  }
  // Position only: the living must never learn which ghost did it.
  room.outbox.fx.push({ playerIds, fx: { kind: 'haunt', x: Math.round(actor.x), y: Math.round(actor.y) } });
  return { ok: true };
}

export function tickSocial(room: ManagedRoom, dtSec: number): void {
  for (const p of room.players.values()) {
    if (p.emote && room.realSec >= p.emoteUntilSec) clearEmote(p);
    if (room.phase === 'playing' && p.hauntCooldownSec > 0) {
      p.hauntCooldownSec = Math.max(0, p.hauntCooldownSec - dtSec);
    }
  }
}
