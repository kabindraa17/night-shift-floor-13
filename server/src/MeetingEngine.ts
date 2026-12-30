import {
  MEETING_CONSTANTS,
  ROLE_SPECS,
  roleCanTakedown,
  type ActionAck,
  type ChatMessage,
  type MeetingKind,
  type MeetingResult,
  type MeetingSeat,
  type MeetingView,
  type MeetingVoteTally,
  type PunishmentKind
} from '@ns13/shared';
import { onMeetingEnd, onMeetingStart, presentedEvidence } from './NightFeatures.js';
import { offerMeetingView, resolveOfferVote } from './OfferEngine.js';
import { isThreat, logEvent, markDead, statsFor } from './MatchLog.js';
import {
  canPunishMildly,
  countPunishments,
  handcuffPlayer,
  pickPunishment,
  placeCuffedPair,
  suspendPlayer
} from './PunishmentEngine.js';
import { chance } from './rng.js';
import { clearSabotage } from './SabotageEngine.js';
import { isThirteenthHour } from './ShiftClock.js';
import {
  applySpawnsToPlayers,
  findRoomIdAt,
  resolveClassicHubSpawns,
  resolveHybridPostMeetingSpawns,
  resolveScatteredSpawns
} from './SpawnResolver.js';
import { clearEmote } from './SocialEngine.js';
import type { ManagedRoom, ServerBody, ServerMeeting, ServerPlayer } from './serverTypes.js';

function findRoomAt(room: ManagedRoom, x: number, y: number): { id: string; name: string } | null {
  const found = room.arena.rooms.find(
    r => x >= r.x && x <= r.x + r.width && y >= r.y && y <= r.y + r.height
  );
  return found ? { id: found.id, name: found.name } : null;
}

