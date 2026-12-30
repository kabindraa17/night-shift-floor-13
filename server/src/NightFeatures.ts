import {
  NIGHT_CONSTANTS,
  PLAYER_SPEED,
  type ActionAck,
  type NightAction,
  type NightPrivateState,
  type NightSnapshot,
  type PresentedEvidenceView
} from '@ns13/shared';
import * as arrange from './ArenaRearranger.js';
import * as evidence from './EvidenceEngine.js';
import * as goals from './GoalEngine.js';
import * as ghosts from './GhostEngine.js';
import * as pairs from './PairEngine.js';
import * as radio from './RadioEngine.js';
import * as manager from './NightManagerEngine.js';
import * as offer from './OfferEngine.js';
import * as punish from './PunishmentEngine.js';
import type { ManagedRoom, ServerPlayer } from './serverTypes.js';

/** The one place where the night features meet the rest of the server. */
export interface NightState {
  manager: manager.ManagerState;
  evidence: evidence.EvidenceState;
  punish: punish.PunishState;
  ghosts: ghosts.GhostState;
  arrange: arrange.ArrangeState;
  goals: goals.GoalState;
  pairs: pairs.PairState;
  radio: radio.RadioState;
}

export function createNightState(): NightState {
  return {
    manager: manager.createManagerState(),
    evidence: evidence.createEvidenceState(),
    punish: punish.createPunishState(),
    ghosts: ghosts.createGhostState(),
    arrange: arrange.createArrangeState(),
    goals: goals.createGoalState(),
    pairs: pairs.createPairState(),
    radio: radio.createRadioState()
  };
}

/** Runs once when a match starts, after roles, tasks and spawns are set. */
export function startNight(room: ManagedRoom): void {
  room.offer = room.settings.gameMode === 'offer' ? offer.createOfferState(room) : null;
  if (room.settings.nightManager) manager.startManager(room);
  if (room.settings.evidence) evidence.startEvidence(room);
  if (room.settings.secretGoals) goals.startGoals(room);
}

/** Playing phase only, before bots and movement. */
export function tickNight(room: ManagedRoom, dtSec: number): void {
  offer.tickOffer(room, dtSec);
  if (room.phase !== 'playing') return;
  if (room.settings.nightManager) manager.tickManager(room, dtSec);
  if (room.settings.evidence) evidence.tickEvidence(room, dtSec);
  ghosts.tickGhosts(room, dtSec);
}

/** Playing phase only, right after every player has moved. */
export function afterMovement(room: ManagedRoom, dtSec: number): void {
  punish.enforceCuffs(room);
  if (room.settings.pairJobs) pairs.tickPairs(room, dtSec);
  if (room.settings.secretGoals) goals.tickGoals(room, dtSec);
}

export function onMeetingStart(room: ManagedRoom): void {
  if (room.settings.nightManager) manager.onMeetingStart(room);
  punish.onMeetingStart(room);
  pairs.clearPairs(room);
  radio.onMeetingStart(room);
}

/** Runs before players are given their new spawn points. */
export function onMeetingEnd(room: ManagedRoom): void {
  if (room.settings.rearrange) arrange.rearrangeFloor(room);
  if (room.settings.evidence) evidence.onMeetingEnd(room);
  punish.onMeetingEnd(room);
  ghosts.onMeetingEnd(room);
  if (room.settings.secretGoals) goals.onMeetingEnd(room);
  if (room.settings.nightManager) manager.onMeetingEnd(room);
  offer.onMeetingEnd(room);
}

export function onPlayerDown(room: ManagedRoom, target: ServerPlayer, killerId: string): void {
  if (room.settings.evidence) evidence.onPlayerDown(room, target, killerId);
  punish.onPlayerGone(room, target.id);
}

export function onTaskCompleted(room: ManagedRoom, player: ServerPlayer): void {
  if (!player.alive) ghosts.onGhostTask(room, player);
  offer.onJobDone(room, player);
}

export function isSuspended(room: ManagedRoom, player: ServerPlayer): boolean {
  return punish.isSuspended(room, player.id);
}

export function speedFor(room: ManagedRoom, player: ServerPlayer): number {
  return room.phase === 'playing' && player.alive && player.sneaking
    ? PLAYER_SPEED * NIGHT_CONSTANTS.SNEAK_SPEED_FACTOR
    : PLAYER_SPEED;
}

export function presentedEvidence(room: ManagedRoom): PresentedEvidenceView[] {
  return evidence.presentedEvidence(room);
}

/** The action comes straight from a client, so every field must be checked before use. */
export function handleNightAction(room: ManagedRoom, actor: ServerPlayer, action: NightAction): ActionAck {
  const off = (name: string): ActionAck => ({ ok: false, error: `${name} is turned off for this shift.` });
  switch (action.kind) {
    case 'lure':
    case 'task_failed':
      if (!room.settings.nightManager) return off('The Night Manager');
      return action.kind === 'lure' ? manager.lure(room, actor) : manager.taskFailed(room, actor);
    case 'pair_help':
      if (!room.settings.pairJobs) return off('Two-person work');
      return pairs.helpNearest(room, actor);
    case 'radio_send':
    case 'radio_jam':
    case 'radio_tap':
      if (!room.settings.radio) return off('The radio');
      if (action.kind === 'radio_send') return radio.sendRadio(room, actor, action);
      return action.kind === 'radio_jam' ? radio.jamRadio(room, actor) : radio.tapRadio(room, actor);
    case 'phone_answer':
    case 'offer_reply':
      if (!room.offer) return off('The Offer');
      return action.kind === 'phone_answer'
        ? offer.answerPhone(room, actor)
        : offer.replyToOffer(room, actor, action.accept === true);
    case 'evidence_collect':
    case 'evidence_present':
    case 'evidence_forge':
    case 'evidence_destroy':
      if (!room.settings.evidence) return off('Evidence');
      return evidence.handleEvidenceAction(room, actor, action);
    case 'ghost_knock':
    case 'ghost_write':
      if (!room.settings.ghostHaunts) return off('Haunting');
      return ghosts.handleGhostAction(room, actor, action);
    default:
      return { ok: false, error: 'Unknown action.' };
  }
}

export function buildNightSnapshot(room: ManagedRoom, viewer: ServerPlayer): NightSnapshot {
  return {
    ...manager.managerViewFor(room, viewer),
    evidence: evidence.pickupsFor(room, viewer),
    punishment: punish.punishmentViewFor(room, viewer),
    whiteboards: ghosts.whiteboardsFor(room, viewer)
  };
}

export function buildNightPrivate(room: ManagedRoom, p: ServerPlayer): NightPrivateState {
  return {
    sneaking: p.sneaking,
    lightOff: p.lightOff,
    lureCooldownSec: room.settings.nightManager ? manager.lureCooldownFor(room, p) : null,
    ...evidence.evidencePrivateFor(room, p),
    suspended: punish.isSuspended(room, p.id),
    cuffedToName: punish.cuffedToName(room, p.id),
    pairJob: pairs.pairJobFor(room, p),
    pairOffer: pairs.pairOfferFor(room, p),
    radio: radio.radioFor(room, p),
    offer: offer.offerViewFor(room, p),
    goal: room.settings.secretGoals ? goals.goalFor(room, p) : null,
    ghostEnergy: !p.alive && room.settings.ghostHaunts ? ghosts.energyOf(room, p) : null,
    ghostWaitSec: ghosts.waitOf(room, p)
  };
}