export function startMeeting(
  room: ManagedRoom,
  kind: MeetingKind,
  caller: ServerPlayer | null,
  body: ServerBody | null,
  attendees: readonly ServerPlayer[] | null = null
): void {
  room.phase = 'meeting';
  clearSabotage(room);
  onMeetingStart(room);

  const bodyRoom = body ? findRoomAt(room, body.x, body.y) : null;
  if (!caller) {
    logEvent(room, 'elevator', kind === 'last_elevator' ? 'The last elevator was too full.' : 'The elevator doors closed for a talk.');
  } else if (body) {
    statsFor(room, caller.id).bodiesReported += 1;
    logEvent(room, 'body_found', `${caller.name} found ${body.victimName}${bodyRoom ? ` in ${bodyRoom.name}` : ''}.`, {
      actorId: caller.id,
      targetId: body.victimId,
      roomName: bodyRoom?.name
    });
  } else {
    logEvent(room, 'emergency', `${caller.name} called an emergency meeting.`, { actorId: caller.id });
  }

  let seatIdx = 0;
  const spawns = room.arena.spawnPoints;

  for (const p of room.players.values()) {
    // Exit shaft cleanly before saving pre-meeting location & teleporting to hub ring
    if (p.inShaftId) {
      const sh = room.arena.shafts.find(s => s.id === p.inShaftId);
      if (sh) {
        p.x = sh.x;
        p.y = sh.y;
      }
      p.inShaftId = null;
    }

    if (p.alive) {
      p.preMeetingPos = {
        x: p.x,
        y: p.y,
        roomId: findRoomIdAt(room.arena, p.x, p.y)
      };
    } else {
      p.preMeetingPos = null;
    }
    p.spawnProtectionSec = 0;
    clearEmote(p);

    // Close CCTV without cooldown
    if (p.watchingCctv) {
      p.watchingCctv = false;
      p.cctvSource = null;
      p.cctvCameraId = null;
      p.cctvRemainingSec = 0;
    }

    // Cancel tasks, repair, disguise & movement
    p.activeTask = null;
    p.repairActive = false;
    p.disguisedAsBotId = null;
    p.disguisedName = null;
    p.disguiseRemainingSec = 0;
    p.moveX = 0;
    p.moveY = 0;
    p.vx = 0;
    p.vy = 0;

    if (!p.alive) {
      p.publiclyDead = true;
    }

    const pt = spawns[seatIdx % spawns.length];
    seatIdx += 1;
    p.x = pt.x;
    p.y = pt.y;
    p.lastFootprintX = pt.x;
    p.lastFootprintY = pt.y;
    p.privateDirty = true;

    if (p.brain) {
      p.brain.route = [];
      p.brain.goal = null;
      p.brain.reportDelaySec = null;
      p.brain.meetingChatDone = false;
      p.brain.meetingDefenseDone = false;

      const discMax = Math.max(2.0, room.settings.discussionSec * 0.85);
      const isCaller = p.id === caller?.id;
      const hasHardProof = p.brain.memory.some(
        m => m.kind === 'takedown' || m.kind === 'audit' || m.kind === 'shaft'
      );

      if (isCaller) {
        // Reporter / Emergency caller always speaks first with the body location!
        p.brain.meetingChatAtSec = 0.8 + Math.random() * 0.6;
      } else if (hasHardProof) {
        // Direct witnesses / Detectives with FLAGGED audits always speak up early
        p.brain.meetingChatAtSec = 1.8 + Math.random() * Math.min(2.2, Math.max(0.5, discMax - 2));
      } else {
        // Other living bots stagger alibis, corroborations, and soft leads organically
        p.brain.meetingChatAtSec = chance(0.78)
          ? 2.4 + Math.random() * Math.max(0.8, discMax - 2.4)
          : null;
      }

      const voteMax = Math.max(1.5, room.settings.votingSec * 0.55);
      p.brain.meetingVoteAtSec = 1.2 + Math.random() * Math.max(0.5, voteMax - 1.2);
    }
  }

  room.bodies = [];
  room.footprints = [];
  room.lastEjectedPlayerId = null;
  room.stats.meetingsHeld += 1;

  const duration = room.settings.discussionSec;
  const meeting: ServerMeeting = {
    id: ++room.nextMeetingId,
    kind,
    callerId: caller?.id ?? null,
    attendees: attendees && new Set(attendees.map(p => p.id)),
    reportedVictimId: body?.victimId ?? null,
    reportedVictimName: body?.victimName ?? null,
    reportedVictimBotId: body?.victimBotId ?? null,
    reportedBodyRoomId: bodyRoom?.id ?? null,
    reportedBodyRoomName: bodyRoom?.name ?? null,
    claims: [],
    stage: 'discussion',
    stageRemainingSec: duration,
    stageDurationSec: duration,
    stageElapsedSec: 0,
    votes: new Map(),
    punishmentVotes: new Map(),
    result: null,
    dirty: true
  };
  room.meeting = meeting;

  if (!caller) return;
  room.outbox.notices.push({
    kind: 'warn',
    message:
      kind === 'report'
        ? `🚨 Body reported by ${caller.name}!`
        : `🔔 Emergency meeting called by ${caller.name}!`
  });
}

export function reportBody(room: ManagedRoom, actor: ServerPlayer): ActionAck {
  if (room.phase !== 'playing') return { ok: false, error: 'Shift is not active.' };
  if (room.offer) return { ok: false, error: 'There is nobody to call. Wait for the elevator.' };
  if (isThirteenthHour(room)) return { ok: false, error: 'No meetings during The 13th Hour.' };
  if (!actor.alive) return { ok: false, error: 'Eliminated players cannot report bodies.' };
  if (actor.watchingCctv) return { ok: false, error: 'Close CCTV first.' };
  if (actor.inShaftId) return { ok: false, error: 'Exit the service shaft first.' };
  if (room.sabotage.kind === 'meltdown') {
    return { ok: false, error: 'Cannot report during a critical Meltdown!' };
  }

  let bestBody: ServerBody | null = null;
  let bestDist: number = MEETING_CONSTANTS.REPORT_RANGE;
  for (const b of room.bodies) {
    const d = Math.hypot(b.x - actor.x, b.y - actor.y);
    if (d <= bestDist) {
      bestDist = d;
      bestBody = b;
    }
  }

  if (!bestBody) {
    return { ok: false, error: 'No downed Shift-Bot within report range.' };
  }

  startMeeting(room, 'report', actor, bestBody);
  return { ok: true };
}

export function callEmergency(room: ManagedRoom, actor: ServerPlayer): ActionAck {
  if (room.phase !== 'playing') return { ok: false, error: 'Shift is not active.' };
  if (room.offer) return { ok: false, error: 'There is nobody to call. Wait for the elevator.' };
  if (isThirteenthHour(room)) return { ok: false, error: 'No meetings during The 13th Hour.' };
  if (!actor.alive) return { ok: false, error: 'Eliminated players cannot call meetings.' };
  if (actor.watchingCctv) return { ok: false, error: 'Close CCTV first.' };
  if (actor.inShaftId) return { ok: false, error: 'Exit the service shaft first.' };
  if (!room.arena.bellPos) return { ok: false, error: 'No emergency bell on this floor.' };

  const dist = Math.hypot(actor.x - room.arena.bellPos.x, actor.y - room.arena.bellPos.y);
  if (dist > MEETING_CONSTANTS.EMERGENCY_RANGE) {
    return { ok: false, error: 'Move closer to the Emergency Meeting Bell.' };
  }
  if (actor.emergencyUsesLeft <= 0) {
    return { ok: false, error: 'No emergency meetings remaining.' };
  }
  if (room.emergencyCooldownSec > 0) {
    return {
      ok: false,
      error: `Emergency button recharging (${Math.ceil(room.emergencyCooldownSec)}s).`
    };
  }
  if (room.sabotage.kind !== null) {
    return { ok: false, error: 'Cannot call a meeting during an active sabotage.' };
  }

  actor.emergencyUsesLeft -= 1;
  startMeeting(room, 'emergency', actor, null);
  return { ok: true };
}

function showResult(m: ServerMeeting, result: MeetingResult): void {
  m.result = result;
  m.stage = 'reveal';
  m.stageDurationSec = MEETING_CONSTANTS.REVEAL_SEC;
  m.stageRemainingSec = MEETING_CONSTANTS.REVEAL_SEC;
  m.stageElapsedSec = 0;
  m.dirty = true;
}

/** Whether this player is part of the talk. In The Offer, only those in the elevator are. */
export function canSpeak(m: ServerMeeting, p: ServerPlayer): boolean {
  return p.alive && (m.attendees?.has(p.id) ?? true);
}

export function finishVoting(room: ManagedRoom): void {
  const m = room.meeting;
  if (!m || m.stage === 'reveal') return;
  const offerResult = resolveOfferVote(room);
  if (offerResult) {
    showResult(m, offerResult);
    return;
  }

  const votersByTarget = new Map<string, string[]>();
  for (const [voterId, targetId] of m.votes.entries()) {
    const suspect = room.players.get(targetId);
    if (suspect) {
      const stats = statsFor(room, voterId);
      stats.votesCast += 1;
      if (isThreat(suspect)) stats.correctVotes += 1;
    }
    const list = votersByTarget.get(targetId) ?? [];
    list.push(voterId);
    votersByTarget.set(targetId, list);
  }

  const tallies: MeetingVoteTally[] = [];
  for (const [targetId, voterIds] of votersByTarget.entries()) {
    tallies.push({
      targetId,
      count: voterIds.length,
      voterIds: room.settings.anonymousVoting ? [] : [...voterIds]
    });
  }
  tallies.sort((a, b) => b.count - a.count);

  let result: MeetingResult;

  if (tallies.length === 0) {
    result = {
      ejectedId: null,
      ejectedName: null,
      ejectedBotId: null,
      reason: 'no_votes',
      revealText: 'No one was ejected (skipped).',
      punishedNames: [],
      punishmentVotes: null,
      tallies
    };
  } else {
    const topCount = tallies[0].count;
    const leaders = tallies.filter(t => t.count === topCount);

    if (leaders.length > 1) {
      result = {
        ejectedId: null,
        ejectedName: null,
        ejectedBotId: null,
        reason: 'tie',
        revealText: 'No one was ejected (tie).',
        punishedNames: [],
        punishmentVotes: null,
        tallies
      };
    } else if (leaders[0].targetId === 'skip') {
      result = {
        ejectedId: null,
        ejectedName: null,
        ejectedBotId: null,
        reason: 'skipped',
        revealText: 'No one was ejected (skipped).',
        punishedNames: [],
        punishmentVotes: null,
        tallies
      };
    } else {
      const target = room.players.get(leaders[0].targetId);
      if (!target || !target.alive) {
        result = {
          ejectedId: null,
          ejectedName: null,
          ejectedBotId: null,
          reason: 'skipped',
          revealText: 'No one was ejected (skipped).',
          punishedNames: [],
          punishmentVotes: null,
          tallies
        };
      } else {
        const counts = countPunishments(m.votes, m.punishmentVotes, target.id);
        const wanted = pickPunishment(counts);
        const kind = wanted === 'eject' || canPunishMildly(room) ? wanted : 'eject';
        const partner = kind === 'handcuff' ? handcuffPlayer(room, target, tallies) : null;
        const punished = {
          ejectedId: null,
          ejectedName: null,
          ejectedBotId: null,
          punishmentVotes: room.settings.altPunishments ? counts : null,
          tallies
        };

        if (kind === 'suspend') {
          suspendPlayer(room, target);
          result = {
            ...punished,
            reason: 'suspended',
            revealText: `${target.name} is suspended until the next meeting.`,
            punishedNames: [target.name]
          };
          logEvent(room, 'suspended', `${target.name} was suspended.`, { targetId: target.id });
        } else if (partner) {
          result = {
            ...punished,
            reason: 'handcuffed',
            revealText: `${target.name} and ${partner.name} are handcuffed together until the next meeting.`,
            punishedNames: [target.name, partner.name]
          };
          logEvent(room, 'handcuffed', `${target.name} was handcuffed to ${partner.name}.`, { targetId: target.id });
        } else {
          target.alive = false;
          target.publiclyDead = true;
          target.privateDirty = true;
          room.stats.ejectedNames.push(target.name);
          room.lastEjectedPlayerId = target.id;
          markDead(room, target);

          const spec = ROLE_SPECS[target.role];
          const outcomeText = room.settings.confirmEjects
            ? target.faction === 'antagonist'
              ? `${target.name} was the ${spec.name}.`
              : `${target.name} was not an Antagonist (${spec.name}).`
            : `${target.name} was ejected.`;

          result = {
            ...punished,
            ejectedId: target.id,
            ejectedName: target.name,
            ejectedBotId: target.botId,
            reason: 'ejected',
            revealText: wanted === 'eject' ? outcomeText : `Too few crew left for that, so it is an ejection. ${outcomeText}`,
            punishedNames: []
          };
          logEvent(room, 'ejected', `${target.name} was voted out.`, { targetId: target.id });
        }
      }
    }
  }

  if (result.reason === 'tie' || result.reason === 'skipped' || result.reason === 'no_votes') {
    logEvent(room, 'no_eject', result.reason === 'tie' ? 'The vote was a tie.' : 'Nobody was voted out.');
  }

  showResult(m, result);
}

export function castVote(room: ManagedRoom, actor: ServerPlayer, targetId: string, punishment?: PunishmentKind): ActionAck {
  if (room.phase !== 'meeting' || !room.meeting) {
    return { ok: false, error: 'No active meeting.' };
  }
  const m = room.meeting;
  if (m.stage !== 'voting') {
    return { ok: false, error: 'Voting opens after discussion.' };
  }
  if (!actor.alive) {
    return { ok: false, error: 'Eliminated players cannot vote.' };
  }
  if (!canSpeak(m, actor)) return { ok: false, error: 'You missed the elevator.' };
  if (m.votes.has(actor.id)) {
    return { ok: false, error: 'Vote already locked in.' };
  }

  if (m.kind === 'last_elevator' && !m.attendees?.has(targetId)) {
    return { ok: false, error: 'Name someone in the elevator.' };
  }
  if (targetId !== 'skip') {
    const target = room.players.get(targetId);
    if (!target || !target.alive) {
      return { ok: false, error: 'Invalid vote target.' };
    }
  }

  m.votes.set(actor.id, targetId);
  if (targetId !== 'skip') {
    const allowed = punishment === 'suspend' || punishment === 'handcuff';
    m.punishmentVotes.set(actor.id, room.settings.altPunishments && allowed ? punishment : 'eject');
  }
  m.dirty = true;

  // Check if all living players have voted
  let allLivingVoted = true;
  for (const p of room.players.values()) {
    if (canSpeak(m, p) && !m.votes.has(p.id)) {
      allLivingVoted = false;
      break;
    }
  }
  if (allLivingVoted) {
    finishVoting(room);
  }

  return { ok: true };
}

export function endMeeting(room: ManagedRoom): void {
  room.meeting = null;
  room.phase = 'playing';
  onMeetingEnd(room);

  const livingPlayers = [...room.players.values()].filter(p => p.alive);
  const postSpawns =
    room.settings.spawnMode === 'scattered'
      ? resolveScatteredSpawns(room.arena, livingPlayers)
      : room.settings.spawnMode === 'hybrid'
        ? resolveHybridPostMeetingSpawns(room.arena, livingPlayers)
        : resolveClassicHubSpawns(room.arena, livingPlayers);

  applySpawnsToPlayers(room, postSpawns, true);
  placeCuffedPair(room);

  for (const p of room.players.values()) {
    p.preMeetingPos = null;
    if (roleCanTakedown(p.role)) {
      p.takedownCooldownSec = room.settings.takedownCooldownSec;
    }
    if (p.role === 'medic') {
      p.primaryCharges = 1;
      p.shieldTargetId = null;
    }
    if (p.role === 'scapegoat') {
      p.primaryCharges = 1;
    }
    if (p.brain) {
      p.brain.goal = null;
      p.brain.route = [];
      p.brain.reportDelaySec = null;
      p.brain.pauseSec = 0.4;
    }
    p.privateDirty = true;
  }

  room.sabotageCooldownSec = MEETING_CONSTANTS.POST_MEETING_SABOTAGE_CD;
  room.emergencyCooldownSec = MEETING_CONSTANTS.EMERGENCY_COOLDOWN_SEC;
}

/**
 * Advances meeting stage timers. Returns `true` when the meeting concludes and returns to `playing`.
 */
export function tickMeeting(room: ManagedRoom, dtSec: number): boolean {
  const m = room.meeting;
  if (!m || room.phase !== 'meeting') return false;

  const prevCeil = Math.ceil(m.stageRemainingSec);
  m.stageRemainingSec = Math.max(0, m.stageRemainingSec - dtSec);
  m.stageElapsedSec += dtSec;

  if (Math.ceil(m.stageRemainingSec) !== prevCeil) {
    m.dirty = true;
  }

  if (m.stageRemainingSec <= 1e-6) {
    if (m.stage === 'discussion') {
      m.stage = 'voting';
      m.stageDurationSec = room.settings.votingSec;
      m.stageRemainingSec = room.settings.votingSec;
      m.stageElapsedSec = 0;
      m.dirty = true;
    } else if (m.stage === 'voting') {
      finishVoting(room);
    } else {
      endMeeting(room);
      return true;
    }
  }

  return false;
}

export function sendChat(
  room: ManagedRoom,
  actor: ServerPlayer,
  rawText: string,
  quick = false
): ActionAck {
  if (room.phase !== 'playing' && room.phase !== 'meeting') {
    return { ok: false, error: 'Chat is only available during an active shift.' };
  }

  const text = rawText.trim().replace(/\s+/g, ' ').slice(0, MEETING_CONSTANTS.CHAT_MAX_LEN);
  if (text.length === 0) {
    return { ok: false, error: 'Message cannot be empty.' };
  }

  if (room.realSec - actor.lastChatAtSec < MEETING_CONSTANTS.CHAT_RATE_SEC - 1e-6) {
    return { ok: false, error: 'Slow down…' };
  }

  if (actor.alive && room.phase !== 'meeting') {
    return { ok: false, error: 'Chat opens during meetings.' };
  }
  if (actor.alive && room.meeting && !canSpeak(room.meeting, actor)) {
    return { ok: false, error: 'You missed the elevator.' };
  }

  const channel = actor.alive ? 'living' : 'ghost';
  actor.lastChatAtSec = room.realSec;

  const msg: ChatMessage = {
    id: `chat_${++room.nextChatId}`,
    senderId: actor.id,
    senderName: actor.name,
    senderBotId: actor.botId,
    channel,
    text,
    quick,
    atMs: Date.now()
  };

  room.outbox.chat.push(msg);

  // Let bots react to living human accusations & vouches in meeting chat!
  if (!actor.isBot && actor.alive && room.phase === 'meeting' && room.meeting) {
    const lower = text.toLowerCase();
    const isVouch = /\b(safe|clean|clear|vouch|innocent|with me)\b/.test(lower);
    const isHard = /\b(vent|vented|shaft|kill|killed|flagged|downed|murder|strike)\b/.test(lower);
    const isSoftAccuse = /\b(sus|vote|saw|impostor|saboteur|killer|framing|lied|lying)\b/.test(lower);

    if (isVouch || isHard || isSoftAccuse) {
      for (const p of room.players.values()) {
        if (!p.alive || p.id === actor.id) continue;
        const pname = p.name.toLowerCase();
        if (pname.length >= 2 && lower.includes(pname)) {
          room.meeting.claims.push({
            speakerId: actor.id,
            kind: isVouch ? 'vouch' : 'accuse',
            targetId: p.id,
            hardProof: !isVouch && isHard
          });
          break;
        }
      }
    }
  }

  return { ok: true };
}

export function buildMeetingView(room: ManagedRoom, viewer: ServerPlayer): MeetingView | null {
  const m = room.meeting;
  if (!m) return null;

  const caller = m.callerId === null ? undefined : room.players.get(m.callerId);
  const seats: MeetingSeat[] = [];
  for (const p of room.players.values()) {
    seats.push({
      playerId: p.id,
      name: p.name,
      botId: p.botId,
      alive: !p.publiclyDead,
      isCaller: p.id === m.callerId,
      hasVoted: m.votes.has(p.id),
      connected: p.connected
    });
  }

  return {
    id: m.id,
    kind: m.kind,
    callerId: m.callerId ?? '',
    callerName: caller?.name ?? 'Shift Worker',
    reportedVictimName: m.reportedVictimName,
    reportedVictimBotId: m.reportedVictimBotId,
    stage: m.stage,
    stageRemainingSec: Math.round(m.stageRemainingSec * 10) / 10,
    stageDurationSec: m.stageDurationSec,
    seats,
    myVote: m.votes.get(viewer.id) ?? null,
    canVote: m.stage === 'voting' && canSpeak(m, viewer) && !m.votes.has(viewer.id),
    anonymousVoting: room.settings.anonymousVoting,
    altPunishments: room.settings.altPunishments,
    myPunishment: m.punishmentVotes.get(viewer.id) ?? null,
    evidence: presentedEvidence(room),
    result: m.stage === 'reveal' ? m.result : null,
    offer: offerMeetingView(room, viewer)
  };
}
